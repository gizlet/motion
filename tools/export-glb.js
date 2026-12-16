// Offline Figure Motion 1 -> glTF 2.0. The mesh and all clips share one skin.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { encodeGlb } from '../src/glb.js'

const { values, positionals } = parseArgs({
  options: {
    input: { type: 'string', short: 'i' },
    output: { type: 'string', short: 'o' },
    help: { type: 'boolean', short: 'h' }
  },
  allowPositionals: true
})
const usage = 'node tools/export-glb.js [input.json] [output.glb]  (or -i input.json -o output.glb)'
if (values.help) {
  console.log(usage)
  process.exit(0)
}
const root = fileURLToPath(new URL('..', import.meta.url))
const input = resolve(values.input ?? positionals.shift() ?? resolve(root, 'data/motions.json'))
const output = resolve(values.output ?? positionals.shift() ?? resolve(root, 'dist/figure-motion.glb'))
if (positionals.length || input === output) throw new Error(usage)
const pack=JSON.parse(readFileSync(input, 'utf8'))
const bytes=encodeGlb(pack)
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output,bytes)
console.log(output + ' · ' + pack.rig.names.length + ' joints · ' + pack.clips.length + ' animations')
