import {buildSync} from 'esbuild'
import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const arg=process.argv.indexOf('--brief')
const brief=arg>0?process.argv[arg+1]:''
const gzl=process.argv.includes('--gizlet')
const bundle=entry=>buildSync({entryPoints:['src/gallery/'+entry+'.js'],bundle:true,write:false,minify:true,charset:'utf8',legalComments:'none',format:entry==='illustration'?'esm':'iife'}).outputFiles[0].text
const data=read('docs/studio.html').match(/id="data">(.+?)<\/script>/s)[1]
if(!brief&&!gzl){fs.writeFileSync('docs/ink.mjs',bundle('illustration'));process.exit(0)}
const code=bundle('main').replace(/[ \t]+$/gm,'')
const css=read('src/gallery/theme.css')
const fields={
 META:brief?'<meta name="orgs" content="gizlet">':'<meta name="description" content="Motion 3D 动作馆，选择动作、转动视角、慢放和导出方形插画。">',
 DOCBAR:brief?read(brief+'/header.html'):'',NOTES:brief?read(brief+'/spec.html'):'',
 KIND:brief?'brief':gzl?'gzl':'page',
 CODE:'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>',
 THEME:'<style>'+css+(brief?read(brief+'/spec.css'):'')+'</style>',
 LICENSE:read('notices/three.txt'),DATA:data
}
if(gzl){
 fs.mkdirSync('dist/web',{recursive:true})
 fs.writeFileSync('dist/web/gallery.js',code)
 fs.writeFileSync('dist/web/controls.js',read('src/gallery/controls.js'))
 fs.writeFileSync('dist/web/gallery.css',css+'\n'+read('src/gallery/gizlet.css'))
 fields.THEME='<link rel="stylesheet" href="./gallery.css">'
 fields.CODE='<script type="module" src="./controls.js"></script>'
}
const html=read('src/gallery/index.html').replace(/__(\w+)__/g,(_,k)=>fields[k])
const out=brief?brief+'/motion.html':gzl?'dist/web/index.html':'docs/index.html'
if(/\/Volumes\/|\/Users\/|data:image\/(png|webp);base64|__DATA__|__THEME__/.test(html))throw Error('Unexpected private or unexpanded content')
fs.writeFileSync(out,html)
console.log('Built',out,Buffer.byteLength(html))
