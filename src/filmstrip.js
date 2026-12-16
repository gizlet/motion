import {sample} from './motion.js'
import {drawInkPose} from './gallery/illustration.js'
import {poseFilter} from './pose-filter.js'

export const bucket=c=>c.frames.length===1?3:c.id.startsWith('fight/')?2:1
export const heroTime=c=>c.frames.length===1?0:c.duration*({
  run:.417,walk:.24,jump:.46,wave:.37,squat:.48,'fight/kick':.46,
  'fight/burst':.44,'fight/jab':.44,'fight/sweep':.52,'fight/ko':.98
}[c.id]??.35)
const $=id=>document.getElementById(id)
const pressed=(b,v)=>b.setAttribute('aria-pressed',String(v))
const labels=['全部','基础','格斗','定姿','收藏']
const sdkId=c=>c.id.includes('/')?c.id:'base/'+c.id

// Thumbnail poses are sampled from the same editable clip as the main view.
// Cache the canvases by object identity. Imported and edited poses invalidate
// just their own picture, even with a large offline reference library.
export function filmstrip({all,current,rig,choose}){
 const cache=new WeakMap()
 const stars=new Set()
 try{
   for(const id of JSON.parse(localStorage.getItem('motion.stars')||'[]'))stars.add(id)
 }catch{}
 function save(){
   try{localStorage.setItem('motion.stars',JSON.stringify([...stars]))}catch{}
 }
 const strip=$('items'),search=$('search'),tabs=$('categories')
 let group=1,matches=[]
 const accepts=poseFilter($('poseGroup'),()=>refresh(true))
 function thumbnail(c){
   if(cache.has(c))return cache.get(c)
   const canvas=document.createElement('canvas')
   canvas.width=252;canvas.height=154
   const time=heroTime(c)
   const yaw=c.id==='run'?-67:c.id==='walk'?-62:c.id==='P072'?-16:c.id.startsWith('fight/')?-43:c.id==='P075'?-7:-24
   drawInkPose(canvas.getContext('2d'),sample(c,time,rig(),true,false),{small:true,yaw,time,phase:time/c.duration,still:true})
   cache.set(c,canvas)
   return canvas
 }
 function updateScroll(){
   $('backward').disabled=strip.scrollLeft<=2
   $('forward').disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2
 }
 function highlight(reveal=false){
   const c=current(),k=bucket(c),groupClips=all().filter(q=>bucket(q)===k)
   $('family').textContent=labels[k]
   const pos=n=>String(n).padStart(2,'0')
   $('ordinal').textContent=pos(groupClips.indexOf(c)+1)+' / '+pos(groupClips.length)
   $('title').classList.toggle('long',Array.from(c.name).length>3)
   $('title').title=c.name
   pressed($('favorite'),stars.has(c.id))
   const idx=matches.indexOf(c)
   Array.from(strip.children).forEach((button,i)=>pressed(button,i===idx))
   const active=strip.children[idx]
   if(reveal&&active){
     const r=active.getBoundingClientRect(),s=strip.getBoundingClientRect()
     if(r.left<s.left||r.right>s.right)strip.scrollLeft+=r.left-s.left-(s.width-r.width)/2
   }
   $('shuffle').disabled=!matches.length||matches.length===1&&c===matches[0]
   updateScroll()
 }
 function refresh(reveal=false){
   const left=strip.scrollLeft,term=search.value.trim().toLowerCase()
   const test=accepts(all(),group===3&&!term)
   matches=all().filter(c=>term?(c.name+' '+sdkId(c)).toLowerCase().includes(term):
     (group===4?stars.has(c.id):!group||group===bucket(c))&&test(c))
   Array.from(tabs.children).forEach((b,i)=>pressed(b,!term&&group===i))
   const rows=document.createDocumentFragment()
   for(const c of matches){
     const button=document.createElement('button')
     button.dataset.clip=c.id
     button.title=c.name+' · '+c.id
     button.onclick=()=>choose(c)
     const label=document.createElement('span');label.textContent=c.name
     button.append(thumbnail(c),label)
     if(stars.has(c.id)){
       const star=document.createElement('b');star.textContent='★';button.append(star)
     }
     rows.append(button)
   }
   strip.replaceChildren(rows);strip.scrollLeft=left
   $('total').textContent=matches.length
   $('empty').hidden=matches.length>0
   $('empty').firstElementChild.textContent=term?'没有匹配的动作':group===4?'点动作名称下方的星标加入收藏':'这个分组还没有动作'
   highlight(reveal)
 }
 function filter(k,reveal=false){
   if(group!==k)$('poseGroup').value=''
   search.value='';group=k;strip.scrollLeft=0;refresh(reveal)
 }
 function visit(i){if(matches[i])choose(matches[i])}
 function rename(from,to){
   if(stars.delete(from)){stars.add(to);save()}
 }
 $('favorite').onclick=()=>{
   const id=current().id
   if(stars.has(id))stars.delete(id);else stars.add(id)
   save();refresh()
 }
 for(const [i,b] of Array.from(tabs.children).entries())b.onclick=()=>filter(i)
 search.oninput=()=>{strip.scrollLeft=0;refresh()}
 $('empty').lastElementChild.onclick=()=>filter(0,true)
 $('shuffle').onclick=()=>{
   const candidates=matches.filter(c=>c!==current())
   if(candidates.length)choose(candidates[Math.floor(Math.random()*candidates.length)])
 }
 strip.onscroll=updateScroll
 for(const [id,dir] of [['backward',-1],['forward',1]]){
   $(id).onclick=()=>strip.scrollBy({left:dir*strip.clientWidth*.88,behavior:'smooth'})
 }
 new ResizeObserver(updateScroll).observe(strip)
 return {highlight,refresh,filter,rename,visit,invalidate:c=>cache.delete(c),
   get group(){return group},get visible(){return matches}}
}
