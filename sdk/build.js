import {build} from 'esbuild'

// One committed ES module for browser imports, local copies and Git installs.
// No HTTP fetch, dependency resolution or JSON import support at run time.
await build({
  entryPoints: ['sdk/index.js'],
  bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
  minify: true, charset: 'utf8', legalComments: 'none',
  banner: {js: '// Motion SDK · generated from sdk/index.js with npm run build:sdk'},
  outfile: 'docs/motion.mjs'
})
