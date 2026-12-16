import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { encodeGlb } from '../src/glb.js'

const html = fs.readFileSync('docs/index.html', 'utf8')
const { pack } = JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])

function unpack(finish) {
  const glb = encodeGlb(pack, finish)
  const view = new DataView(glb.buffer)
  assert.equal(view.getUint32(0, true), 0x46546c67)
  assert.equal(view.getUint32(4, true), 2)
  assert.equal(view.getUint32(8, true), glb.length)
  const size = view.getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + size)))
  assert.equal(doc.buffers[0].byteLength, glb.length - size - 28)
  assert(!doc.images)
  const values = index => {
    const a = doc.accessors[index]
    const ArrayType = a.componentType === 5121 ? Uint8Array : Float32Array
    const v = doc.bufferViews[a.bufferView]
    return new ArrayType(glb.buffer, size + 28 + v.byteOffset, v.byteLength / ArrayType.BYTES_PER_ELEMENT)
  }
  return { doc, values }
}

test('Studio keeps the three runner finishes and the skeleton fallback', () => {
  const pearl = encodeGlb(pack)
  assert.deepEqual(encodeGlb(pack, 0), pearl)
  assert.deepEqual(encodeGlb(pack, 3), pearl)
  const dark = unpack(1).doc.materials[0].pbrMetallicRoughness
  const orange = unpack(2).doc.materials[0].pbrMetallicRoughness
  assert(dark.baseColorFactor[0] < .1)
  assert.equal(orange.baseColorFactor[0], 1)
})

for (const finish of [2, 'ink', 'chalk', 'neon']) {
  test('GLB ' + finish + ' carries all clips and a weighted 21-joint rig', () => {
    const { doc, values } = unpack(finish)
    assert.equal(doc.skins.length, 1)
    assert.deepEqual(doc.skins[0].joints.map(n => doc.nodes[n].name), pack.rig.names)
    assert(doc.nodes.some(n => n.name === 'RigRoot' && n.children.includes(0)))
    assert.deepEqual(doc.animations.map(x => x.name), pack.clips.map(c => c.id))
    for (const anim of doc.animations) {
      assert(anim.channels.length > 0)
      for (const channel of anim.channels) {
        assert(doc.skins[0].joints.includes(channel.target.node))
        const s = anim.samplers[channel.sampler]
        assert.equal(doc.accessors[s.input].count, doc.accessors[s.output].count)
      }
    }
    const primitives = doc.meshes[0].primitives
    const influenced = new Set()
    for (const { attributes: a } of primitives) {
      for (const attr of Object.values(a)) assert.equal(doc.accessors[attr].count, doc.accessors[a.POSITION].count)
      const joints = values(a.JOINTS_0)
      const weights = values(a.WEIGHTS_0)
      for (let i = 0; i < weights.length; i++) if (weights[i] > 0) influenced.add(joints[i])
      for (let i = 0; i < weights.length; i += 4) {
        assert(Math.abs(weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3] - 1) < 1e-5)
      }
    }
    assert.deepEqual(influenced, new Set(doc.skins[0].joints))
    if (finish === 'ink') assert.deepEqual(doc.materials.map(m => m.name), ['Ink', 'Vermilion silk'])
    if (finish === 'chalk') assert.deepEqual(doc.materials.map(m => m.name), ['Chalk', 'Eyes', 'Crown'])
    if (finish === 'neon') {
      const colors = values(primitives[0].attributes.COLOR_0)
      assert(colors.every(x => x >= 0 && x <= 1))
      assert(new Set(colors).size > 20)
      assert(doc.materials.find(m => m.name === 'Halo').emissiveFactor[2] > .8)
    }
  })
}
