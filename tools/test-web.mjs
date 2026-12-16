// Run against the exact package under a prefix, with the real input bridge
// from gizlet/device-input. No installed launcher or Store account needed.
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {resolve,join,extname} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const sdk=process.env.GIZLET_INPUT_WEB
if(!sdk)throw Error('Set GIZLET_INPUT_WEB to device-input/web/src')
const base='/play/github.com/gizlet/motion/test/'
const prefix='/sdk/input/'
const testPage='<!doctype html><iframe width="512" height="288" sandbox="allow-scripts"></iframe><script type="module">import {connectFrame} from "/sdk/input/1.js";const f=document.querySelector("iframe"); window.host=connectFrame(f,{storage:{load:()=>({}),save:(k,v)=>window.lastSave=v}});f.src="'+base+'index.html"</script>'
const server=createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname
 if(route==='/'){res.setHeader('Content-Type','text/html');return res.end(testPage)}
 if(route==='/favicon.ico'){res.writeHead(204);return res.end()}
 const lib=route.startsWith(prefix)
 const filename=route.slice(lib?prefix.length:base.length)
 if((!lib&&!route.startsWith(base))||!/^[a-z0-9-]+\.(css|js|html)$/.test(filename)){res.writeHead(404);return res.end()}
 const file=lib?join(sdk,filename==='1.js'?'index.js':filename):resolve('dist/web',filename)
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[extname(file)])
 if(!lib&&filename==='index.html'&&req.headers['sec-fetch-dest']==='iframe'){
   const self='http://127.0.0.1:'+server.address().port
   res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src "+self+base+" "+self+prefix+"; style-src "+self+base+" 'unsafe-inline'; img-src data: blob:;")
 }
 try{res.end(readFileSync(file))}catch{res.writeHead(404);res.end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
let b
try{
 b=await chromium.launch({channel:process.env.CHROME_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 const root='http://127.0.0.1:'+server.address().port
 for(const hosted of [false,true]){
   const p=await b.newPage({viewport:{width:560,height:700}})
   const errors=[]
   p.setDefaultTimeout(6000)
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160))})
   p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
   await p.goto(root+(hosted?'/':base+'index.html'))
   const f=hosted?p.frameLocator('iframe'):p
   const expect=async(s,t)=>f.locator(s).filter({hasText:t}).first().waitFor()
   await expect('#clip','奔跑')
   assert.equal(await f.locator('#frames button').count(),7)
   await f.locator('#frames [data-id="run"]').waitFor({state:'visible'})
   if(process.env.MOTION_WEB_SHOTS)await p.screenshot({path:join(process.env.MOTION_WEB_SHOTS,hosted?'hosted-run.png':'standalone-run.png')})
   const tap=async key=>{await p.keyboard.down(key);await p.waitForTimeout(75);await p.keyboard.up(key);await p.waitForTimeout(65)}
   await tap('ArrowRight');await expect('#clip','下蹲')
   await tap('ArrowLeft');await expect('#clip','奔跑')
   await tap('ArrowDown');await expect('#clip','格斗待机')
   await tap('KeyU');await expect('#speed','0.5×')
   await tap('KeyI');await expect('#skinName','骨架')
   await tap('Space');await f.locator('#play[aria-label="暂停"]').waitFor()
   await tap('Space');await f.locator('#play[aria-label="播放"]').waitFor()
   if(hosted){
     assert.equal(await f.locator('.padbar').isVisible(),false)
     await p.evaluate(()=>{window.host.press('finger','right')})
     await expect('#clip','移步')
     await p.evaluate(()=>window.host.release('finger'))
   }else{
     await p.locator('[data-action=right]').click({delay:80})
     await expect('#clip','移步')
   }
   // A clip changes as it reaches the center, before the spring settles.
   const centered=()=>f.locator('#frames [aria-pressed=true]').evaluate(async button=>{
     const mid=el=>{const box=el.getBoundingClientRect();return box.x+box.width/2}
     const limit=performance.now()+3000
     while(Math.abs(mid(button)-mid(button.parentNode))>.5){
       if(performance.now()>limit)throw Error('Carousel did not settle on '+button.dataset.id)
       await new Promise(requestAnimationFrame)
     }
   })
   await centered()
   if(process.env.MOTION_WEB_SHOTS)await p.screenshot({path:join(process.env.MOTION_WEB_SHOTS,hosted?'hosted.png':'standalone.png')})
   const strip=await f.locator('#frames').boundingBox()
   const x=strip.x+strip.width*.74,y=strip.y+strip.height*.5
   // Cross the seam in both directions, then drag two slots and tap.
   await p.mouse.move(x,y)
   await p.mouse.wheel(-100,0);await expect('#clip','格斗待机')
   await p.mouse.wheel(-100,0);await expect('#clip','胜利')
   await p.mouse.wheel(0,100);await expect('#clip','格斗待机')
   await p.mouse.wheel(0,100);await expect('#clip','移步')
   await centered()
   await p.mouse.move(x,y);await p.mouse.down()
   await p.mouse.move(x-strip.width*.48,y,{steps:12})
   await expect('#clip','直拳')
   await p.mouse.up()
   await centered()
   await expect('#clip','直拳')
   await f.locator('#frames [data-id="fight/kick"]').click()
   await expect('#clip','侧踢')
   await f.locator('#star').click()
   await f.locator('[data-tab="saved"]').click()
   assert.equal(await f.locator('#frames .motion').count(),1)
   if(!hosted){
     await p.reload()
     await expect('#clip','侧踢')
     await expect('#skinName','骨架')
     await expect('#speed','0.5×')
     await f.locator('#star[aria-pressed=true]').waitFor()
   }else{
     await p.waitForFunction(()=>window.lastSave?.includes('fight/kick'))
   }
   assert.deepEqual(errors,[])
   await p.close()
   console.log(hosted?'PASS hosted sandbox':'PASS standalone')
 }
}finally{await b?.close();server.close()}
