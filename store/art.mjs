// Regenerate the cartridge artwork from the gallery's motion data and brushes.
// From the repository root, run node store/art.mjs with Playwright and Chrome.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {sample} from '../src/motion.js'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const art=buildSync({
  stdin:{contents:"export {paper} from './src/gallery/landscape.js';export {paintInk} from './src/gallery/ink.js'",resolveDir:process.cwd()},
  bundle:true,globalName:'MotionArt',write:false
}).outputFiles[0].text
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
try {
  const page=await browser.newPage({offline:true})
  await page.setContent('<canvas></canvas>')
  await page.addScriptTag({content:art})
  const clip=JSON.parse(readFileSync('data/motions.json','utf8')).clips.find(c=>c.id==='run')
  const pose=sample(clip,clip.duration*.435)
  for(const name of ['icon.png','pattern.png','cover.jpg']){
    const result=await page.evaluate(({pose,name})=>{
      const canvas=document.querySelector('canvas'), c=canvas.getContext('2d')
      const red='#d8432b', ink='#141917'
      function shape(path,color){
        c.fillStyle=color
        c.fill(new Path2D(path))
      }
      function oval(x,y,rx,ry,color,slope=0){
        c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,slope,0,2*Math.PI);c.fill()
      }
      let seed=354
      const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
      canvas.width=canvas.height=512
      if(name==='pattern.png'){
        for(let i=0;i<16;i++){
          c.strokeStyle=i%4===0?'#fff7da31':'#feedde12'
          c.lineWidth=i%4===0?4:2
          c.beginPath()
          const y=32*i
          for(let x=0;x<=512;x+=2){
            const a=x/512*Math.PI*2
            c.lineTo(x,y+16+14*Math.sin(a)+6*Math.sin(a*2+i*.19))
          }
          c.stroke()
        }
      }else if(name==='cover.jpg'){
        MotionArt.paper(canvas,1920,1080,1)
        const yaw=-1.19,u=461
        const joints=pose.map(([x,y,z])=>[
          1160+u*(Math.cos(yaw)*x-z*Math.sin(yaw)),933-y*u,Math.sin(yaw)*x+Math.cos(yaw)*z])
        for(let i=0;i<76;i++){
          oval(1124+rand()*340,942+rand()*19,10+rand()**3*305,rand()**2*3,'#18302a44',-.031)
        }
        MotionArt.paintInk(c,joints,u,.31,.435,{facing:1,accent:red})
        c.fillStyle=ink
        c.font='italic 900 154px Arial, sans-serif'
        c.letterSpacing='-8px'
        c.fillText('Motion',240,380)
        shape('M237 416 L702 401 L425 416 L217 427 Z',red)
      }else{
        c.fillStyle='#f6efde';c.fillRect(0,0,512,512)
        oval(258,274,158,158,'#ef9f73')
        shape('M0 210 C90 218 199 61 311 146 C213 101 86 310 0 260Z',red)
        shape('M0 290 C94 296 166 136 286 159 C173 157 137 290 0 315Z','#a1261e')
        shape('M283 126 C260 136 219 119 130 149 Q89 162 44 133 Q81 155 135 125 C181 98 229 120 283 126Z','#a1261e')
        shape('M304 208 Q288 276 228 329 C201 363 182 431 138 480 L250 512 Q292 438 302 384 Q294 324 348 220Z',ink)
        shape('M328 257 C253 255 186 302 149 348 Q142 371 203 446 L219 424 L191 359 Q251 322 300 317Z',ink)
        shape('M320 258 L352 311 L411 236 L438 235 L372 355 Q354 371 337 351 L296 312Z',ink)
        oval(341,164,89,88,ink)
        shape('M248 149 C310 139 361 190 434 127 L433 151 C369 198 297 153 244 178Z',red)
        for(let i=0;i<28;i++){
          const x=55+rand()*171,y=290-(x-55)*.71+rand()*50
          oval(x,y,rand()*9,rand()*2.7,'#141917af',-.6)
        }
        shape('M0 468 L167 423 L120 463 L277 433 L198 490 L361 446 L264 498 L512 470 L512 512 L0 512Z',ink)
        for(let i=0;i<160;i++)oval(rand()*512,497-50*rand(),rand()**3*125,rand()*2,'#14191790',-.22)
      }
      return canvas.toDataURL(name.endsWith('jpg')?'image/jpeg':'image/png',.95).split(',')[1]
    },{pose,name})
    writeFileSync(new URL(name,import.meta.url),Buffer.from(result,'base64'))
  }
}finally{
  await browser.close()
}
