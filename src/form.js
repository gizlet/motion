import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Rigid parts are drawn in millimetres and converted to metres at assembly.
// A common standard material keeps the browser and the glTF export in sync.
export function paint(color,roughness=.55,metalness=0,emission=0){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  m.emissive.copy(m.color).multiplyScalar(emission)
  return m
}

const vec=p=>new T.Vector3(...p)
const up=new T.Vector3(0,1,0)
const curve=points=>new T.CatmullRomCurve3(points,false,'catmullrom',.34)

// Closed superelliptic sections. Width and depth are radii. Caps have their
// own vertices so the cut ends stay flat without affecting the side normals.
export function profile(rows,power=1,n=24,smooth=3){
  const shape=curve(rows.map(([y,w,d])=>new T.Vector3(y,w,d)))
  const shift=curve(rows.map(([, , ,z=0,x=0])=>new T.Vector3(x,0,z)))
  const signed=x=>Math.sign(x)*Math.pow(Math.abs(x),power)
  const count=(rows.length-1)*smooth
  const pos=[],idx=[]
  for(let i=0;i<=count;i++){
    const {x:y,y:w,z:d}=shape.getPoint(i/count)
    const off=shift.getPoint(i/count)
    for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n
      pos.push(off.x+signed(Math.sin(a))*Math.max(.001,w),y,off.z+signed(Math.cos(a))*Math.max(.001,d))
      if(i){
        const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n
        idx.push(k,l,l+n,k,l+n,k+n)
      }
    }
  }
  const b=pos.length/3,h=b+n
  pos.push(...pos.slice(0,n*3),...pos.slice(-n*3))
  for(let j=1;j<n-1;j++)idx.push(b,b+j+1,b+j,h,h+j,h+j+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function builder(root,mat){
  return function make(fn){
    const group=new T.Group(),batches=new Map()
    root.add(group)
    let tip=false
    const put=(name,g,x=0,y=0,z=0,rotation=[0,0,0])=>{
      if(!mat[name])throw Error('Unknown part material '+name)
      if(!g.attributes.normal)g.computeVertexNormals()
      for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k)
      if(!g.index){
        const indexed=mergeVertices(g,.0001)
        g.dispose();g=indexed
      }
      g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)))
      g.translate(x,y,z).scale(.001,.001,.001)
      const key=name+(tip?':tip':'')
      if(!batches.has(key))batches.set(key,[])
      batches.get(key).push(g)
    }
    const loft=(m,...args)=>put(m,profile(...args))
    const ball=(m,x,y,z,a,b=a,c=a,rotation,n=20)=>{
      put(m,new T.SphereGeometry(1,n,Math.max(6,Math.ceil(n*.65))).scale(a,b,c),x,y,z,rotation)
    }
    const box=(m,x,y,z,w,h,d,r=0,rotation)=>{
      const g=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)
      put(m,g,x,y,z,rotation)
    }
    const rod=(m,from,to,r0,r1=r0,n=16)=>{
      const a=vec(from),b=vec(to),v=b.clone().sub(a)
      if(v.lengthSq()<1e-10)return
      const g=new T.CylinderGeometry(r1,r0,v.length(),n)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()))
      put(m,g,...a.lerp(b,.5).toArray())
    }
    const tube=(m,pts,r,n=12,sides=6)=>{
      put(m,new T.TubeGeometry(curve(pts.map(vec)),n,r,sides))
    }
    fn({put,loft,ball,box,rod,tube,distal:()=>{tip=true}})
    for(const [key,parts] of batches){
      const [name,end]=key.split(':')
      const mesh=new T.Mesh(mergeGeometries(parts),mat[name])
      mesh.userData.tip=!!end
      group.add(mesh)
      for(const g of parts)g.dispose()
    }
    return group
  }
}
