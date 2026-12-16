// Both front ends consume Figure Motion 1. Playback, blending and IK stay in
// the same module as the editor so a browser needs no renderer or WASM.
import {Player, solve, validate} from '../src/motion.js'
import base from '../data/motions.json' with {type: 'json'}
import fight from '../data/fight.json' with {type: 'json'}

export * from '../src/motion.js'

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const field of Object.values(value)) freeze(field)
  }
  return value
}

function seconds(fade) {
  return Number.isFinite(fade) && fade > 0 ? fade : 0
}

export class Library {
  #packs = new Map()
  #lengths

  static builtin() {
    return new Library().addPack('base', base).addPack('fight', fight)
  }

  addPack(prefix, data) {
    if (typeof prefix !== 'string' || !prefix.trim() || prefix.includes('/') || this.#packs.has(prefix)) {
      throw new Error('Invalid or duplicate pack name ' + prefix)
    }
    const pack = validate(structuredClone(data))
    if (this.#lengths?.some((n, i) => pack.rig.lengths[i] !== n)) {
      throw new Error('Bone lengths differ for ' + prefix)
    }
    // Player.pose() uses weights internally when blending foot contacts.
    // Serialized keyframes use only pins, just like the Rust loader.
    for (const clip of pack.clips) for (const frame of clip.frames) delete frame.weights
    this.#packs.set(prefix, freeze(pack))
    this.#lengths = pack.rig.lengths
    return this
  }

  pack(prefix) { return this.#packs.get(prefix) }

  clip(key) {
    const i = key.indexOf('/')
    const clip = i > 0 && this.pack(key.slice(0, i))?.clips.find(c => c.id === key.slice(i + 1))
    if (!clip) throw new Error('Unknown motion ' + key + '. Use pack/clip.')
    return clip
  }

  *clips() {
    for (const prefix of [...this.#packs.keys()].sort()) {
      for (const clip of this.pack(prefix).clips) yield [prefix, clip]
    }
  }

  actor(key) { return new Actor(this, key) }
}

export class Actor {
  #library
  #base
  #key
  #player
  #oneShot = null

  constructor(library, key) {
    const clip = library.clip(key)
    this.#library = library
    this.#base = this.#key = key
    this.#player = new Player(library.pack(key.split('/', 1)[0]), clip.id)
  }

  get key() { return this.#key }
  get clip() { return this.#player.clip }
  get time() { return this.#player.time }
  get distance() { return this.#player.distance }
  isOneShot() { return this.#oneShot !== null }

  #start(key, clip, fade) {
    // Keep the same clock object across packs so travel and the pose of an
    // interrupted fade carry over. The library guarantees equal bone lengths.
    this.#player.pack = this.#library.pack(key.split('/', 1)[0])
    this.#player.play(clip.id, seconds(fade))
    this.#key = key
  }

  play(key, fade = 0) {
    this.#start(key, this.#library.clip(key), fade)
    this.#base = key
    this.#oneShot = null
  }

  setBase(key, fade = 0) {
    if (key === this.#base) return
    const clip = this.#library.clip(key)
    if (!this.isOneShot()) this.#start(key, clip, fade)
    this.#base = key
  }

  playOnce(key, fade = 0) {
    const clip = this.#library.clip(key)
    if (clip.loop) throw new Error('Use setBase for looping clip ' + key)
    this.#oneShot = Math.min(seconds(fade), clip.duration)
    this.#start(key, clip, this.#oneShot)
  }

  sample() { return solve(this.#player.pose(), this.#player.pack.rig) }

  tick(dt) {
    if (!Number.isFinite(dt)) return this.sample()
    if (this.isOneShot()) {
      const left = this.clip.duration - this.time
      if (dt >= left) {
        this.#player.tick(left)
        this.play(this.#base, this.#oneShot)
        dt -= left
      }
    }
    return this.#player.tick(dt)
  }
}
