import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {encodeGlb} from '../src/glb.js'

test('Studio exports a single skin, an identity parent and all clips',()=>{
 const html=fs.readFileSync('docs/index.html','utf8')
 const {pack}=JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])
 const glb=encodeGlb(pack,2)
 const view=new DataView(glb.buffer)
 assert.equal(view.getUint32(0,true),0x46546c67)
 assert.equal(view.getUint32(8,true),glb.length)
 const size=view.getUint32(12,true)
 const doc=JSON.parse(new TextDecoder().decode(glb.slice(20,20+size)))
 assert.equal(doc.skins.length,1)
 assert.deepEqual(doc.skins[0].joints.map(n=>doc.nodes[n].name),pack.rig.names)
 assert(doc.nodes.some(n=>n.name==='RigRoot'&&n.children.includes(0)))
 assert.deepEqual(doc.animations.map(x=>x.name),pack.clips.map(c=>c.id))
 assert.equal(doc.materials[0].pbrMetallicRoughness.baseColorFactor[0],1)
 assert.equal(doc.buffers[0].byteLength,glb.length-size-28)
 assert(!doc.images)
})
