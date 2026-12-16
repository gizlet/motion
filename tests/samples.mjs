// Optional native cross-check. Pass the path to the built Rust sample executable.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {sample} from '../src/motion.js'
const file='data/motions.json'
const data=JSON.parse(fs.readFileSync(file))
let worst=0,total=0
for(const c of data.clips){
  for(const fraction of [-1.7,-.07,0,.07,.16,.244,.34,.5,.625,.82,.99,1,2.32]){
    const t=fraction*c.duration
    const rust=JSON.parse(execFileSync(process.argv[2],[file,c.id,String(t)],{encoding:'utf8'}))
    const expected=sample(c,t,data.rig)
    for(let j=0;j<21;j++)for(let k=0;k<3;k++){
      worst=Math.max(worst,Math.abs(expected[j][k]-rust[j][k]));total++
    }
  }
}
assert(worst<1e-8)
console.log({coordinates:total,maximumAbsoluteError:worst})
