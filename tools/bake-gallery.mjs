// Generate the native gallery from the same five procedural models as Studio.
// Coordinates stay local to the original pivot. Only the static geometry is
// baked: every view and pose is computed at runtime by the 21-joint player.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Scene, SRGBColorSpace} from 'three'
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
import {Runner} from '../src/avatar.js'

await simplify.ready
const out=new URL('../gallery/meshes/',import.meta.url)
fs.mkdirSync(out,{recursive:true})
for (const [name,key,ratio] of [
 ['mech','robot',1],['g1','unitree',.167],['tesla','optimus',.345],
 ['male','anatomy',.103],['female','anatomy-female',.103]
]){
 const actor=new Runner(new Scene(),key)
 const nodes=[actor.hip,actor.waist,actor.torso,actor.collar,actor.head]
 for(const {start,top,lower,end} of actor.limbs){
   nodes[start]=top;nodes[start+1]=lower;nodes[start+2]=end
 }
 const joints=new Map(),follows=[],indices=[],vertices=[]
 actor.root.updateMatrixWorld(true)
 for(const [bone,part] of nodes.entries()){
   if(!part)continue
   part.traverse(mesh=>{
     if(!mesh.isMesh)return
     let joint=bone
     if(mesh.userData.follow){
       const [other,weight]=mesh.userData.follow,id=[bone,other,weight].join(':')
       if(!joints.has(id)){
         joints.set(id,21+follows.length)
         follows.push([bone,other,Math.round(255*weight),0])
       }
       joint=joints.get(id)
     }
     const g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
     const {position:pos,normal}=g.attributes,m=mesh.material
     const color=m.color.clone().getRGB({},SRGBColorSpace)
     const intensity=Math.min(1, Math.max(...m.emissive.toArray())*m.emissiveIntensity)
     const bytes=[color.r,color.g,color.b,m.metalness,m.roughness,intensity]
       .map(n=>Math.round(255*Math.max(0,Math.min(1,n))))
     let ix=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:pos.count},(_,i)=>i)
     if(ratio<1&&ix.length>72){
       const target=Math.max(72,3*Math.round(ix.length/3*ratio))
       ;[ix]=simplify.simplify(ix,pos.array,3,target,.05,['Prune'])
     }
     const cache=new Map()
     for(const i of ix){
       if(!cache.has(i)){
         const v=Buffer.alloc(16)
         for(let a=0;a<3;a++){
           v.writeInt16LE(Math.round(pos.array[i*3+a]*30000),a*2)
           v.writeInt8(Math.round(normal.array[i*3+a]*127),6+a)
         }
         v.set(bytes,9);v[15]=joint
         cache.set(i,vertices.length);vertices.push(v)
       }
       indices.push(cache.get(i))
     }
     g.dispose()
   })
 }
 assert(vertices.length<=65535 && follows.length<=19)
 const header=Buffer.alloc(12)
 header.writeUInt32LE(vertices.length);header.writeUInt32LE(indices.length,4)
 header.writeUInt32LE(follows.length,8)
 const triangles=Buffer.alloc(2*indices.length)
 indices.forEach((i,n)=>triangles.writeUInt16LE(i,2*n))
 const bytes=Buffer.concat([header,Buffer.from(follows.flat()),...vertices,triangles])
 fs.writeFileSync(new URL(name+'.bin',out),bytes)
 console.log(name,vertices.length,'vertices',indices.length/3,'triangles',bytes.length,'bytes')
}
