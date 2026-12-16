import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Stage} from '../src/stage-art.js'
import {sample} from '../src/motion.js'

const {pack}=JSON.parse(readFileSync('docs/index.html','utf8')
  .match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])

function stage(width,height){
  const canvas={clientWidth:width,clientHeight:height,getContext(){return {}}}
  // Exercise the real orthographic camera without starting a GPU renderer.
  const saved=globalThis.devicePixelRatio
  try{
    globalThis.devicePixelRatio=1.5
    return new Stage(canvas)
  }finally{
    if(saved===undefined)delete globalThis.devicePixelRatio
    else globalThis.devicePixelRatio=saved
  }
}

test('preview and edit project the same control points and preserve camera depth',()=>{
  const s=stage(1280,624)
  const run=pack.clips.find(c=>c.id==='run')
  s.fit(run)
  const pose=sample(run,run.duration*.417)
  for(const [axis,tilt] of [[-67,0],[47,35],[-90,-25]]){
    Object.assign(s,{axis,tilt,showJoints:false,zoom:1.2})
    s.resize(pose)
    const before=pose.map(v=>s.screen(v))
    s.showJoints=true
    s.resize(pose)
    assert.deepEqual(pose.map(v=>s.screen(v)),before)
    for(const [i,p] of pose.entries()){
      const [x,y]=before[i]
      const world=s.unproject(p,x,y)
      assert(Math.hypot(...p.map((v,k)=>v-world[k]))<1e-9)
      const moved=s.screen(s.unproject(p,x+18,y+35))
      assert(Math.abs(moved[0]-x-18)<1e-8)
      assert(Math.abs(moved[1]-y-35)<1e-8)
    }
  }
})

test('default framing keeps the action inside each pane, including low and extended poses',()=>{
  for(const [width,height,split] of [[360,472,false],[1090,650,false],[820,550,true]]){
    const s=stage(width,height)
    if(split){s.divided=true;s.skin='anatomy';s.viewX=width/2}
    for(const clip of pack.clips){
      s.fit(clip)
      for(const phase of [0,.25,.5,.75,1]){
        const pose=sample(clip,phase*clip.duration,pack.rig,true,false)
        s.resize(pose)
        for(const v of pose){
          const [x,y]=s.screen(v)
          const left=split?width/2:0,right=width>1080?width-280:width
          assert(x>=left&&x<=right&&y>=0&&y<=height,clip.id+' at '+width+'x'+height)
        }
      }
    }
  }
})
