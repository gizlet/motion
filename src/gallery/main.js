import {Stage} from '../stage.js'
import {sample,clamp} from '../motion.js'
import {poseRig} from '../proportions.js'
import {skins} from '../skins.js'
import {defaultFinish} from '../avatar.js'
import {cameraLift,createReel,scenery} from './reel.js'
import {paper} from './landscape.js'
import {drawInkPose,drawSquare} from './illustration.js'
import {icon} from './icons.js'
const $=id=>document.getElementById(id)
const set=(b,active)=>b.setAttribute('aria-pressed',String(active))
const click=(id,fn)=>$(id).onclick=fn
for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i)
const {pack}=JSON.parse($('data').textContent)
const player=window.gizletInput
const prototype=document.body.classList.contains('brief')
const packaged=document.body.classList.contains('gzl')
if(packaged)pack.clips=pack.clips.filter(c=>!c.id.startsWith('study/'))
const params=new URLSearchParams(location.search)
const category=c=>c.frames.length===1?'pose':c.id.startsWith('fight/')?'fight':'base'
const key=c=>c.id.startsWith('fight/')||c.id.startsWith('study/')?c.id:'base/'+c.id
const labels={base:'基础',fight:'格斗',pose:'定姿',saved:'收藏'}
const saved=new Set()
let clip=pack.clips.find(c=>[c.id,key(c)].includes(params.get('pose')))??pack.clips.find(c=>c.id==='run')
let group=category(clip),list=[],skin='ink',playing=false,repeat=true,speed=1,ghost=false,t=0,zoom=1,yaw=-67,tilt=0
let last=0,drag,dirty=true,paperSize='',timer
const stage=new Stage($('world'))
const reel=packaged?createReel($('frames'),move):null
if(reel){
 stage.grid.visible=false
 document.querySelector('.player').remove()
}

const isStill=()=>clip.frames.length===1
const clipPose=(at=t)=>sample(clip,at,poseRig(pack.rig,skin),true,false)
const startPhase=c=>c.frames.length===1?0:({run:.417,jump:.46,wave:.37,squat:.48,'fight/kick':.46,'fight/burst':.44,'fight/jab':.44,'fight/sweep':.52,'fight/ko':.98,walk:.24})[c.id]??.35
const defaultYaw=c=>c.id==='run'?-67:c.id==='walk'?-62:c.id==='P072'?-16:c.id.startsWith('fight/')?-43:c.id==='P075'?-7:-24
function toast(msg){
 $('notice').textContent=msg;$('notice').hidden=false
 clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,1900)
}
function pause(next=false){
 playing=next&&!isStill();last=performance.now()
 if(reel){
   $('toggleLabel').textContent=isStill()?'下一姿':playing?'暂停':'播放'
   return
 }
 $('play').innerHTML='<i>'+icon(playing?'pause':'play')+'</i>'
 $('play').setAttribute('aria-label',playing?'暂停':'播放')
}
function transport(){
 if(!playing&&t>=clip.duration)t=0
 pause(!playing);dirty=true
}
function reset(){yaw=defaultYaw(clip);tilt=0;zoom=1;dirty=true}
function render(){
 dirty=false
 const p=clipPose(),phase=t/clip.duration
 const w=$('world').clientWidth,h=$('world').clientHeight
 if(!w||!h)return
 stage.axis=yaw;stage.tilt=tilt
 const trails=ghost&&!isStill()?[.075,.15].map(dt=>[clipPose(Math.max(0,t-dt)),0]):[]
 if(reel){
   const height=$('screen').clientHeight
   const size=w+'-'+height+'-'+skin
   if(paperSize!==size){
     scenery($('land'),w,height,stage.ratio,skin)
     reel.resize(skin,w/height);paperSize=size
   }
 }
 if(skin==='ink'){
   stage.resize(p)
   const c=stage.ctx,d=stage.ratio
   if(!reel&&paperSize!==w+'-'+h){paper($('land'),w,h,d);paperSize=w+'-'+h}
   c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
   const narrow=w<h*1.15
   const opts={width:w,height:h,yaw,tilt,zoom:zoom*(narrow?.81:1),time:t,phase,still:isStill(),jump:clip.id==='jump'}
   if(reel&&isStill()){
     // Reframe sprawling floor poses to keep the scarf clear of the title.
     opts.width=w*.72;c.translate(w*.244,0)
   }else if(reel){
     // Match the ink renderer's default camera (0.39 h per metre,
     // looking at 0.81 m) to the same framing as the other two skins.
     opts.jump=false
     opts.zoom=zoom*.73/(.78*stage.lift)
     c.translate(0,h*((stage.lift-.81)*.39*opts.zoom-.04))
   }else if(narrow)c.translate(0,h*.052)
   for(const [i,[q]] of trails.entries()){c.globalAlpha=.17-i*.08;drawInkPose(c,q,opts)}
   c.globalAlpha=1;drawInkPose(c,p,opts)
 }else{
   stage.zoom=reel?zoom*.73*1.22/stage.lift:zoom*(w<h*1.1?1.34:1.08)*(clip.id==='P072'?1.27:1)
   stage.draw(p,trails,-1,(clip.speed||0)*t,phase*2*Math.PI,Math.abs(clip.speed||0))
 }
 $('angle').textContent=Math.round(yaw)+'° / '+Math.round(tilt)+'°'
 if(reel)return
 $('now').textContent=isStill()?'定姿':t.toFixed(2)
 $('end').textContent=isStill()?'单帧':clip.duration.toFixed(2)+' s'
 $('seek').value=phase*10000
 $('seek').parentElement.style.setProperty('--at',phase*100+'%')
}
function mark(){
 set($('star'),saved.has(clip.id))
 const strip=$('frames')
 for(const b of strip.children){
   const active=b.dataset.id===clip.id
   set(b,active)
   if(active)reel?.center(list.indexOf(clip))
 }
}
function select(c,autoplay=false){
 if(reel)autoplay=true
 clip=c;t=autoplay?0:c.duration*startPhase(c)
 if(reel)stage.lift=cameraLift(c)
 else stage.fit(c)
 reset();pause(autoplay)
 $('clip').textContent=c.name;$('clip').classList.toggle('long',c.name.length>3)
 $('family').textContent=labels[category(c)]
 $('key').textContent=key(c)
 const all=pack.clips.filter(q=>category(q)===category(c))
 $('order').textContent=String(all.indexOf(c)+1).padStart(2,'0')+' / '+String(all.length).padStart(2,'0')
 if(!reel)for(const id of ['play','prev','next','speed','seek','loop','ghost'])$(id).disabled=isStill()
 mark()
}
function thumbnail(c){
 const b=document.createElement('button'),canvas=document.createElement('canvas'),label=document.createElement('span')
 b.dataset.id=c.id;b.className='motion';b.title=key(c)
 canvas.width=280;canvas.height=162;label.textContent=c.name
 const time=reel&&c.id==='walk'?0:startPhase(c)*c.duration
 const pose=sample(c,time,pack.rig),yaw=reel&&c.id==='squat'?-48:defaultYaw(c)
 if(!reel)drawInkPose(canvas.getContext('2d'),pose,{small:true,yaw,time,phase:startPhase(c),still:true})
 b.append(canvas,label)
 if(saved.has(c.id)){const pin=document.createElement('span');pin.className='pin';pin.textContent='★';b.append(pin)}
 b.onclick=()=>select(c,playing)
 return reel?{button:b,canvas,label,pose,yaw}:b
}
function scrollState(){
 const f=$('frames');$('backward').disabled=f.scrollLeft<2
 $('forward').disabled=f.scrollLeft+f.clientWidth>=f.scrollWidth-2
}
function populate(){
 const q=$('query').value.trim().toLowerCase()
 list=pack.clips.filter(c=>q?(c.name+' '+key(c)).toLowerCase().includes(q):group==='saved'?saved.has(c.id):category(c)===group)
 for(const b of $('groups').children)set(b,!q&&b.dataset.tab===group)
 $('count').textContent=list.length+' 个动作'
 if(reel)reel.populate(list.map(thumbnail),list.indexOf(clip))
 else{$('frames').replaceChildren(...list.map(thumbnail));$('frames').scrollLeft=0}
 $('empty').hidden=!!list.length
 $('empty').firstElementChild.textContent=q?'没有匹配的动作':'点动作名旁的星标加入收藏'
 mark();scrollState()
}
function showGroup(next){
 group=next;$('query').value='';populate()
 if(list.length&&!list.includes(clip))select(list[0],playing)
}
function move(dir){
 if(!list.length)return
 const position=list.indexOf(clip)
 const i=position<0?0:(position+dir%list.length+list.length)%list.length
 select(list[i],playing)
 if(reel)return
 const f=$('frames'),b=f.children[i]
 f.scrollLeft+=b.getBoundingClientRect().left-f.getBoundingClientRect().left-f.clientWidth/2+b.clientWidth/2
}
function storeSaved(){
 try{(player?.storage??localStorage).setItem('motion.stars',JSON.stringify([...saved]))}catch{}
}
// Discard favorite IDs missing from the currently loaded catalog.
function restore(){
 try{for(const id of JSON.parse((player?.storage??localStorage).getItem('motion.stars')||'[]'))if(pack.clips.some(c=>c.id===id))saved.add(id)}catch{}
}
let focusSkin=0
function focusTile(index){
 focusSkin=(index+choices.length)%choices.length
 for(const [i,b] of Array.from($('looks').children).entries())b.classList.toggle('cursor',i===focusSkin)
}
function menu(show){
 $('looks').hidden=!show;$('look').setAttribute('aria-expanded',String(show))
 if(show&&reel)focusTile(choices.indexOf(skin))
}
const choices=packaged?['ink','bones','neon','chalk','robot','unitree','optimus','anatomy','anatomy-female']:skins.map(s=>s[0])
const hues=['','#292c32','#28cbff','#254c6a','#73bcad','#62778e','#a69da0','#dccdae','#e4acb9']
// Small line portraits in the picker keep all nine choices recognizable
// without constructing extra WebGL renderers for their previews.
const symbols={
 ink:'M2 16Q3 5 12 7T22 4M3 19Q9 13 14 14T22 10',
 bones:'M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 8v7l-5 6m5-6 5 6M3 8l9 4 9-4',
 neon:'M13 2 4 14h7l-1 8 10-13h-7z',
 chalk:'M2 6l5 4 5-7 5 7 5-4-3 11H5zM6 21h12',
 robot:'M3 3l9 8 9-8-2 12-7 6-7-6zM8 13l2 1m4 0 2-1',
 unitree:'M4 11Q4 3 12 3t8 8v4q0 6-8 6t-8-6zM8 10h8v3H8z',
 optimus:'M4 9Q4 3 12 3t8 6l-2 8-6 4-6-4zM6 8l12-2',
 anatomy:'M5 14Q1 2 12 2t7 12l-3 2v5H8v-5zM8 10h1m6 0h1M12 18v3',
 'anatomy-female':'M6 13Q2 3 12 3t6 10l-3 3v4H9v-4zM8 10h1m6 0h1M12 18v2'
}
for(const id of choices){
 const i=skins.findIndex(s=>s[0]===id),label=skins[i][1]
 const b=document.createElement('button')
 b.dataset.skin=id
 b.innerHTML='<i class="swatch"></i><span>'+label+'</span>'
 if(reel)b.firstElementChild.innerHTML='<svg viewBox="0 0 24 24"><path d="'+symbols[id]+'"/></svg>'
 else b.firstElementChild.style.background=hues[i]
 b.onclick=()=>applySkin(id)
 $('looks').append(b)
}
function applySkin(id){
 const i=skins.findIndex(s=>s[0]===id)
 if(i<0)return
 try{stage.setModel(id,defaultFinish)}catch{
   toast('此形象需要 WebGL 2，已切回水墨');return applySkin('ink')
 }
 skin=id;dirty=true;menu(false);$('skinName').textContent=skins[i][1]
 $('look').firstElementChild.style.background=hues[i]
 for(const b of $('looks').children)set(b,b.dataset.skin===skin)
}
click('look',()=>menu($('looks').hidden))
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#look,#looks'))menu(false)})
click('star',()=>{if(saved.has(clip.id))saved.delete(clip.id);else saved.add(clip.id);storeSaved();populate()})
function updateRate(value){
 speed=value
 $(reel?'rate':'speed').textContent=speed+'×'
}
function stepFrame(step){
 if(isStill())return
 pause();t=clamp(t+step/60,0,clip.duration);dirty=true
}
function cycleRate(){
 updateRate(({1:.5,.5:.25,.25:2,2:1})[speed]);dirty=true
}
if(!reel){
 click('play',transport)
 click('loop',()=>{repeat=!repeat;set($('loop'),repeat);dirty=true})
 click('speed',cycleRate)
 for(const [id,step] of [['prev',-1],['next',1]])click(id,()=>stepFrame(step))
 $('seek').oninput=()=>{pause();t=+$('seek').value*clip.duration/10000;dirty=true}
}
for(const b of $('groups').children)b.onclick=()=>showGroup(b.dataset.tab)
for(const [id,dir] of [['backward',-1],['forward',1]])click(id,()=>{const f=$('frames');f.scrollBy({left:dir*f.clientWidth*.86,behavior:'smooth'})})
$('frames').onscroll=scrollState
$('query').oninput=populate
$('empty').lastElementChild.onclick=()=>showGroup('base')
click('rotate',()=>{yaw=Math.abs(yaw)<5?-45:Math.abs(yaw+45)<5?-90:0;tilt=0;dirty=true})
click('reset',reset)
click('ghost',()=>{ghost=!ghost;set($('ghost'),ghost);dirty=true})
click('expand',()=>{set($('expand'),$('preview').classList.toggle('focus'));dirty=true})
click('help',()=>{pause();$('how').hidden=false})
click('closeHow',()=>$('how').hidden=true)
click('closeShot',()=>$('shot').hidden=true)
function save(data,name){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(data);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
click('export',()=>save(new Blob([JSON.stringify({...pack,clips:[clip]})],{type:'application/json'}),'motion-'+clip.id.replaceAll('/','-')+'.json'))
click('square',()=>{
 pause()
 const canvas=$('picture')
 if(skin==='ink')drawSquare(canvas,clipPose(),{time:t,phase:t/clip.duration,still:isStill(),yaw,tilt})
 else{
   // Reframe non-ink characters at the output aspect. Capture the freshly
   // rendered WebGL frame synchronously, then restore the interactive view.
   const surface=$('world'),ratio=stage.ratio,oldZoom=zoom
   const styles=surface.style.cssText
   try{
     surface.style.width='1080px';surface.style.height='1080px'
     stage.ratio=1;stage.renderer?.setPixelRatio(1);stage.w=0
     zoom=.76;render()
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='#182630';ctx.fillRect(0,0,1080,1080)
     for(const src of $('screen').querySelectorAll('canvas.shaded,#world')){
       if(!src.hidden)ctx.drawImage(src,0,0,1080,1080)
     }
   }finally{
     stage.ratio=ratio;stage.renderer?.setPixelRatio(ratio);stage.w=0;zoom=oldZoom
     surface.style.cssText=styles;render()
   }
 }
 $('shot').hidden=false
})
click('savePng',()=>$('picture').toBlob(file=>{if(file)save(file,'motion-'+clip.id.replaceAll('/','-')+'.png')}))
click('edit',()=>{
 const url=new URL(prototype?'https://gizlet.github.io/motion/studio.html':'./studio.html',location.href)
 url.search=new URLSearchParams({skin,pose:clip.id,at:String(t),yaw:String(yaw)})
 if(prototype)window.open(url.href,'_blank','noopener');else location.assign(url)
})
const pointers=new Map()
const view=$('world')
view.onpointerdown=e=>{
 view.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,[e.clientX,e.clientY])
 drag={x:e.clientX,y:e.clientY,yaw,tilt,zoom}
 if(pointers.size===2)drag.d=gap()
}
function gap(){const [a,b]=pointers.values();return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}
view.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 pointers.set(e.pointerId,[e.clientX,e.clientY])
 if(pointers.size===2)zoom=clamp(drag.zoom*gap()/drag.d,.5,2.7)
 else if(pointers.size===1){
   yaw=((drag.yaw+(drag.x-e.clientX)*.53)%360+540)%360-180
   tilt=clamp(drag.tilt+(e.clientY-drag.y)*.27,-60,75)
 }
 dirty=true
}
view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>{
 pointers.delete(e.pointerId)
 if(pointers.size===1){const [[x,y]]=pointers.values();drag={x,y,yaw,tilt,zoom}}
}
view.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0014),.5,2.7);dirty=true}
function pad(k){
 if(reel&&k==='select'){menu($('looks').hidden);return}
 if(reel&&!$('looks').hidden){
   const delta={up:-3,down:3,left:-1,right:1,x:1}[k]
   if(delta)focusTile(focusSkin+delta)
   if(k==='a')applySkin(choices[focusSkin])
   if(k==='b')menu(false)
   return
 }
 const cats=['base','fight','pose']
 if(k==='up'||k==='down')showGroup(cats[(cats.indexOf(group)+(k==='up'?2:1))%3])
 if(k==='left'||k==='right')move(k==='left'?-1:1)
 if(k==='a'){if(isStill())move(1);else transport()}
 if(k==='x')applySkin(choices[(choices.indexOf(skin)+1)%choices.length])
 if(k==='y')cycleRate()
 if(k==='l1'||k==='r1'){yaw=(yaw+(k==='l1'?-15:15)+540)%360-180;dirty=true}
 if(k==='l2'||k==='r2')stepFrame(k==='l2'?-1:1)
 if(k==='b'){
   if(!$('how').hidden||!$('shot').hidden||!$('looks').hidden){$('how').hidden=true;$('shot').hidden=true;menu(false)}
   else if($('preview').classList.contains('focus'))$('expand').click()
   else {showGroup('base');select(pack.clips.find(c=>c.id==='run'));applySkin('ink');updateRate(1);repeat=true;if(!reel)set($('loop'),true)}
 }
}
for(const b of document.querySelectorAll('[data-pad]')){
 const k={backward:'left',forward:'right',orbitL:'l1',rotate:'r1',look:'x',speed:'y',cancel:'b',play:'a'}[b.dataset.pad]||b.dataset.pad
 b.onclick=()=>pad(k)
}
function resize(){
 $('preview').style.setProperty('--padscale',String(Math.min(1,(innerWidth-32)/640)))
 dirty=true;scrollState()
}
for(const b of document.querySelectorAll('button[data-size]'))b.onclick=()=>{
 if(b.dataset.size==='square')return $('square').click()
 $('preview').dataset.size=b.dataset.size
 for(const q of document.querySelectorAll('button[data-size]'))set(q,q===b)
 resize()
}
new ResizeObserver(resize).observe($('screen'))
window.addEventListener('resize',resize)
function animate(now){
 const active=player?player.active():!document.hidden
 if(player){
   const {presses}=player.poll()
   if(active)for(const [i,k] of ['up','down','left','right','a','b','x','y','l1','r1','l2','r2','select'].entries())if(presses[i])pad(k)
 }
 if(playing&&active&&(!reel||$('looks').hidden)){
  t+=clamp((now-last)/1000,0,.09)*speed
  if(t>=clip.duration){if(repeat)t%=clip.duration;else{t=clip.duration;pause()}}
  dirty=true
 }
 if(dirty){
   render()
   if(!pointers.size)saveView()
 }
 if(active)reel?.update(Math.max(0,now-last)/1000)
 last=now;requestAnimationFrame(animate)
}
const prefsKey='motion.viewer.v1'
function readView(){
 try {
   const q=JSON.parse(player.storage.getItem(prefsKey))
   if(!q||!pack.clips.some(c=>c.id===q.id))return null
   return q
 }catch{return null}
}
function saveView(){
 if(!packaged||!player)return
 const value=JSON.stringify({id:clip.id,skin,speed,yaw,tilt,zoom})
 if(value===priorView)return
 priorView=value
 try{player.storage.setItem(prefsKey,value)}catch{}
}
let priorView=''
const lastView=packaged&&!params.has('pose')&&readView()
if(lastView){
 clip=pack.clips.find(c=>c.id===lastView.id)
 group=category(clip)
}
restore();populate();select(clip)
if(params.get('skin')==='anatomy'&&params.get('sex')==='female')applySkin('anatomy-female')
else applySkin(params.get('skin')||lastView?.skin||'ink')
if(lastView){
 if(Number.isFinite(lastView.yaw))yaw=lastView.yaw
 if(Number.isFinite(lastView.tilt))tilt=clamp(lastView.tilt,-60,75)
 if(Number.isFinite(lastView.zoom))zoom=clamp(lastView.zoom,.5,2.7)
 if([1,.5,.25,2].includes(lastView.speed))updateRate(lastView.speed)
 dirty=true
}
if(packaged)window.addEventListener('pagehide',saveView)
if(params.has('at'))t=clamp(+params.get('at')||0,0,clip.duration)
if(params.get('poses')==='1')showGroup('pose')
if(params.get('compare')==='1'&&!packaged&&!prototype)location.replace('./studio.html'+location.search)
resize();requestAnimationFrame(animate)
