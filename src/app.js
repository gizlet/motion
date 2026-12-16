import {filmstrip,bucket,heroTime} from './filmstrip.js'
import {Stage} from './stage-art.js'
import {rig,legs,clamp,unit,mul,add,sub,reach,validate,mirror,poseAt,sample,solve,fromPoints} from './motion.js'
import {poseBank} from './pose-bank.js'
import {initAtlas} from './atlas.js'
import {icons,icon} from './icons.js'
import {encodeGlb} from './glb.js'
import {finishes,defaultFinish} from './avatar.js'
import {skins} from './skins.js'
import {femaleModel,poseRig,retargetArms} from './proportions.js'
icons()

const $=id=>document.getElementById(id)
const {pack,items,manual,pairs,photos}=JSON.parse($('data').textContent)
const labels='骨盆 脊柱 胸部 颈部 头部 左肩 左肘 左腕 左手 右肩 右肘 右腕 右手 左髋 左膝 左踝 左脚尖 右髋 右膝 右踝 右脚尖'.split(' ')
const btn=(parent,title,call)=>{const b=document.createElement('button');b.textContent=title;b.onclick=call;parent.append(b);return b}
const on=(el,yes)=>el.setAttribute('aria-pressed',String(yes))
const hit=(id,fn)=>$(id).onclick=fn
const deep=structuredClone
const hint='空格 播放 / 暂停　 ·　← → 逐帧　 ·　滚轮 缩放　 ·　1–9 换肤'
$('message').textContent=hint
let msgId=0
function tip(s){
 $('message').textContent=s;$('message').className='active'
 clearTimeout(msgId)
 msgId=setTimeout(()=>{$('message').className='';$('message').textContent=hint},4500)
}
let clips=validate(deep(pack)).clips,sourceRig=pack.rig,rigData=sourceRig,clip=clips.find(c=>c.id==='run')??clips[0]
let time=heroTime(clip),playing=false,select=0,speed=1,ghost=false,lock=true,stage=null,drag=null,pose,edited=false
let picked=false,editing=false,overlay=false
let future=[]
const futures=new WeakMap()

let history=[],mode='work',motionId=0
const histories=new WeakMap()
const baseline=new WeakMap()
function indexClips(){
  for(const c of clips){histories.set(c,[]);baseline.set(c,deep(c))}
  history=histories.get(clip);future=futures.get(clip)??[];futures.set(clip,future)
}
indexClips()
// Add the library once, independently from the five camera projections in
// the atlas. Re-reading an atlas must not replace edits or duplicate actions.
function appendLocal(source,manual,pairs){
 if(!source||!Object.keys(source).length)return 0
 const ids=new Set(clips.map(c=>c.id))
 // The standalone 2D exporter marks corrected view IDs in an array. In a
 // bundled atlas, each ID points to a record with its own points and label.
 const edits=Array.isArray(manual)
   ?Object.fromEntries(manual.filter(k=>typeof k==='string'&&source[k]?.[0]).map(k=>[k,{points:source[k][0]}]))
   :manual
 const additions=poseBank(source,edits,pairs).filter(c=>!ids.has(c.id))
 if(!additions.length)return 0
 validate({version:1,rig:rigData,clips:additions})
 for(const c of additions){
   clips.push(c)
   histories.set(c,[])
   baseline.set(c,deep(c))
 }
 return additions.length
}
try{appendLocal(items,manual,pairs)}catch{tip('本地标注无法转换为定姿，仍可浏览原图谱。')}
try{stage=new Stage($('canvas'))}catch(err){console.warn(err);$('nogl').hidden=false}
const download=(name,data)=>{
 const model=data instanceof Uint8Array
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([model?data:JSON.stringify(data)],{type:model?'model/gltf-binary':'application/json'}))
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
const shelf=filmstrip({all:()=>clips,current:()=>clip,rig:()=>rigData,choose:openClip})
const list=focus=>shelf.refresh(focus)
const filter=k=>shelf.filter(k)
function reveal(){shelf.filter(bucket(clip),true)}
function indicators(){
 $('clipcode').textContent=clip.id+(clip.id.startsWith('atlas/')?' · 推算':'')
 shelf.highlight()
 $('clipcode').title=clip.id
 $('title').textContent=clip.name
 $('duration').value=clip.duration
 $('keys').textContent=clip.frames.length+' 个关键帧'
 $('ruler').replaceChildren()
 for(let i=0;i<=4;i++){
  const tick=document.createElement('small')
  tick.textContent=(clip.duration*i/4).toFixed(2)+'s'
  $('ruler').append(tick)
 }
 $('dots').replaceChildren()
 for(const f of clip.frames){
  const d=document.createElement('i');d.style.left=100*f.time/clip.duration+'%';$('dots').append(d)
 }
 $('play').disabled=clip.frames.length===1&&!edited
 $('ghost').disabled=clip.frames.length===1
 on($('loop'),clip.loop)
 $('undo').disabled=!history.length
 $('remove').disabled=clip.frames.length<2
}
function pause(v){
 $('play').setAttribute('aria-label',v?'播放':'暂停')
 playing=!v;$('play').innerHTML=icon(playing?'pause':'play')
}
function openClip(c){
 if(edited)record()
 const run=playing&&c.frames.length>1
 clip=c;history=histories.get(clip);future=futures.get(c)??[];futures.set(c,future)
 time=run?0:heroTime(c)
 edited=false;select=0
 $('joint').value='0';picked=editing
 stage?.fit(c,sourceRig)
 pause(!run)
 indicators();shelf.highlight(true);refresh()
}
function keyAt(t){
 let nearest=-1,best=.0005
 clip.frames.forEach((f,i)=>{const d=Math.abs(f.time-t);if(d<best){nearest=i;best=d}})
 return nearest
}
function snapshot(){
 future.length=0
 history.push({clip:deep(clip),time})
 if(history.length>24)history.shift()
 $('undo').disabled=false
}
function replace(c){
 const i=clips.indexOf(clip),oldGroup=bucket(clip)
 shelf.rename(clip.id,c.id);baseline.set(c,baseline.get(clip));histories.set(c,history);futures.set(c,future);clips[i]=c;clip=c
 time=Math.min(time,clip.duration);pause(true);edited=false
 if(oldGroup!==bucket(c)&&shelf.group===oldGroup)reveal();else list()
 indicators();refresh()
}
function seek(t){
 if(edited)record()
 pause(true);edited=false;time=clamp(t,0,clip.duration);refresh()
}
function updateCoordinates(){
 const q=pose[select]
 for(const [i,range] of Array.from($('coords').querySelectorAll('input')).entries()){
  range.disabled=!q
  range.value=q?q[i]:0
  range.style.setProperty('--fill',100*(+range.value - +range.min)/(range.max-range.min)+'%')
  range.nextSibling.textContent=q?q[i].toFixed(3):'—'
 }
}
function refresh(){
 if(!edited)pose=solve(poseAt(clip,time,false),rigData,lock)
 $('counter').innerHTML=time.toFixed(2)+' <span>/ '+clip.duration.toFixed(2)+' s</span>'
 $('dirty').hidden=!edited
 $('play').disabled=clip.frames.length===1&&(!edited||time<.0005)
 $('redo').disabled=edited||!future.length
 $('rail').style.setProperty('--at',(100*time/clip.duration)+'%')
 $('track').value=100000*time/clip.duration
 $('playhead').style.left=(100*time/clip.duration)+'%'
 const active=keyAt(time)
 if(!playing)Array.from($('dots').children).forEach((d,i)=>d.classList.toggle('on',i===active))
 $('remove').disabled=active<1||playing
 $('undo').disabled=!edited&&!history.length
 if(stage){
  $('campos').textContent=Math.round(stage.axis)+'°  /  '+Math.round(stage.tilt)+'°'
  const trails=ghost&&clip.frames.length>1?[.08,.16].map(d=>[sample(clip,time-d,rigData,lock),-d*(clip.speed||0)]):[]
  stage.draw(pose,trails,playing||!picked||!(editing||overlay)?-1:select,(clip.speed||0)*time,time/clip.duration*Math.PI*2,Math.min(3,Math.abs(clip.speed||0)))
  $('zoom').textContent=Math.round(stage.zoom*100)+'%'
  const a=Math.round(Math.abs(stage.axis)%360)
  Array.from($('camera').children).forEach((b,i)=>on(b,!![a===0||a===360,a===45||a===315,a===90||a===270][i]))
 }
 updateCoordinates()
}
function newClip(f,name='自定义动作'){
 if(edited)record()
 let id
 do{id='custom-'+String(++motionId).padStart(2,'0')}while(clips.some(c=>c.id===id))
 const c={id,name:name+' '+motionId,duration:2,loop:false,frames:[{...f,time:0}]}
 clips.push(c);baseline.set(c,deep(c));histories.set(c,[]);openClip(c);reveal();setEditing(true)
 tip('第一帧已保存。移动时间轴，摆好下一个姿势，再记录当前帧。')
}
function record(){
 const pins={}
 const source=poseAt(clip,time,false)
 for(const s of ['L','R']){
  const a=pose[legs[s]+2]
  if(lock&&(a[1]<.086||source.weights[s]>.999))pins[s]=a.slice()
 }
 snapshot()
 const k=fromPoints(pose,time,pins,rigData)
 k.time=Math.min(clip.duration,k.time)
 const i=keyAt(time)
 if(i>=0){k.time=clip.frames[i].time;clip.frames[i]=k}
 else clip.frames.push(k)
 shelf.invalidate(clip)
 clip.frames.sort((a,b)=>a.time-b.time)
 time=k.time;pause(true);edited=false
 if(shelf.group===3&&bucket(clip)!==3)reveal();else list()
 indicators();refresh()
 tip(i>=0?'已更新当前关键帧':'已加入关键帧')
}
function setJoint(i){
 pause(true);select=i;picked=true;$('joint').value=String(i);refresh()
}
function setPoint(p,i,target){
 pause(true)
 if(i===0){
  const delta=sub(target,p[0])
  p=p.map(q=>add(q,delta))
  if(lock)for(const j of [13,17])if(pose[j+2][1]<.086)reach(p,j,pose[j+2],rigData)
 }else if([7,11,15,19].includes(i)){
  reach(p,i-2,target,rigData)
 }else if([6,10,14,18].includes(i)){
  reach(p,i-1,p[i+1],rigData,sub(target,p[i-1]))
 }else{
  const parent=rigData.parents[i],old=p[i]
  p[i]=add(p[parent],mul(unit(sub(target,p[parent])),rigData.lengths[i]))
  const delta=sub(p[i],old),moved=new Set([i])
  for(let j=i+1;j<p.length;j++)if(moved.has(rigData.parents[j])){
    moved.add(j);p[j]=add(p[j],delta)
  }
 }
 pose=p;edited=true;refresh()
}

for(const [i,label] of labels.entries()){
 $('joint').add(new Option(label+'  ·  '+rig.names[i],String(i)))

}
$('joint').onchange=e=>setJoint(Number(e.target.value))
for(let i=0;i<3;i++){
 const row=document.createElement('label')
 row.innerHTML='XYZ'[i]+'<input type="range" min="-2.4" max="2.8" step=".005"><output>—</output>'
 row.querySelector('input').oninput=e=>{
  if(select<0)return
  picked=true
  const q=[...pose[select]];q[i]=+e.target.value
  setPoint(deep(pose),select,q)
 }
 $('coords').append(row)
}
$('region').onchange=()=>{
 if(!stage)return
 stage.region=$('region').value
 if(/^https?:$/.test(location.protocol)){
    const url=new URL(location.href)
    url.searchParams.set('skin',modelKey(styleKey,profile))
    url.searchParams.set('sex',profile)
    if(stage.region==='all')url.searchParams.delete('part')
    else url.searchParams.set('part',stage.region)
    window.history.replaceState(window.history.state,'',url)
 }
 picked=false;refresh()
}
// Editing is a tool overlay on the live pose. No clip reload, commit or
// camera reset takes place when the panel opens or closes.
function setEditing(open){
 editing=open
 $('inspector').hidden=!open
 document.body.classList.toggle('editing',open)
 $('edit').innerHTML=icon(open?'check':'joint')+'<span>'+(open?'收起编辑':'编辑姿势')+'</span>'
 $('edit').setAttribute('aria-label',open?'收起编辑':'编辑姿势')
 on($('edit'),open)
 if(stage)stage.showJoints=open||overlay
 on($('joints'),open||overlay)
 if(open){pause(true);picked=true}
 else $('canvas').classList.remove('canGrab')
 if(open&&document.body.classList.contains('focus'))focusStage()
 refresh()
}
hit('edit',()=>setEditing(!editing))
hit('dismiss',()=>setEditing(false))
hit('joints',()=>{
 if(!stage)return
 if(editing){overlay=false;setEditing(false);return}
 overlay=!overlay;stage.showJoints=overlay;on($('joints'),overlay);refresh()
})
const rotate=(x,y)=>{if(!stage)return;stage.axis=x;stage.tilt=y;refresh()}
Array.from($('camera').children).forEach((b,i)=>b.onclick=()=>{
 if(i===3){stage?.fit(clip,sourceRig);refresh()}else rotate([0,-45,-90][i],[0,12,0][i])
})
const touches=new Map()
let pinch=null
function separation(){
 const [a,b]=touches.values()
 return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
}
$('canvas').ondblclick=e=>{
 if(!stage||editing||playing)return
 if(stage.divided)chooseProfile(e.offsetX<stage.w/2?'male':'female')
 const index=stage.pick(pose,e.offsetX,e.offsetY)
 if(index<0)return
 setEditing(true);setJoint(index)
}
$('canvas').onpointerdown=e=>{
 if(!stage)return
 if(e.pointerType==='touch'){
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  $('canvas').setPointerCapture(e.pointerId)
  if(touches.size>=2){
    drag=null;pinch={initial:separation(),zoom:stage.zoom};return
  }
 }
 const {offsetX:x,offsetY:y}=e
 if(e.button!==0||drag)return
 if(stage.divided)chooseProfile(x<stage.w/2?'male':'female')
 const i=editing||overlay?stage.pick(pose,x,y):-1
 if(i>=0&&!editing)setEditing(true)
 const [u,w]=i>=0?stage.screen(pose[i]):[x,y]
 drag={x,y,axis:stage.axis,angle:stage.tilt,i,start:deep(pose),pointer:e.pointerId,dx:u-x,dy:w-y}
 if(i>=0)setJoint(i)
 $('canvas').setPointerCapture(e.pointerId)
}
$('canvas').onpointermove=e=>{
 if(!stage)return
 if(touches.has(e.pointerId)){
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(pinch&&touches.size===2){
      stage.zoom=clamp(pinch.zoom*separation()/pinch.initial,.45,2.75)
      refresh();return
   }
 }
 if(!drag){
   $('canvas').classList.toggle('canGrab',(editing||overlay)&&stage.pick(pose,e.offsetX,e.offsetY)>=0)
   return
 }
 if(drag.pointer!==e.pointerId)return
 const {x,y,axis,angle,i,start}=drag
 if(i>=0)setPoint(deep(start),i,stage.unproject(start[i],e.offsetX+drag.dx,e.offsetY+drag.dy))
 else rotate(((axis+(x-e.offsetX)*.48+540)%360)-180,clamp(angle+(e.offsetY-y)*.27,-45,78))
}
$('canvas').onlostpointercapture=$('canvas').onpointerup=$('canvas').onpointercancel=e=>{
 touches.delete(e.pointerId)
 if(touches.size<2)pinch=null
 if(drag?.pointer!==e.pointerId)return
 if(drag?.i>=0&&edited)tip('摆姿已变化。点「记录当前帧」写入动作。')
 drag=null
}
$('canvas').addEventListener('wheel',e=>{
 e.preventDefault();if(stage)stage.zoom=clamp(stage.zoom*Math.exp(-e.deltaY*.0018),.45,2.75);refresh()
},{passive:false})
hit('play',()=>{
 if(edited)record()
 if(clip.frames.length===1)return
 if(!playing&&time>=clip.duration)time=0
 pause(playing)
})
hit('first',()=>seek(0))
hit('step',()=>seek(time+1/60))
hit('prev',()=>seek(time-1/60))
hit('loop',()=>{if(edited)record();snapshot();clip.loop=!clip.loop;on($('loop'),clip.loop)})
hit('grid',()=>{if(stage){stage.grid.visible=!stage.grid.visible;on($('grid'),stage.grid.visible);refresh()}})
hit('ghost',()=>{ghost=!ghost;on($('ghost'),ghost);refresh()})
hit('lock',()=>{lock=!lock;on($('lock'),lock);refresh()})
hit('flip',()=>{pause(true);pose=solve(mirror(fromPoints(pose,0,{},rigData)),rigData);edited=true;refresh();tip('已镜像当前姿势，记录后生效。')})
hit('record',record)
hit('remove',()=>{
 if(edited)record()
 const i=keyAt(time)
 if(i<1)return tip('请先定位到要删除的关键帧。起始帧必须保留。')
 snapshot();clip.frames.splice(i,1);shelf.invalidate(clip);seek(time);indicators();list()
})
function travel(redo){
 if(edited){if(!redo)seekWithoutEdit();return}
 const from=redo?future:history,to=redo?history:future
 if(!from.length)return
 const h=from.at(-1)
 if(clips.some(c=>c!==clip&&c.id===h.clip.id))return tip('此 ID 已被占用，请先重命名冲突的动作。')
 from.pop();to.push({clip:deep(clip),time})
 time=h.time;replace(h.clip)
}
hit('undo',()=>travel(false))
hit('redo',()=>travel(true))
function seekWithoutEdit(){edited=false;seek(time)}
hit('reset',()=>{if(clips.some(c=>c!==clip&&c.id===baseline.get(clip).id))return tip('初始 ID 已被占用，请先重命名冲突的动作。');if(edited)record();snapshot();replace(deep(baseline.get(clip)))})
hit('create',()=>newClip(fromPoints(pose,0,{},rigData)))
hit('backKey',()=>seek([...clip.frames].reverse().find(f=>f.time<time-.0001)?.time??0))
hit('nextKey',()=>seek(clip.frames.find(f=>f.time>time+.0001)?.time??clip.duration))
$('track').oninput=e=>seek(clip.duration*(+e.target.value)/100000)
function onRail(e){
 const box=$('dots').getBoundingClientRect()
 const t=clamp((e.clientX-box.left)/box.width,0,1)*clip.duration
 const nearest=clip.frames.reduce((a,b)=>Math.abs(a.time-t)<=Math.abs(b.time-t)?a:b)
 seek(Math.abs(nearest.time-t)*box.width/clip.duration<=7?nearest.time:t)
}
$('dots').onpointerdown=e=>{$('dots').setPointerCapture(e.pointerId);onRail(e)}
$('dots').onpointermove=e=>{if($('dots').hasPointerCapture(e.pointerId))onRail(e)}
$('rate').onchange=e=>speed=+e.target.value
$('duration').onchange=e=>{
 const d=+e.target.value
 if(!Number.isFinite(d)||d<.1||d>600){indicators();return}
 if(edited)record()
 snapshot()
 const old=clip.duration;clip.frames.forEach(k=>k.time=k.time===old?d:d*k.time/old)
 clip.duration=d;time=time*d/old;indicators();list();refresh()
}
function setExport(show){
 $('exports').hidden=!show;$('export').setAttribute('aria-expanded',String(show))
}
hit('export',()=>setExport($('exports').hidden))
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.exporter'))setExport(false)})
$('exports').addEventListener('click',()=>setExport(false))
hit('saveCurrent',()=>{
 if(edited)record()
 download('motion-'+clip.id.replaceAll('/','-')+'.json',validate({version:1,rig:sourceRig,clips:[clip]}))
})
function frameShot(){
 if(!stage)return
 pause(true)
 try{
   stage.drawSquare($('picture'),pose,time/clip.duration*Math.PI*2,Math.min(3,Math.abs(clip.speed||0)))
   $('squareSheet').showModal()
 }catch(error){console.error(error);tip('无法生成方图，请重试。')}
 finally{refresh()}
}
hit('print',frameShot);hit('square',frameShot)
hit('closeShot',()=>$('squareSheet').close())
hit('savePng',()=>$('picture').toBlob(file=>{
 if(!file)return tip('无法生成 PNG。')
 const url=URL.createObjectURL(file),a=document.createElement('a')
 a.href=url;a.download='motion-'+clip.id.replaceAll('/','-')+'.png';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}))
hit('save',()=>{
 if(edited)record()
 download('motions.json',validate({version:1,rig:sourceRig,clips}))
 tip('已导出 '+clips.length+' 段动作，raylib 示例可以直接加载。')
})
hit('mesh',()=>{
 if(edited)record()
 const face=styleKey==='robot'?(finishIndex===defaultFinish?'falcon':finishIndex):styleKey==='bones'?3:modelKey(styleKey,profile)
 if(clips.reduce((n,c)=>n+c.duration*60+c.frames.length,0)>48000)return tip('动画时长过长，请先导出 JSON 并使用仓库中的 GLB 导出工具。')
 try{
  const bytes=encodeGlb({version:1,rig:sourceRig,clips},face)
  const file=styleKey==='anatomy'?'motion-'+profile+'.glb':'motion.glb'
  download(file,bytes)
  tip('已导出带骨骼的 GLB，包含 '+clips.length+' 个动作。')
 }catch{tip('导出失败，请检查关键帧间距或先导出 JSON。')}
})
hit('import',()=>$('file').click())
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  if(file.size>32*1024*1024)throw Error()
  const next=validate(JSON.parse(await file.text()))
  if(!confirm('载入文件会替换当前工作区的动作。已保存的磁盘文件不会改变。继续载入？'))return
  edited=false;sourceRig=next.rig;rigData=poseRig(sourceRig,modelKey(styleKey,profile));clips=next.clips;pose=null;indexClips();$('search').value='';filter(0)
  openClip(clips[0]);tab('work');tip('已载入 '+clips.length+' 段动作。')
 }catch{tip('加载失败。请选择有效的 Figure Motion 1 JSON 动作包。')}
}
hit('guide',()=>{$('help').showModal()});hit('close',()=>$('help').close())
hit('duplicate',()=>{
 if(edited)record()
 const c=deep(clip)
 do{c.id='custom-'+String(++motionId).padStart(2,'0')}while(clips.some(l=>l.id===c.id))
 c.name=clip.name+' 副本'
 clips.push(c);baseline.set(c,deep(c));histories.set(c,[])
 openClip(c);reveal();pause(true);refresh()
})
hit('rename',()=>{
 pause(true);$('displayName').value=clip.name;$('clipId').value=clip.id
 $('nameError').textContent='ID 区分大小写，可用英文、数字、斜线、点、横线和下划线。'
 $('naming').showModal()
})
hit('cancelName',()=>$('naming').close())
$('nameForm').onsubmit=e=>{
 e.preventDefault()
 const id=$('clipId').value.trim(),name=$('displayName').value.trim()
 if(!/^[A-Za-z0-9_./-]+$/.test(id)||!name||clips.some(c=>c!==clip&&c.id===id)){ $('nameError').textContent='名称不能为空，动作 ID 不能与其他动作重复。';return }
 if(edited)record()
 snapshot();shelf.rename(clip.id,id);clip.id=id;clip.name=name;reveal();indicators();$('naming').close()
}
const portraits={
 ink:'<path d="M34 50Q32 36 40 29" stroke="#17191c" stroke-width="7"/><circle cx="36" cy="20" r="13.5" fill="#17191c"/><path d="M49 16Q33 20 23 18L9 12 1 16Q6 10 11 10L24 15 48 13Z" fill="#d83722"/><path d="M25 17Q13 24 2 19Q12 26 26 20Z" fill="#ba2d22"/><path d="M39 22l8-3-2 3Z" fill="white"/>',
 chalk:'<path d="M30 47V31" stroke="#fffefa" stroke-width="6"/><circle cx="30" cy="26" r="12" fill="#fffefa"/><path d="M31 24v3m6-3v3" stroke="#172238" stroke-width="2.8"/><path d="m20 14-5-7 6 1 1-6 5 5 4-5v9Z" fill="#ffcb54"/>',
 neon:'<g fill="none" stroke="#41ebff"><path d="M29 46l4-13" stroke-width="5"/><circle cx="34" cy="19" r="13" opacity=".3" stroke-width="7"/><circle cx="34" cy="19" r="13" stroke-width="2.6"/></g><path d="M35 18v4m7-4v4" stroke="#9efaff" stroke-width="2.4"/><path d="M5 30 22 24M11 34l15-7" stroke="#ab76ff" stroke-width="1.7"/>',
 robot:'<path d="M15 23 8 4 23 16 30 9 37 16 52 4 45 23 43 33 30 42 17 33Z" fill="#849bc8"/><path d="M30 10 43 16 37 31 30 39 17 23Z" fill="#475d82"/><path d="m12 13 12 6 6 5 6-5 12-6-7 15-11 4-11-4Z" fill="#081423"/><path d="m16 20 14 5 14-5-4 5-10 4-10-4Z" fill="#37faff"/><path d="m25 31 5 2 5-2-5 8Z" fill="#c5d9eb"/><path d="M27 15h6l-3 6Z" fill="#ff9c40"/>',
 bones:'<g fill="none" stroke-width="3"><path d="M30 39V19" stroke="#ceebfa"/><path d="M30 23l13 6 10-9" stroke="#42edcb"/><path d="M30 23l-13-2-10 9" stroke="#ff8153"/></g><g fill="#ddf3ff"><circle cx="30" cy="11" r="7"/><circle cx="30" cy="23" r="3"/></g><circle cx="43" cy="29" r="3.6" fill="#42edcb"/><circle cx="17" cy="21" r="3.5" fill="#ff8153"/>',
 unitree:`<path fill="#273348" d="M25 29h10l2 6 9 4 4 6H9l6-7 8-3Z"/>
   <path fill="#cfdaec" d="M9 44q2-7 13-9 6 6 17 0 11 3 12 9"/>
   <path fill="#8293aa" d="M12 44q4-6 10-9l-3 9m19-9 5 9h8q-3-6-13-9"/>
   <path fill="#14223a" d="M13 18C13-2 44-4 47 15Q39 15 39 23C38 35 22 36 17 21Z"/>
   <path fill="#647896" d="M14 14C17 2 31 0 39 5Q26 3 20 13Z"/>
   <path fill="#06162b" d="M20 15q8-6 21-2 3 1 1 8-3 11-11 11-9 0-11-17Z" stroke="#4bc4ff" stroke-width="1.8"/>
   <path d="M23 18h16" stroke="#67d4ff" stroke-width="1.6"/><circle cx="34" cy="18" r="1.4" fill="#0b3b74"/>`,
 optimus:`<path fill="#121723" d="M24 22h13v14H24Z"/>
   <path fill="#f0f2f8" d="M8 45q2-8 12-10l6-3q4 4 10 0l6 3q10 3 11 10Z"/>
   <path fill="#858d9d" d="M11 45q1-6 9-10l-4 10m23-10 6 10h7q-3-7-13-10"/>
   <path fill="#cfd6e0" d="M14 16C14-2 43-4 45 15L39 29Q28 39 18 27Z"/>
   <path fill="#080d17" d="M22 8Q33 2 42 8C50 16 42 31 36 32 24 33 18 20 22 8Z"/>
   <path fill="#354357" d="M23 10q4-6 15-3-11 2-13 12Z"/><path d="m26 10 5-2" stroke="#94a5bd" stroke-width="1"/>
   <path d="M16 13q1 9 5 11" fill="none" stroke="#fff" stroke-width="2.2"/>`,
 anatomy:`<path fill="#f3ebde" d="M19 8Q23 2 31 2T43 10Q46 18 42 22L41 26 36 28 35 32H25L24 28 19 26 19 22Q15 16 19 8Z"/>
   <path fill="#314255" d="M21 16Q23 14 28 17Q30 19 28 22Q23 24 21 21ZM32 17Q39 13 40 18L39 22Q33 24 32 21ZM30 21 33 26H28Z"/>
   <path fill="none" d="M21 27 24 35H36L40 27M30 36V44M26 39 8 41M34 39 52 41" stroke="#d8d4cd" stroke-width="3"/>
   <path stroke="#90897e" stroke-width="1" d="M25 29H35M28 28V31M31 28V31M33 28V31"/>`,
 'anatomy-female':`<path fill="#ffefdf" d="M30 3C20 3 15 10 18 20L21 25 25 27 26 31H34L35 27 39 25 42 20C45 10 40 3 30 3Z"/>
   <g fill="#4b344b"><ellipse cx="24.7" cy="18" rx="3.8" ry="4.1"/><ellipse cx="35.3" cy="18" rx="3.8" ry="4.1"/><path d="M30 21 32.4 25H27.6Z"/></g>
   <path d="M21 25Q30 44 39 25M30 35V44M13 43Q18 39 26 39M47 43Q42 39 34 39" stroke="#edd5cd" stroke-width="2.6" fill="none"/>
   <path d="M26 28H34M28 27V30M30 27V30M32 27V30" stroke="#b08c88" stroke-width="1"/>`
}
let styleKey='ink',finishIndex=defaultFinish,profile='male',compare=false
const modelKey=(key,sex)=>key==='anatomy'&&sex==='female'?femaleModel:key
const prefKey='motion.appearance.v1'
let warningTimer
function warnSkin(label){
 const notice=$('skinWarning')
 notice.textContent=label+' 需要 WebGL 2。可切换到水墨、极简、霓虹或骨架。'
 notice.hidden=false
 clearTimeout(warningTimer)
 warningTimer=setTimeout(()=>{notice.hidden=true},5200)
}
// Direct cards exit comparison. Within comparison, selecting a side keeps both visible.
function selectCard(key){
 chooseSkin(key,finishIndex,true,key===femaleModel?'female':'male',false)
}
function chooseSkin(key,finish=finishIndex,remember=true,sex=profile,dual=compare){
 if(key===femaleModel){key='anatomy';sex='female'}
 const nextModel=modelKey(key,sex)
 const info=skins.find(([k])=>k===nextModel)
 if(!info)return
 dual=dual&&key==='anatomy'
 try{stage?.setModel(nextModel,finish,dual)}catch{
   warnSkin(info[1])
   return
 }
 $('skinWarning').hidden=true
 if(edited&&pose)pose=retargetArms(pose,modelKey(styleKey,profile),nextModel)
 rigData=poseRig(sourceRig,nextModel)
 styleKey=key;finishIndex=finish;profile=sex;compare=dual
 const skeleton=key==='anatomy'
 const sexLabel=sex==='female'?'女性':'男性'
 $('scene').classList.toggle('duo',skeleton&&dual)
 $('scene').dataset.profile=profile
 $('modelLabels').hidden=!skeleton||!dual
 for(const b of document.querySelectorAll('[data-sex]'))on(b,b.dataset.sex===profile)
 on($('compare'),dual)
 $('mesh').title=skeleton?'导出'+sexLabel+'骨骼及全部动作':'导出当前角色与全部动作'
 $('suitName').textContent=skeleton?sexLabel+'骨骼':key==='robot'?finishes[finish].name:info[2]
 $('skinLabel').textContent=key==='robot'?finishes[finish].name:info[1]
 $('avatar').innerHTML='<svg viewBox="0 0 60 44" aria-hidden="true">'+portraits[nextModel]+'</svg>'
 $('avatar').dataset.skin=nextModel
 for(const group of [$('skins')]){
   for(const b of group.children)on(b,b.dataset.skin===nextModel)
 }
 $('finishes').hidden=key!=='robot'
 $('anatomyTools').hidden=key!=='anatomy'
 Array.from($('finishes').querySelectorAll('button')).forEach((b,i)=>on(b,i===finish))
 if(remember){
   try{localStorage.setItem(prefKey,JSON.stringify({key:nextModel,finish,sex:profile}))}catch{}
   const url=new URL(location.href)
   if((skeleton||url.searchParams.has('skin'))&&/^https?:$/.test(url.protocol)){
     url.searchParams.set('skin',nextModel)
     if(key==='robot')url.searchParams.set('finish',finishes[finish].id)
     else url.searchParams.delete('finish')
     if(skeleton){
       url.searchParams.set('sex',profile)
       if(dual)url.searchParams.set('compare','1')
       else url.searchParams.delete('compare')
       if(stage.region!=='all')url.searchParams.set('part',stage.region)
     }else{
       for(const k of ['part','sex','compare'])url.searchParams.delete(k)
     }
     window.history.replaceState(window.history.state,'',url)
   }
 }
 if(pose)refresh()
}
function chooseProfile(sex){
 if(sex!==profile)chooseSkin('anatomy',finishIndex,true,sex)
}
for(const b of document.querySelectorAll('[data-sex]'))b.onclick=()=>chooseProfile(b.dataset.sex)
hit('compare',()=>chooseSkin('anatomy',finishIndex,true,profile,!compare))
function toggleSkins(open){
 $('quickSkins').hidden=!open
 $('skinToggle').setAttribute('aria-expanded',String(open))
}
hit('skinToggle',()=>toggleSkins($('quickSkins').hidden))
function dismissSkins(e){
 if(!$('quickSkins').hidden&&!e.target.closest('#skinToggle,#quickSkins'))toggleSkins(false)
}
document.addEventListener('pointerdown',dismissSkins)
document.addEventListener('focusin',dismissSkins)
for(const [i,[key,label,title]] of skins.entries()){
 const b=btn($('skins'),'',()=>{selectCard(key);if(key!=='robot')toggleSkins(false)})
 b.dataset.skin=key;b.setAttribute('aria-label',label);b.setAttribute('aria-keyshortcuts',String(i+1));b.title=title+' · '+(i+1)
 b.innerHTML='<svg aria-hidden="true" viewBox="0 0 60 44" stroke="none">'+portraits[key]+'</svg><span>'+label+'</span>'
}
for(const [i,finish] of finishes.entries()){
 const b=btn($('finishes'),'',()=>chooseSkin('robot',i))
 b.setAttribute('aria-label',finish.name);b.title=finish.name
 b.style.setProperty('--energy','#'+finish.accent.toString(16).padStart(6,'0'))
 b.style.setProperty('--paint','#'+finish.shell.toString(16).padStart(6,'0'))
}
let preference
try{
 const saved=JSON.parse(localStorage.getItem(prefKey)??localStorage.getItem('raymotion.appearance.v1'))
 if(skins.some(([id])=>id===saved?.key))preference=saved
 else if(saved)localStorage.removeItem(prefKey)
}catch{}
const query=new URLSearchParams(location.search)
const queryStyle=query.get('skin')
const requestedFinish=finishes.findIndex(f=>f.id===query.get('finish'))
chooseSkin('ink',defaultFinish,false)
const knownSkin=key=>skins.some(([id])=>id===key)
const preset=knownSkin(queryStyle)?queryStyle:knownSkin(preference?.key)?preference.key:'ink'
const savedFinish=Number.isInteger(preference?.finish)&&finishes[preference.finish]?preference.finish:defaultFinish
const startFinish=queryStyle==='robot'?(requestedFinish<0?defaultFinish:requestedFinish):savedFinish
const initialSex=preset===femaleModel||(query.get('sex')||(knownSkin(queryStyle)?'male':preference?.sex))==='female'?'female':'male'
chooseSkin(preset,startFinish,false,initialSex,(preset==='anatomy'||preset===femaleModel)&&query.get('compare')==='1')
const zoom=fn=>{if(stage){stage.zoom=clamp(fn(stage.zoom),.45,2.75);refresh()}}
hit('zin',()=>zoom(x=>x*1.13));hit('zout',()=>zoom(x=>x/1.13));hit('zoom',()=>zoom(()=>1))
function focusStage(){
 const on=document.body.classList.toggle('focus')
 $('expand').innerHTML=icon(on?'collapse':'expand')
 $('expand').title=on?'退出专注 Esc':'专注模式 F'
 requestAnimationFrame(refresh)
}
hit('expand',focusStage)
const atlas=initAtlas({items,manual,pairs,photos,pack,tip,addPoses(data){
 const count=appendLocal(data.poses??data.items,data.manual,data.pairs)
 if(count){$('search').value='';$('poseGroup').value='';filter(3)}
 return count
},apply(f,fresh,name){
 tab('work')
 if(fresh)newClip(f,name)
 else{
  if(edited)record()
  pause(true);pose=solve(f,rigData);edited=true;setEditing(true)
  tip('已应用姿势。点「记录当前帧」保存。')
 }
}})
function tab(to){
 mode=to
 document.body.classList.toggle('inAtlas',to!=='work')
 $('work').hidden=to==='work'
 $('studio').hidden=mode!=='work';$('atlas').hidden=mode==='work'
 on($('work'),mode==='work');on($('bank'),mode!=='work')
 if(mode==='work')refresh()
 else{pause(true);atlas.show()}
}
hit('work',()=>tab('work'));hit('bank',()=>tab('bank'))
window.onkeydown=e=>{
 if($('help').open||$('naming').open||$('squareSheet').open)return
 if(e.key==='Escape'&&mode==='atlas'){tab('work');return}
 if(e.key==='Escape'&&editing&&e.target.matches('#inspector input,#inspector select')){setEditing(false);return}
 if(e.target.matches('input:not([type=range]),select')||mode!=='work')return
 if(e.key==='Escape'&&!$('exports').hidden){setExport(false);return}
 if(e.key==='Escape'&&!$('quickSkins').hidden){
   toggleSkins(false);$('skinToggle').focus({preventScroll:true});return
 }
 if(e.key==='Escape'&&!document.body.classList.contains('focus')&&editing){setEditing(false);return}
 if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&/^[1-9]$/.test(e.key)&&Number(e.key)<=skins.length){
   selectCard(skins[Number(e.key)-1][0]);toggleSkins(false);return
 }
 if(e.target.matches('input[type=range]')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
 if(e.key==='f'||e.key==='F'||(e.key==='Escape'&&document.body.classList.contains('focus')))focusStage()
 if(e.key==='/'){e.preventDefault();$('search').focus();return}
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(shelf.group===3&&shelf.visible.length&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
   e.preventDefault()
   const n=shelf.visible.length,i=shelf.visible.indexOf(clip)
   const next=i<0?0:(i+n+(e.key==='ArrowDown'?1:-1))%n
   shelf.visit(next)
 }
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(time+(e.key==='ArrowLeft'?-1:1)/60)}
 if(e.key.toLowerCase()==='k'&&!e.ctrlKey&&!e.metaKey)record()
 if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
}
new ResizeObserver(()=>{if(mode==='work')refresh()}).observe($('scene'))
// A shared character link owns only the initial pose. Changing skins or
// restoring a saved appearance leaves the active pose and camera untouched.
const landing=(queryStyle===styleKey||queryStyle===femaleModel&&styleKey==='anatomy') && stage && ({
  unitree:['idle',-27,6,1.1,.90],
  optimus:['idle',-27,6,1.1,.90],
  anatomy:['idle',-19,5,1.22,.861]
})[styleKey]
const linkedPose=clips.find(c=>c.id===query.get('pose')||'base/'+c.id===query.get('pose'))
const opening=linkedPose??(landing?clips.find(c=>c.id===landing[0]):null)
if(opening){
 clip=opening;history=histories.get(clip);future=futures.get(clip)??[];futures.set(clip,future);time=heroTime(clip)
 stage?.fit(clip,sourceRig)
 pause(true)
 if(linkedPose){
   if(query.has('at')){
     time=clamp(Number(query.get('at'))||0,0,clip.duration)
     pause(true)
   }
   if(stage&&query.has('yaw')&&Number.isFinite(+query.get('yaw')))stage.axis=+query.get('yaw')
 }
 else{
   const [,axis,tilt,zoom,lift]=landing
   Object.assign(stage,{axis,tilt,zoom,lift})
 }
}else stage?.fit(clip,sourceRig)
if(styleKey==='anatomy'&&stage&&query.get('part')){
 const choice=query.get('part')
 if([...$('region').options].some(option=>option.value===choice)){
   $('region').value=choice
   stage.region=choice
 }
}
if(stage?.divided&&!linkedPose&&opening){
 stage.axis=0;stage.tilt=3
}
shelf.filter(query.get('poses')==='1'?3:bucket(clip),true)
pause(true);indicators();refresh()
if(query.get('edit')==='1'||(query.get('edit')!=='0'&&/\/studio\.html$/.test(location.pathname)))setEditing(true)
let tick=performance.now()
function update(now){
 const dt=clamp((now-tick)/1000,0,.12)
 tick=now
 if(mode==='work'&&playing){
   time+=dt*speed
   if(time>=clip.duration){
     if(clip.loop)time%=clip.duration
     else{time=clip.duration;pause(true)}
   }
   refresh()
 }
 requestAnimationFrame(update)
}
requestAnimationFrame(update)
