import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Group,Vector3} from 'three'
import {Runner} from '../src/avatar.js'
import {sample} from '../src/motion.js'

const html=fs.readFileSync('docs/index.html','utf8')
const {pack}=JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])

test('skeleton sockets follow shoulder and hip controls across the starter poses',()=>{
  const actor=new Runner(new Group(),'anatomy')
  const spans=[[5,actor.torso],[9,actor.torso],[13,actor.hip],[17,actor.hip]]
  for(const c of pack.clips)for(const frame of c.frames){
    const pose=sample(c,frame.time,pack.rig,true,false)
    actor.update(pose)
    actor.root.updateMatrixWorld(true)
    for(const [i,group] of spans){
      const side=pack.rig.names[i].endsWith('L')?1:-1
      const joint=new Vector3(side*pack.rig.lengths[i],0,0).applyMatrix4(group.matrixWorld)
      const delta=joint.distanceTo(new Vector3(...pose[i]))
      assert(delta<.001,c.id+' '+i+' misalignment '+delta)
    }
  }
  for(const m of Object.values(actor.mat))assert.equal(m.map,null)
})
