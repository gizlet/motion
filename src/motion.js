// Engine-independent world-space skeleton. Units are metres and seconds.
export const rig = {
  names: 'pelvis spine chest neck head shoulderL elbowL wristL handL shoulderR elbowR wristR handR hipL kneeL ankleL toeL hipR kneeR ankleR toeR'.split(' '),
  parents: [-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19],
  lengths: [0,.20,.24,.095,.152,.184,.295,.258,.115,.184,.295,.258,.115,.095,.442,.424,.162,.095,.442,.424,.162]
}
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(a,n)=>[a[0]*n,a[1]*n,a[2]*n]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const length=a=>Math.hypot(...a)
export const unit=(a,fallback=[0,1,0])=>length(a)<1e-10 ? fallback : mul(a,1/length(a))
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t))
export const sides=['L','R']
export const legs={L:13,R:17}
const X=[1,0,0], Y=[0,1,0], Z=[0,0,1]
export function slerp(a,b,t){
  a=unit(a);b=unit(b)
  if(t<=0)return a
  if(t>=1)return b
  const d=clamp(dot(a,b),-1,1)
  if(d>.9995)return unit(mix(a,b,t))
  if(d<-.9995){
    const via=unit(cross(a,Math.abs(a[0])<.9?X:Y))
    return t<.5?slerp(a,via,t*2):slerp(via,b,2*t-1)
  }
  const arc=Math.acos(d)
  return mul(add(mul(a,Math.sin((1-t)*arc)),mul(b,Math.sin(t*arc))),1/Math.sin(arc))
}
export function validate(pack){
  const fail=msg=>{throw new Error('Invalid Figure Motion pack · '+msg)}
  const vec=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6)
  const r=pack?.rig
  if(pack?.version!==1||!r||!['names','parents','lengths'].every(k=>Array.isArray(r[k])&&r[k].length===21))fail('rig')
  rig.names.forEach((name,i)=>{
    if(name!==r.names[i]||rig.parents[i]!==r.parents[i]||!Number.isFinite(r.lengths[i])||
       (i===0?r.lengths[i]!==0:r.lengths[i]<.00001))fail('joint '+i)
  })
  if(!Array.isArray(pack.clips)||!pack.clips.length)fail('clips')
  const seen=new Set()
  for(const clip of pack.clips){
    if(!clip||typeof clip.id!=='string'||!clip.id.trim()||seen.has(clip.id)||typeof clip.name!=='string'||typeof clip.loop!=='boolean')fail('clip id or label')
    seen.add(clip.id)
    if(!(Number.isFinite(clip.duration)&&clip.duration>0)||!Array.isArray(clip.frames)||clip.frames[0]?.time!==0)fail('timing')
    if(clip.speed!==undefined&&!Number.isFinite(clip.speed))fail('speed')
    let last=-1
    for(const f of clip.frames){
      if(!Number.isFinite(f.time)||f.time<=last||f.time>clip.duration)fail('frame time')
      last=f.time
      if(!vec(f.root)||!Array.isArray(f.dirs)||f.dirs.length!==20||f.dirs.some(d=>!vec(d)||length(d)<1e-10))fail('directions')
      if(f.pins!==undefined&&(!f.pins||Array.isArray(f.pins)||typeof f.pins!=='object'||Object.keys(f.pins).some(s=>!sides.includes(s)||!vec(f.pins[s]))))fail('pins')
    }
  }
  return pack
}
export function blend(a,b,t){
  t=clamp(t,0,1)
  const pins={},weights={}
  for(const s of sides){
    const x=a.pins?.[s],y=b.pins?.[s]
    const w=x?(a.weights?.[s]??1)*(1-t):0,v=y?(b.weights?.[s]??1)*t:0
    if(w+v>0){
      pins[s]=x&&y?mix(x,y,v/(w+v)):[...(x||y)]
      weights[s]=w+v
    }
  }
  return {root:mix(a.root,b.root,t),dirs:a.dirs.map((d,i)=>slerp(d,b.dirs[i],t)),pins,weights}
}
export function poseAt(clip,time,wrap=clip.loop){
  const f=clip.frames, duration=clip.duration
  let t=wrap?time%duration:clamp(time,0,duration)
  if(t<0)t+=duration
  let lo=0,hi=f.length
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(f[mid].time<=t)lo=mid
    else hi=mid
  }
  if(hi===f.length)return blend(f[lo],f[lo],0)
  return blend(f[lo],f[hi],(t-f[lo].time)/(f[hi].time-f[lo].time))
}
// Rotate two connected segments without changing their lengths. Translate their child.
export function reach(p,i,target,r=rig,pole=null){
  const [base,joint,tip]=p.slice(i,i+3)
  const a=r.lengths[i+1],b=r.lengths[i+2],delta=sub(target,base)
  const axis=unit(delta,unit(sub(tip,base),[0,-1,0]))
  const span=clamp(length(delta),Math.abs(a-b)+1e-6,a+b-1e-6)
  const project=v=>sub(v,mul(axis,dot(v,axis)))
  let bend=project(pole||sub(joint,base))
  if(length(bend)<1e-5)bend=project(Math.abs(axis[2])>.95?X:Z)
  const along=(span*span+a*a-b*b)/(2*span)
  p[i+1]=add(add(base,mul(axis,along)),mul(unit(bend),Math.sqrt(Math.max(0,a*a-along*along))))
  p[i+2]=add(base,mul(axis,span))
  p[i+3]=add(p[i+3],sub(p[i+2],tip))
  return p
}
export function solve(frame,r=rig,lock=true){
  const p=[[...frame.root]]
  for(let i=1;i<21;i++)p[i]=add(p[r.parents[i]],mul(unit(frame.dirs[i-1]),r.lengths[i]))
  if(lock)for(const s of sides){
    if(frame.pins?.[s])reach(p,legs[s],mix(p[legs[s]+2],frame.pins[s],frame.weights?.[s]??1),r)
  }
  return p
}
export const sample=(clip,time,r=rig,lock=true,wrap=clip.loop)=>solve(poseAt(clip,time,wrap),r,lock)
export function fromPoints(p,time=0,pins={},r=rig){
  return {time,root:[...p[0]],dirs:p.slice(1).map((q,i)=>unit(sub(q,p[r.parents[i+1]]))),pins}
}
export function mirror(frame){
  const a=[0,1,2,3,4,9,10,11,12,5,6,7,8,17,18,19,20,13,14,15,16]
  const flip=v=>[-v[0],v[1],v[2]],pins={}
  if(frame.pins?.L)pins.R=flip(frame.pins.L)
  if(frame.pins?.R)pins.L=flip(frame.pins.R)
  return {time:frame.time,root:flip(frame.root),dirs:a.slice(1).map(i=>flip(frame.dirs[i-1])),pins}
}
// In-place animation. Consume distance in a game controller, not in the skeleton.
export class Player{
  constructor(pack,id=pack.clips[0].id){
    this.pack=validate(pack)
    this.distance=0
    this.play(id,0)
  }
  play(id,fade=.16){
    const clip=this.pack.clips.find(c=>c.id===id)
    if(!clip)throw new Error('Unknown clip '+id)
    const before=this.clip&&fade>0?this.pose():null
    this.fade=fade;this.before=before;this.elapsed=0
    this.time=0;this.clip=clip
  }
  pose(){
    const current=poseAt(this.clip,this.time)
    if(!this.before)return current
    const t=clamp(this.elapsed/this.fade,0,1)
    return blend(this.before,current,t*t*(3-2*t))
  }
  tick(dt){
    const step=this.clip.loop?dt:clamp(this.time+dt,0,this.clip.duration)-this.time
    this.time+=step
    if(this.clip.loop)this.time=((this.time%this.clip.duration)+this.clip.duration)%this.clip.duration
    this.elapsed+=Math.abs(dt)
    if(this.elapsed>=this.fade)this.before=null
    this.distance+=step*(this.clip.speed||0)
    return solve(this.pose(),this.pack.rig)
  }
}
