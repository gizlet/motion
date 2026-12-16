import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Box3,Group,Vector3} from 'three'
import {Runner} from '../src/avatar.js'
import {sample} from '../src/motion.js'
import {femaleModel,poseRig,retargetArms} from '../src/proportions.js'

const html=fs.readFileSync('docs/index.html','utf8')
const {pack}=JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])

for(const model of ['anatomy',femaleModel]){
  test(model+' sockets follow the shoulder and hip controls across all starter poses',()=>{
    const actor=new Runner(new Group(),model)
    const body=poseRig(pack.rig,model)
    const spans=[[5,actor.torso],[9,actor.torso],[13,actor.hip],[17,actor.hip]]
    for(const c of pack.clips)for(const frame of c.frames){
      const pose=sample(c,frame.time,body,true,false)
      actor.update(pose)
      actor.root.updateMatrixWorld(true)
      for(const [i,group] of spans){
        const side=pack.rig.names[i].endsWith('L')?1:-1
        const joint=new Vector3(side*body.lengths[i],0,0).applyMatrix4(group.matrixWorld)
        const delta=joint.distanceTo(new Vector3(...pose[i]))
        assert(delta<.001,c.id+' '+i+' misalignment '+delta)
      }
    }
    for(const m of Object.values(actor.mat))assert.equal(m.map,null)
  })
}

test('changing the profile preserves motion data, ankle pins and hand edits',()=>{
  const original=structuredClone(pack.rig)
  const smaller=poseRig(pack.rig,femaleModel)
  assert.equal(smaller.lengths[5],.165)
  assert.equal(smaller.lengths[9],.165)
  assert.deepEqual(pack.rig,original)
  for(const c of pack.clips){
    const p=sample(c,c.duration*.43,original)
    const other=retargetArms(p,'anatomy',femaleModel)
    const expected=sample(c,c.duration*.43,smaller)
    for(const [i,x] of other.entries()){
      assert(Math.hypot(...x.map((v,j)=>v-expected[i][j]))<1e-9)
    }
    assert.deepEqual(other.slice(13),p.slice(13))
    other[7][0]+=.021
    const back=retargetArms(other,femaleModel,'anatomy')
    assert(Math.abs(back[7][0]-p[7][0]-.021)<1e-9)
  }
})

test('the two bone studies vary locally, including the shape of the pelvis',()=>{
  function spans(key){
    const actor=new Runner(new Group(),key)
    const size=group=>new Box3().setFromObject(group).getSize(new Vector3())
    return {pelvis:size(actor.hip),chest:size(actor.torso),skull:size(actor.head)}
  }
  const a=spans('anatomy'),b=spans(femaleModel)
  assert(b.chest.x<a.chest.x&&b.chest.z<a.chest.z)
  assert(b.pelvis.x>a.pelvis.x&&b.pelvis.y<a.pelvis.y)
  assert(b.skull.x<a.skull.x)
})
