import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
 rig, solve, sample, blend, poseAt, mirror, length, sub, unit, slerp, Player, validate, fromPoints
} from '../src/motion.js'

const read=name=>JSON.parse(fs.readFileSync('data/'+name+'.json','utf8'))
const pack=validate(read('motions'))
const get=id=>pack.clips.find(c=>c.id===id)
function near(a,b,e=1e-7){
 assert.ok(Math.abs(a-b)<e,a+' vs '+b)
}
function lengths(p){
 assert.equal(p.length,21)
 for(let i=1;i<p.length;i++)near(length(sub(p[i],p[rig.parents[i]])),rig.lengths[i])
}
test('all clips have fixed bone lengths and finite coordinates',()=>{
 for(const c of pack.clips){
   for(let j=0;j<=120;j++){
    const time=c.duration*j/120
    const p=sample(c,time)
    lengths(p)
    assert.ok(Math.min(...p.map(q=>q[1]))>=-1e-5,c.id)
    const again=solve(fromPoints(p))
    again.forEach((v,i)=>near(length(sub(v,p[i])),0))
   }
 }
})
test('ankle targets, ground travel and takeoff',()=>{
 for(const c of pack.clips.filter(c=>c.frames[0].pins?.L)){
  for(let j=0;j<400;j++){
    const t=c.duration*j/400,p=sample(c,t),f=poseAt(c,t)
    near(length(sub(p[15],f.pins.L)),0)
    near(length(sub(p[19],f.pins.R)),0)
  }
  if(c.speed){
   const z0=sample(c,0)[15][2]
   for(let i=0;i<30;i++){
    const t=i*c.duration*.01
    near(sample(c,t)[15][2]+t*c.speed,z0,1e-6)
   }
  }
 }
 const jump=get('jump')
 near(sample(jump,.6)[0][1]-sample(jump,.3)[0][1],.44145,1e-5)
})
test('direction blends, mirrors and loops',()=>{
 const f=poseAt(get('walk'),.27)
 const back=mirror(mirror(f));solve(back).forEach((v,i)=>near(length(sub(v,solve(f)[i])),0))
 for(let i=0;i<=20;i++){
   const a=unit([1,i,2]),b=a.map(x=>-x)
   near(length(slerp(a,b,i/20)),1)
   lengths(solve(blend(f,poseAt(get('run'),.24),i/20)))
 }
 for(const c of pack.clips.filter(c=>c.loop)){
   const p=sample(c,c.duration,rig,true,false)
   sample(c,0).forEach((v,i)=>near(length(sub(v,p[i])),0))
 }
})
test('player blends without teleporting, even when interrupted',()=>{
 const p=new Player(pack,'walk');p.tick(.1);p.play('run',.25)
 const at=p.tick(.1);p.play('jump',.17)
 p.tick(0).forEach((v,i)=>near(length(sub(v,at[i])),0))
 p.tick(4);near(p.time,1.2)
})
test('reject broken timelines, parents, lengths, NaN and duplicate identifiers',()=>{
 for(const change of [p=>p.clips.push(p.clips[1]),p=>p.clips[0].frames[0].time=.2,p=>p.clips[0].frames[3].root[1]=NaN,p=>p.rig.parents[4]=9,p=>p.rig.lengths[3]=0,p=>p.clips[0].frames[0].dirs[3]=[0,0,0]]){
   const invalid=structuredClone(pack);change(invalid)
   assert.throws(()=>validate(invalid))
 }
})
