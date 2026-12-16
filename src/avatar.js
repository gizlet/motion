import * as T from 'three'
import { armor, materials, finishes, defaultFinish } from './armor.js'
import { unitree } from './unitree.js'
import { optimus } from './optimus.js'
import { anatomy } from './anatomy.js'
import { femaleModel, isAnatomy } from './proportions.js'
export { finishes, defaultFinish }

const characters={unitree,optimus,anatomy,[femaleModel]:root=>anatomy(root,true)}
export const isCharacter=key=>key==='robot'||Object.hasOwn(characters,key)
import { rig } from './motion.js'

const up=new T.Vector3(0,1,0), across=new T.Vector3(1,0,0), forward=new T.Vector3(0,0,1)
const difference=(a,b)=>new T.Vector3().subVectors(a,b)
const facing=(horizontal,vertical)=>{
  const z=new T.Vector3().crossVectors(horizontal,vertical)
  if(z.lengthSq()<1e-8)z.copy(forward)
  return z.normalize()
}
function orient(y,z){
  const x=new T.Vector3().crossVectors(y,z)
  if(x.lengthSq()<1e-7)x.crossVectors(y,Math.abs(y.x)<.9?across:forward)
  x.normalize()
  return new T.Matrix4().makeBasis(x,y,new T.Vector3().crossVectors(x,y).normalize())
}

// Transport the plate's forward axis from a relaxed bend to the target
// direction. A projection of the shoulder line alone flips at lateral poses.
// This is independent of playback order, including single-frame exports.
function limbFront(y,down,front,bend){
  const relaxed=down.clone().addScaledVector(front,bend).normalize()
  const lead=front.clone().addScaledVector(down,-bend).normalize()
  return lead.applyQuaternion(new T.Quaternion().setFromUnitVectors(relaxed,y))
}

export class Runner {
  constructor(scene,key='robot'){
    this.root=new T.Group()
    this.key=key
    if(Object.hasOwn(characters,key)){
      Object.assign(this,characters[key](this.root))
      scene.add(this.root)
      return
    }
    scene.add(this.root)
    this.mat=materials()
    Object.assign(this,armor(this.root,this.mat))
    this.finish(defaultFinish)
  }
  finish(index){
    const f=finishes[index]
    for(const [key,m] of Object.entries(this.mat))m.color.setHex(f[key])
    this.mat.accent.emissive.setHex(f.accent).multiplyScalar(1.8)
    this.mat.trim.emissive.setHex(f.trim).multiplyScalar(.28)
  }
  update(points){
    const p=points.map(a=>new T.Vector3(...a))
    const delta=(a,b)=>difference(p[b],p[a]).normalize()
    const chest=delta(1,2), lat=delta(9,5), axis=delta(0,1), neck=delta(3,4)
    const hips=delta(17,13),direction=facing(lat,chest),lower=facing(hips,axis)
    const headDir=direction.clone().lerp(lower,.38).normalize()
    const place=(m,base,y,z)=>{
      m.position.copy(base);m.quaternion.setFromRotationMatrix(orient(y,z))
    }
    // Keep the two sockets aligned to their actual joint centres on side
    // bends. The column blends the remaining roll into the next segment.
    const align=isAnatomy(this.key)
    place(this.hip,p[0],align?lower.clone().cross(hips).normalize():axis,lower)
    place(this.waist,p[0],axis,direction)
    place(this.torso,p[2],align?direction.clone().cross(lat).normalize():chest,direction)
    place(this.collar,p[3],neck,direction)
    place(this.head,p[4].clone().addScaledVector(neck,-.006),neck,headDir)
    this.articulate?.()
    const armDown=chest.clone().negate(),legDown=axis.clone().negate()
    for(const {top,lower:bottom,end,start:i,leg} of this.limbs){
      const dir=leg?lower:direction,down=leg?legDown:armDown
      for(const [mesh,j] of [[top,i],[bottom,i+1]]){
        const y=delta(j,j+1)
        const bend=leg?(j===i?.45:-.28):(j===i?.22:.72)
        place(mesh,p[j],y,limbFront(y,down,dir,bend))
        mesh.scale.y=p[j].distanceTo(p[j+1])/rig.lengths[j+1]
      }
      const last=delta(i+2,i+3)
      if(leg){
        // The floor anchors a planted boot. As the toe points down, use
        // the shin to carry the boot through the vertical instead of flipping.
        const lift=T.MathUtils.smoothstep(Math.abs(last.y),.45,.9)
        const normal=up.clone().lerp(delta(i+2,i+1),lift)
        const x=new T.Vector3().crossVectors(normal,last)
        if(x.lengthSq()<1e-6)x.copy(hips).projectOnPlane(last)
        x.normalize()
        const z=last.applyAxisAngle(x,-.277)
        place(end,p[i+2],new T.Vector3().crossVectors(z,x).normalize(),z)
      }else{
        place(end,p[i+2],last,limbFront(last,down,dir,.72))
        end.scale.y=p[i+2].distanceTo(p[i+3])/.115
      }
    }
  }
}

export class Skeleton{
  constructor(stage,alpha=1){
    this.root=new T.Group()
    stage.add(this.root)
    const bone=new T.CylinderGeometry(.014,.018,1,10)
    const point=new T.SphereGeometry(1,16,12)
    const mats=[0xe4faff,0x39edcc,0xff8753].map(color=>new T.MeshBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}))
    this.joints=rig.names.map((_,i)=>{
      const m=mats[i<5?0:rig.names[i].endsWith('L')?1:2]
      const joint=new T.Mesh(point,m)
      joint.scale.setScalar(i===4?.10:.032)
      const link=i?new T.Mesh(bone,m):null
      this.root.add(joint);if(link)this.root.add(link)
      return {joint,link}
    })
  }
  update(p,offset=0){
    this.root.position.z=offset
    this.joints.forEach(({joint,link},i)=>{
      joint.position.fromArray(p[i])
      if(!link)return
      const a=new T.Vector3(...p[rig.parents[i]]),d=difference(joint.position,a)
      link.position.copy(a).lerp(joint.position,.5)
      link.scale.y=d.length()
      link.quaternion.setFromUnitVectors(up,d.normalize())
    })
  }
}
