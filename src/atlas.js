// The atlas owns its drawings and corrections. A frame leaves this module only on Apply.
import {rig, solve, fromPoints, reach, add, sub, mul, dot, clamp} from './motion.js'
import {cameras, keypoints, lift} from './catalog.js'

const W = 900, H = 1200
const views = ['正面', '斜侧', '侧面', '俯视', '仰视']
const joints = '骨盆 脊柱 胸部 颈部 头部 左肩 左肘 左腕 左手 右肩 右肘 右腕 右手 左髋 左膝 左踝 左脚尖 右髋 右膝 右踝 右脚尖'.split(' ')
const $ = id => document.getElementById(id)
const pressed = (b, state) => b.setAttribute('aria-pressed', String(state))
const color = i => i < 5 ? '#30465e' : i < 9 || (i >= 13 && i < 17) ? '#008f97' : '#e46731'
const validName = name => typeof name === 'string' && /^[a-z0-9_-][a-z0-9._-]{0,127}$/i.test(name)
const check = condition => { if (!condition) throw Error('Invalid local atlas') }
const plain = v => v && typeof v === 'object' && !Array.isArray(v)
const at = (o, key) => plain(o) && Object.hasOwn(o, key) ? o[key] : undefined
const format = n => Math.round(n * 10) / 10
function lines(points, draw) {
  let count = 0
  for (let i = 1; i < rig.parents.length; ++i) {
    const a = points[rig.parents[i]], b = points[i]
    if (a && b && Math.hypot(a[0]-b[0], a[1]-b[1]) > .5) {
      draw?.(a,b,i)
      ++count
    }
  }
  return count
}
function bounds(points) {
  if(!points.length)return {x:W/2,y:H/2,w:W,h:H}
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const x = Math.min(...xs), y = Math.min(...ys)
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y
  return {x:x+w/2, y:y+h/2, w, h}
}
function thumbnail(points) {
  const make = (type, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', type)
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
    return el
  }
  const {x,y,w,h} = bounds(points.filter(Boolean))
  const size = Math.max(40,w,h)*1.25
  const svg = make('svg', {'aria-hidden':true, viewBox:[x-size/2,y-size/2,size,size].join(' '),
    'stroke-width':size*.039,'stroke-linecap':'round'})
  lines(points,(a,b,i)=>svg.append(make('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:i<5?'currentColor':color(i)})))
  if (points[4]) svg.append(make('circle',{cx:points[4][0],cy:points[4][1],r:size*.064,fill:'currentColor'}))
  return svg
}
function shot(id, people, label) {
  return {id, people, original:structuredClone(people), changed:new Set(), label}
}
function project(world, id, index) {
  const [yaw, tilt] = [[0,0],[-45,9],[-90,0],[-16,45],[12,-36]][index].map(a=>a*Math.PI/180)
  const s=Math.sin(yaw), c=Math.cos(yaw), t=Math.sin(tilt)
  const right = [c,0,-s], up = [-s*t, Math.cos(tilt),-c*t]
  const screen = world.map(p=>[dot(p,right),dot(p,up)])
  const {x,y,w,h} = bounds(screen)
  const scale = Math.min(736/w,1024/h,805)
  const points = screen.map(p=>[format(W/2+(p[0]-x)*scale), format(H/2-(p[1]-y)*scale)])
  return {...shot(id+'_'+cameras[index],[points],'三维投影'), right, up, scale}
}
function builtins(pack) {
  const series=['基础动作','格斗动作','定姿'].map(label=>({label, groups:[]}))
  for (const clip of pack.clips) {
    const fight = clip.id.startsWith('fight/'), key = clip.id.split('/').at(-1)
    const category = fight ? 1 : clip.frames.length===1 ? 2 : 0
    const phase = ({jump:.5,ko:.92,victory:.7,burst:.46,guard:.76,squat:.5,run:.18,walk:.18})[key] ?? .43
    const delta = f=>Math.abs(f.time - phase*clip.duration)
    const frame = structuredClone(clip.frames.reduce((a,b)=>delta(a)<delta(b)?a:b))
    const world = solve(frame,pack.rig)
    const id = clip.id.replace(/[^a-z0-9_-]/ig,'_')
    series[category].groups.push({id, name:clip.name, frame, world,
      shots:cameras.map((_,i)=>project(world,id,i))})
  }
  return series.filter(s=>s.groups.length)
}
// Fit only edited points. Constraints from different cameras share the same
// world-space displacement, while untouched poses keep their exact source key.
function backProject(group, model) {
  const p=structuredClone(group.world), edited=new Set()
  for(let j=0;j<p.length;j++){
    const observations=[]
    for(const view of group.shots){
      const a=view.original[0][j], b=view.people[0][j]
      if(a[0]===b[0] && a[1]===b[1])continue
      observations.push([view.right,(b[0]-a[0])/view.scale],[view.up,(a[1]-b[1])/view.scale])
    }
    if(!observations.length)continue
    let d=[0,0,0]
    for(let n=0;n<24;n++){
      const correction=observations.reduce((v,[axis,target])=>add(v,mul(axis,target-dot(d,axis))),[0,0,0])
      d=add(d,mul(correction,2/observations.length))
    }
    p[j]=add(p[j],d)
    edited.add(j)
  }
  if(!edited.size)return {...structuredClone(group.frame),time:0}
  const pins=structuredClone(group.frame.pins || {})
  for(const [j,side] of [[7,null],[11,null],[15,'L'],[19,'R']]){
    if(!edited.has(j))continue
    if(!edited.has(j-1))reach(p,j-2,p[j],model)
    if(side && pins[side])pins[side]=p[j].slice()
  }
  return fromPoints(p,0,pins,model)
}

// Read only a JSON payload, without parsing local HTML into a DOM or executing its scripts.
function readPayload(text) {
  const raw = text.trim()
  if(!raw.startsWith('<'))return JSON.parse(raw)
  const tag=/<script\s+([^>]{1,512})>/gi
  for(const m of raw.matchAll(tag)){
    if(!/\bid\s*=\s*["']data["']/i.test(m[1]) || !/\btype\s*=\s*["']application\/json["']/i.test(m[1]))continue
    const start=m.index+m[0].length, end=raw.indexOf('</script>',start)
    check(end>start)
    return JSON.parse(raw.slice(start,end))
  }
  throw Error('No atlas data')
}
function pointsOf(person) {
  check(Array.isArray(person) && [17,21].includes(person.length))
  const coco=person.length===17
  for(const p of person){
    if(!coco && p===null)continue
    check(Array.isArray(p) && p.length===(coco?3:2) && p.every(Number.isFinite))
    check(p[0]>=0 && p[0]<=W && p[1]>=0 && p[1]<=H)
    if(coco)check(p[2]>=0 && p[2]<=1)
  }
  return coco?keypoints(person):person.map(p=>p && p.slice())
}
function convert(data) {
  check(plain(data))
  if(data.version!=null)check(data.version===1)
  if(data.width!=null || data.height!=null)check(data.width===W && data.height===H)
  if(data.names!=null)check(JSON.stringify(data.names)===JSON.stringify(rig.names))
  if(data.parents!=null)check(JSON.stringify(data.parents)===JSON.stringify(rig.parents))
  const single=typeof data.image==='string' && Array.isArray(data.people)
  const source=single?{[data.image.replace(/\.(png|webp)$/i,'')]:data.people}:data.poses??data.items
  check(plain(source))
  const keys=Object.keys(source).sort()
  check(keys.length && keys.length<=5000)
  const groups=new Map(), patches=new Set(Array.isArray(data.pairs)?data.pairs:Array.isArray(data.corrected)?data.corrected:[])
  const marked=new Set(Array.isArray(data.manual)?data.manual:[])
  for(const id of keys){
    check(validName(id))
    const i=cameras.findIndex(c=>id.endsWith('_'+c)), index=i<0?0:i
    const base=i<0?id:id.slice(0,-cameras[index].length-1)
    check(base.length)
    const people=source[id]
    check(Array.isArray(people)&&people.length>0&&people.length<=8)
    const pts=people.map(pointsOf), meta=at(data.manual,id)
    if(meta?.points)pts[0]=pointsOf(meta.points)
    if(!groups.has(base))groups.set(base,{id:base,name:base,shots:[]})
    const group=groups.get(base)
    check(!group.shots[index])
    if(typeof meta?.name==='string')group.name=meta.name.slice(0,64)
    const label=patches.has(id)?'双人补标':meta?.points||marked.has(id)?'手工校对':'本地标注'
    const view=shot(id,pts,label)
    const image=at(data.photos,id)
    if(typeof image==='string' && image.length<=12*1024*1024 &&
       /^data:image\/(?:webp;base64,UklGR|png;base64,iVBORw0KGgo)/.test(image))view.image=image
    group.shots[index]=view
  }
  const categories=new Map()
  for(const g of groups.values()){
    const code=g.id.match(/^(.+)_P\d+$/)?.[1]||''
    const label=code.startsWith('pair')?'双人互动':code.startsWith('upper')?'上半身':
      code.endsWith('single')?'单人动作':code.startsWith('full')?'全身造型':code||'本地图谱'
    if(!categories.has(label))categories.set(label,{label,groups:[]})
    if(code && g.name===g.id)g.name=g.id.slice(code.length+1)
    categories.get(label).groups.push(g)
  }
  return [...categories.values()]
}

export function initAtlas({items={},manual={},pairs=[],photos={},pack,tip,apply,addPoses}) {
  const library=builtins(pack)
  const canvas=$('source'), ctx=canvas.getContext('2d')
  const series=$('series'), person=$('person'), point=$('point'), list=$('sheets')
  const names=new Set(), images=new Map()
  let current=null, view=0, actor=0, both=true, bones=true, drag=null, artwork=null, request=0
  let visible=false, row=null
  const active=()=>current?.shots[view]
  const button=(parent,text,fn)=>{
    const b=document.createElement('button')
    b.type='button'; b.textContent=text; b.onclick=fn; parent.append(b)
    return b
  }
  function addSeries(entries,local=false) {
    for(const entry of entries){
      let name=entry.label,n=1
      while(names.has(name))name=entry.label+' · '+(++n)
      names.add(name)
      if(local)library.push(entry)
      series.add(new Option(name,String(series.options.length)))
    }
  }
  series.replaceChildren()
  addSeries(library)
  if(items && Object.keys(items).length){
    try{addSeries(convert({items,manual,pairs,photos}),true)}
    catch{tip('部分内置图谱数据无效，仍可使用动作投影。')}
  }
  check(library.length)
  series.value='0'
  point.replaceChildren()
  joints.forEach((name,i)=>point.add(new Option(name,String(i))))
  $('views').replaceChildren()
  const viewButtons=views.map((name,i)=>button($('views'),name,()=>{
    if(!current?.shots[i])return
    view=i;choose()
  }))
  function drawSkeleton(p, guide, selected) {
    ctx.lineCap='round'
    lines(p,(a,b,i)=>{
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b)
      ctx.strokeStyle=guide?'#c1ced7':color(i)
      ctx.lineWidth=guide?(i<3?54:32):9;ctx.stroke()
    })
    p.forEach((q,j)=>{
      if(!q || (guide && j!==4))return
      ctx.beginPath();ctx.arc(...q,guide?55:j===4?21:11,0,Math.PI*2)
      ctx.fillStyle=guide?'#c1ced7':selected&&Number(point.value)===j?'#ffb648':color(j)
      ctx.fill()
      if(!guide){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke()}
    })
  }
  function render(){
    ctx.fillStyle='#f8fafb';ctx.fillRect(0,0,W,H)
    const v=active()
    if(!v)return
    ctx.save()
    ctx.globalAlpha=Number($('opacity').value)/100
    if(artwork){
      const s=Math.min(W/artwork.width,H/artwork.height)
      const w=artwork.width*s,h=artwork.height*s
      ctx.drawImage(artwork,(W-w)/2,(H-h)/2,w,h)
    }else if(current.frame)drawSkeleton(v.original[0],true,false)
    if(bones)for(const i of [...v.people.keys()].filter(i=>both && i!==actor).concat(actor)){
      ctx.globalAlpha=i===actor?1:.41
      drawSkeleton(v.people[i],false,i===actor)
    }
    ctx.restore()
  }
  function state(){
    const v=active(), p=v?.people[actor]
    const canApply=!!p && lines(p)>=2
    for(const id of ['use','stamp'])$(id).disabled=!canApply
    $('restorePoints').disabled=!v?.changed.has(actor)
    $('status').textContent=!p?'没有符合条件的姿势':
      [v.label,v.people.length+' 人',p.filter(Boolean).length+' / 21 关节',
        v.changed.has(actor)?'已修改':'',canApply?'':'请补充相连的关节'].filter(Boolean).join(' · ')
  }
  function loadImage(v){
    const token=++request
    artwork=null
    const file=images.get(v?.id), data=file||v?.image
    $('opacity').disabled=!data&&!current?.frame
    if(!data)return
    const img=new Image(), url=file?URL.createObjectURL(file):data
    const finish=ok=>{
      if(file)URL.revokeObjectURL(url)
      if(token!==request)return
      if(ok && img.naturalWidth && img.naturalHeight){
        artwork=img
        render()
      }else tip('未能读取这张线稿，关节标注仍可使用。')
    }
    img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url
  }
  function choose() {
    drag=null
    if(current && !active())view=current.shots.findIndex(Boolean)
    const v=active()
    $('code').textContent=v?.id||'—'
    $('shot').textContent=current?.name||'无匹配姿势'
    person.replaceChildren()
    v?.people.forEach((_,i)=>person.add(new Option('人物 '+(i+1),String(i))))
    actor=clamp(actor,0,Math.max(0,person.options.length-1));person.value=String(actor)
    person.disabled=$('both').disabled=person.options.length<2
    for(const id of ['point','bones','json2d'])$(id).disabled=!v
    viewButtons.forEach((b,i)=>{
      b.disabled=!current?.shots[i]
      pressed(b,!!v&&view===i)
    })
    pressed($('bones'),bones);pressed($('both'),both)
    loadImage(v);state();render()
  }
  const icon=g=>thumbnail(g.shots.find(Boolean).people[0])
  function sheets(reset=false){
    const source=library[Number(series.value)]
    const search=$('find').value.trim().toLowerCase()
    const filtered=source.groups.filter(g=>(g.id+' '+g.name).toLowerCase().includes(search))
    $('count').textContent=filtered.length+' / '+source.groups.length
    if(reset||!filtered.includes(current)){current=filtered[0]||null;actor=0}
    list.replaceChildren();row=null
    if(!current)list.textContent='没有找到这个姿势'
    for(const g of filtered){
      const b=button(list,'',()=>{
        if(row)pressed(row,false)
        row=b;pressed(b,true);current=g;actor=0;choose()
      })
      const title=document.createElement('span'), secondary=document.createElement('small')
      title.textContent=g.name
      const v=g.shots.find(Boolean)
      secondary.textContent=g.frame?g.id:v.label==='手工校对'?'精标':v.people.length+' 人'
      b.append(icon(g),title,secondary);b.title=g.name+' · '+g.id
      pressed(b,current===g)
      if(current===g)row=b
    }
    choose()
  }
  function editDone(){
    const v=active()
    if(!v)return
    if(JSON.stringify(v.people[actor])===JSON.stringify(v.original[actor]))v.changed.delete(actor)
    else v.changed.add(actor)
    if(actor===0 && row)row.firstChild.replaceWith(icon(current))
    state();render()
  }
  function transfer(fresh){
    const v=active(), p=v?.people[actor]
    if(!p || lines(p)<2)return tip('至少补齐两条有效的骨段后再应用。')
    const side=current.shots[2]
    const partner=!view && v.people.length===1 && side?.people.length===1 ? side.people[0] : null
    const reference=!current.frame && !view && v.label==='手工校对' &&
      !v.changed.has(actor) && !side?.changed.has(0) &&
      pack.clips.find(c=>c.source===v.id && c.frames.length===1)
    const frame=current.frame?backProject(current,pack.rig):
      reference?structuredClone(reference.frames[0]):lift(p,partner)
    apply(frame,fresh,current.name)
  }
  $('use').onclick=()=>transfer(true)
  $('stamp').onclick=()=>transfer(false)
  $('json2d').onclick=()=>{
    const v=active()
    if(!v)return
    const data={version:1,image:v.id+'.png',width:W,height:H,names:rig.names,parents:rig.parents,people:v.people}
    const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url;link.download=v.id+'.json';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),3000)
  }
  $('restorePoints').onclick=()=>{
    const v=active()
    if(v){drag=null;v.people[actor]=structuredClone(v.original[actor]); editDone()}
  }
  series.onchange=()=>{view=0;actor=0;$('find').value='';sheets(true)}
  $('find').oninput=()=>sheets()
  person.onchange=()=>{drag=null;actor=Number(person.value);state();render()}
  point.onchange=render
  $('opacity').oninput=render
  $('both').onclick=()=>{both=!both;pressed($('both'),both);render()}
  $('bones').onclick=()=>{bones=!bones;pressed($('bones'),bones);render()}
  function position(e){
    const r=canvas.getBoundingClientRect(), s=Math.min(r.width/W,r.height/H)
    return [(e.clientX-r.left-r.width/2)/s+W/2,(e.clientY-r.top-r.height/2)/s+H/2]
  }
  const limit=(x,y)=>[format(clamp(x,0,W-1)),format(clamp(y,0,H-1))]
  canvas.onpointerdown=e=>{
    const p=active()?.people[actor]
    if(!p || drag || e.button!==0)return
    if(!bones){bones=true;pressed($('bones'),true)}
    const [x,y]=position(e)
    if(!(x>=0 && x<W && y>=0 && y<H))return
    const r=canvas.getBoundingClientRect()
    const px=Math.min(r.width/W,r.height/H)
    let best=clamp((e.pointerType==='touch'?20:13)/px,18,60),index=-1
    const selected=Number(point.value)
    p.forEach((q,j)=>{
      if(!q)return
      const d=Math.hypot(x-q[0],y-q[1])
      if(d<best || (j===selected && index>=0 && d<best+2)){index=j;best=d}
    })
    if(index===-1){index=Number(point.value);p[index]=limit(x,y)}
    point.value=String(index)
    drag={pointer:e.pointerId,index,dx:p[index][0]-x,dy:p[index][1]-y}
    canvas.setPointerCapture(e.pointerId);render()
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.pointer)return
    const [x,y]=position(e)
    active().people[actor][drag.index]=limit(x+drag.dx,y+drag.dy)
    render()
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(e.pointerId===drag?.pointer){drag=null;editDone()}
  }

  if($('localAtlas') && $('atlasInput')){
    $('localAtlas').onclick=()=>$('atlasInput').click()
    $('atlasInput').onchange=async e=>{
      const file=e.target.files[0];e.target.value=''
      if(!file)return
      try{
        check(file.size<96*1024*1024)
        const data=readPayload(await file.text())
        const entries=convert(data)
        const index=library.length
        addSeries(entries,true)
        series.value=String(index);series.onchange()
        let note=''
        try{
          const n=addPoses?.(data)
          if(n)note='，定姿新增 '+n+' 项'
        }catch{note='，其中部分标注无法转换为三维定姿'}
        tip('已在本机载入 '+entries.reduce((n,g)=>n+g.groups.length,0)+' 组姿势'+note+'。')
      }catch{tip('未能载入图谱。请选择二维关节 JSON 或含图谱数据的单文件 HTML。')}
    }
  }
  if($('loadImages') && $('imageInput')){
    $('loadImages').onclick=()=>$('imageInput').click()
    $('imageInput').onchange=async e=>{
      const files=Array.from(e.target.files);e.target.value=''
      const keys=new Set(library.flatMap(s=>s.groups.flatMap(g=>g.shots.filter(Boolean).map(v=>v.id))))
      let matched=0
      for(const file of files){
        const stem=file.name.replace(/\.(png|webp)$/i,'')
        if(!keys.has(stem) || stem===file.name || file.size>24*1024*1024)continue
        try{
          const header=new Uint8Array(await file.slice(0,12).arrayBuffer())
          const sig=String.fromCharCode(...header)
          const type=sig.startsWith('\x89PNG\r\n\x1a\n')?'image/png':
            sig.startsWith('RIFF')&&sig.endsWith('WEBP')?'image/webp':null
          if(!type)continue
          images.set(stem,file.slice(0,file.size,type));matched++
        }catch{/* A single unreadable file should not reject the batch. */}
      }
      loadImage(active());render()
      tip(matched?'已匹配 '+matched+' 张本地线稿。':'没有匹配的 PNG 或 WebP，请核对文件名和图谱编号。')
    }
  }
  return {show(){if(!visible){visible=true;sheets()}else choose()}}
}
