import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {validate,solve} from '../src/motion.js'
test('public editor ships the authored motion library and no reference images',()=>{
 const html=fs.readFileSync('docs/index.html','utf8')
 const payload=JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])
 for(const k of ['photos','manual','pairs','items'])assert.deepEqual(Object.keys(payload[k]),[])
 const {clips}=validate(payload.pack)
 assert.equal(clips.length,31)
 assert.equal(clips.filter(c=>c.id.startsWith('fight/')).length,14)
 for(const c of clips)for(const frame of c.frames)assert(solve(frame).flat().every(Number.isFinite))
 assert.doesNotMatch(html,/<script\b[^>]*\ssrc=|<link\b[^>]*rel="stylesheet"/i)
})
