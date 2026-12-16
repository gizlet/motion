// The public bundle includes two animation packs and the authored studies. User reference files
// are loaded on demand in the browser or included via an explicit local build.
import fs from 'node:fs'
import path from 'node:path'
import {buildSync} from 'esbuild'
import {studies} from '../src/studies.js'
import {validate} from '../src/motion.js'
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read('data/'+p+'.json'))
const base=validate(json('motions')),fight=validate(json('fight'))
if(JSON.stringify(base.rig)!==JSON.stringify(fight.rig))throw Error('Expected matching rigs')
const customNames={idle:'格斗待机',step:'移步',guard:'格挡',jab:'直拳',cross:'连拳',kick:'侧踢',upper:'上勾拳',sweep:'低扫',burst:'回旋踢',hurt:'受击',dodge:'闪避',jump:'腾跃',ko:'倒地',victory:'胜利'}
const pack=validate({...base,clips:[...base.clips,...fight.clips.map(c=>({...c,id:'fight/'+c.id,name:customNames[c.id]||c.name})),...studies()]})
const local=process.argv[2]==='--local'
const payload={pack,items:{},manual:{},pairs:[],photos:{}}
if(local){
  const folder=process.argv[3]
  if(!folder)throw Error('Specify a local thumbnail folder')
  const patches=json('pairs').items
  payload.items={...json('landmarks').items,...patches}
  payload.manual=json('manual')
  payload.pairs=Object.keys(patches)
  for(const name of Object.keys(payload.items)){
    if(!/^[a-z\d_]+$/i.test(name))throw Error('Invalid reference name')
    const img=fs.readFileSync(path.join(folder,name+'.webp'))
    payload.photos[name]='data:image/webp;base64,'+img.toString('base64')
  }
}
const js=buildSync({entryPoints:['src/app.js'],bundle:true,minify:true,legalComments:'none',charset:'utf8',write:false}).outputFiles[0].text.replace(/<\/script/gi,'<\\/script').replace(/[ \t]+$/gm,'')
const fields={CSS:read('src/style.css').trim()+'\n'+read('src/atlas-theme.css').trim(),JS:js,LICENSE:read('node_modules/three/LICENSE').trim(),DATA:JSON.stringify(payload).replaceAll('<','\\u003c')}
const html=read('src/template.html').replace(/__([A-Z]+)__/g,(_,k)=>fields[k])
const dest=local?'dist/Motion Studio.html':'docs/index.html'
if(!local&&(/data:image\/(png|webp);base64|\/Users\/|\/Volumes\/|__DATA__|__JS__|__CSS__/.test(html)||html.length>3_000_000))throw Error('Unexpected content in public bundle')
fs.mkdirSync(path.dirname(dest),{recursive:true})
fs.writeFileSync(dest,html)
// Both file:// entry points are fully self-contained. The path only sets
// whether the inspector starts open, never a different editor or renderer.
if(!local)fs.writeFileSync('docs/studio.html',html)
console.log('Built',dest,pack.clips.length,'clips',Object.keys(payload.photos).length,'local images')
