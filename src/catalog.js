import {unit, rig, solve} from './motion.js'

export const cameras = ['front','diag','side','high','low']
export function keypoints(person){
  const K=person.map(([x,y,s])=>s>=.25?[x,y]:null)
  const mid=(a,b,t=.5)=>{
    if(!a||!b)return null
    const x=a[0]*(1-t)+b[0]*t,y=a[1]*(1-t)+b[1]*t
    return x>=0&&x<900&&y>=0&&y<1200?[x,y]:null
  }
  const hip=mid(K[11],K[12]),chest=mid(K[5],K[6])
  const head=mid(K[3],K[4])||mid(K[1],K[2])||K[0]
  return [hip,mid(hip,chest,.45),chest,mid(chest,head,.43),head,
    K[5],K[7],K[9],mid(K[7],K[9],1.3),K[6],K[8],K[10],mid(K[8],K[10],1.3),
    K[11],K[13],K[15],null,K[12],K[14],K[16],null]
}
export function standing(){
  const legs=[[[1,0,0],[0,-1,.12],[0,-1,-.12],[0,-.34,1]],[[-1,0,0],[0,-1,.12],[0,-1,-.12],[0,-.34,1]]]
  const arms=[1,-1].flatMap(s=>[[s,0,0],[s*.22,-1,-.14],[s*.035,-1,.30],[s*.06,-1,.12]])
  return {time:0,root:[0,.922,0],dirs:[[0,1,0],[0,1,.08],[0,1,0],[0,1,.09],...arms,...legs.flat()].map(v=>unit(v))}
}
// Lift selected joint directions using the other view only for the depth sign.
// The automatic route is deliberately a starting pose, not measured 3D.
export function lift(points,other=null,prior=standing()){
  const candidates=[]
  rig.parents.slice(1).forEach((a,k)=>{
    const end=points[k+1],start=points[a]
    if(start&&end)candidates.push(Math.hypot(end[0]-start[0],end[1]-start[1])/rig.lengths[k+1])
  })
  candidates.sort((a,b)=>a-b)
  const scale=candidates[Math.floor(candidates.length*.77)]||620
  const dirs=rig.parents.slice(1).map((a,k)=>{
    const end=points[k+1],start=points[a]
    if(!end||!start)return prior.dirs[k].slice()
    const x=(end[0]-start[0])/scale,y=(start[1]-end[1])/scale
    let z=0
    if(other?.[a]&&other[k+1]){
      const lateral=(other[k+1][0]-other[a][0])/scale
      z=Math.max(-rig.lengths[k+1],Math.min(rig.lengths[k+1],(lateral-.714*x)/.7))
    }
    return unit([x,y,z],prior.dirs[k])
  })
  const f={time:0,root:[0,0,0],dirs}
  return ground(f)
}
export function ground(f){
  const j=solve(f)
  const radii=[.047,.04,.045,.04,.11,.04,.032,.027,.031,.04,.032,.027,.031,.04,.039,.069,.024,.04,.039,.069,.024]
  const dy=Math.max(...j.map((p,i)=>radii[i]-p[1]))
  f.root[1]+=dy
  if(f.pins)for(const p of Object.values(f.pins))p[1]+=dy
  return f
}
