// These are two equal-height drawing studies, not population averages. Only
// change the shoulder offsets in the motion rig. The wrist, elbow, hip and
// ankle chains keep their lengths, and ground pins remain in world space.
export const femaleModel='anatomy-female'
export const isAnatomy=key=>key==='anatomy'||key===femaleModel

export function poseRig(source,key){
  if(key!==femaleModel)return source
  const lengths=source.lengths.slice()
  for(const i of [5,9])lengths[i]*=165/184
  return {...source,lengths}
}

// A shoulder change is a translation of each arm chain. Preserve a pending
// wrist edit, the planted legs and the source clip without re-solving IK.
export function retargetArms(p,from,to){
  if((from===femaleModel)===(to===femaleModel))return p
  const factor=from===femaleModel?184/165:165/184
  const out=p.slice()
  for(const i of [5,9]){
    const offset=p[i].map((v,k)=>(v-p[2][k])*(factor-1))
    for(let j=i;j<i+4;j++)out[j]=p[j].map((v,k)=>v+offset[k])
  }
  return out
}
