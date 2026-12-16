import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { AnimationMixer, Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Runner } from '../src/avatar.js'
import { sample } from '../src/motion.js'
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

test('Studio keeps the numeric runner finishes and the skeleton fallback', () => {
  const pearl = encodeGlb(pack)
  assert.deepEqual(encodeGlb(pack, 0), pearl)
  assert.deepEqual(encodeGlb(pack, 3), pearl)
  const dark = unpack(1).doc.materials[0].pbrMetallicRoughness
  const orange = unpack(2).doc.materials[0].pbrMetallicRoughness
  assert(dark.baseColorFactor[0] < .1)
  assert.equal(orange.baseColorFactor[0], 1)
})

for (const finish of [2, 'falcon', 'ink', 'chalk', 'neon']) {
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
        if (finish === 'falcon' && channel.target.path === 'rotation') {
          // The built-in sweep, burst and routine swing across the shoulder
          // axis. A flipped elbow or wrist can move 100° in a single sample.
          const q = values(s.output)
          for (let i = 4; i < q.length; i += 4) {
            let dot = 0
            for (let k = 0; k < 4; k++) dot += q[i + k] * q[i + k - 4]
            assert(dot > .95, anim.name + ' rotation jump on ' + doc.nodes[channel.target.node].name)
          }
        }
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


test('Falcon uses the Studio armour geometry, materials and articulated end plates', async () => {
  const runner = new Runner(new Group())
  runner.finish(3)
  const glb = encodeGlb(pack, 'falcon')
  const { scene, animations } = await new GLTFLoader().parseAsync(glb.buffer, '')
  const byMaterial = new Map()
  scene.traverse(node => {
    if (node.isSkinnedMesh) byMaterial.set(node.material.name, node)
  })
  const names = new Map()
  for (const [name, mat] of Object.entries(runner.mat)) {
    names.set(mat, name)
    const loaded = byMaterial.get(name).material
    assert.deepEqual(loaded.color.toArray(), mat.color.toArray())
    assert.equal(loaded.metalness, mat.metalness)
    assert.equal(loaded.roughness, mat.roughness)
    for (const key of ['r', 'g', 'b']) {
      const expected = mat.emissive[key] * mat.emissiveIntensity
      assert(Math.abs(loaded.emissive[key] * loaded.emissiveIntensity - expected) < 1e-6)
    }
  }

  // Compare rendered plate positions rather than only checking joint centres.
  const groups = [runner.hip, runner.waist, runner.torso, runner.collar, runner.head]
  for (const { top, lower, end } of runner.limbs) groups.push(top, lower, end)
  const mixer = new AnimationMixer(scene)
  for (const id of ['run', 'P003', 'fight/cross', 'fight/sweep', 'fight/burst', 'routine']) {
    const clip = pack.clips.find(c => c.id === id)
    const time = clip.frames[Math.floor(clip.frames.length * .35)].time
    runner.update(sample(clip, time, pack.rig))
    runner.root.updateMatrixWorld(true)
    const action = mixer.clipAction(animations.find(a => a.name === id))
    action.reset().play()
    action.time = time
    mixer.update(0)
    scene.updateMatrixWorld(true)
    const counts = new Map()
    for (const group of groups) group.traverse(mesh => {
      if (!mesh.isMesh) return
      const name = names.get(mesh.material)
      const out = byMaterial.get(name)
      const positions = mesh.geometry.attributes.position
      const start = counts.get(name) ?? 0
      counts.set(name, start + positions.count)
      for (let i = 0; i < positions.count; i += 37) {
        const expected = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
        const actual = out.getVertexPosition(start + i, new Vector3())
        assert(actual.distanceTo(expected) < 1e-5, id + ' / ' + name + ' / ' + (start + i))
      }
    })
    for (const [name, out] of byMaterial) {
      assert.equal(out.geometry.attributes.position.count, counts.get(name))
    }
    action.stop()
  }
})
