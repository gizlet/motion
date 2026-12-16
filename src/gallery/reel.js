import {projected} from './illustration.js'
import {clamp,rig,solve} from '../motion.js'
import {paper} from './landscape.js'

// Fit one camera for the whole clip. Keep the headband, hands and feet
// clear of the tabs, even on a high kick or at the top of a jump.
export function cameraLift(clip){
 let top=1.25
 for(const frame of clip.frames){
   const points=solve(frame)
   for(const [i,p] of points.entries())top=Math.max(top,p[1]+(i===4?.24:.064))
 }
 return top/2
}

// Each preview has its own camera. Orbit the sampled joints as their place
// on the arc changes, then apply perspective before fitting the silhouette.
function figure({canvas,pose,yaw},{scale,focus,yaw:turn},w,h,accent,skin){
 const c=canvas.getContext('2d')
 const d=2
 if(canvas.width!==Math.round(d*w)||canvas.height!==Math.round(d*h)){
   canvas.width=Math.round(d*w);canvas.height=Math.round(d*h)
 }
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
 const radius=Math.min(w*.39,h*.445)*scale
 c.translate(w/2,h*.873)
 c.strokeStyle=focus>.5?accent:'#b7d6d1'
 c.lineWidth=Math.max(.65,h*.014)
 for(const r of [1,.79]){
   c.globalAlpha=(r===1?.54:.24)+focus*.4
   c.beginPath();c.ellipse(0,0,r*radius,r*radius*.145,0,0,2*Math.PI);c.stroke()
 }
 if(focus>0){
   c.globalAlpha=focus;c.fillStyle=accent
   c.beginPath();c.moveTo(-.045*h,h*.086);c.lineTo(.045*h,h*.086);c.lineTo(0,h*.135);c.fill()
 }
 const points=projected(pose,yaw+turn).map(([x,y,z])=>[x/(1-z/5.5),(y-.78-.067*z)/(1-z/5.5),z])
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const base=Math.min(...ys),span=Math.max(...ys)-base+.19
 const u=scale*Math.min(h*.70/Math.max(span,1.24),w*.8/(Math.max(...xs)-Math.min(...xs)+.23))
 c.scale(u,-u);c.translate(-(Math.max(...xs)+Math.min(...xs))/2,-base+.035)
 c.lineCap=c.lineJoin='round'
 const line=(a,b,width,color)=>{
   c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1])
   c.lineWidth=width;c.strokeStyle=color;c.stroke()
 }
 c.globalAlpha=1
 const mid=points[0][2]
 const segments=points.map(([,,z],i)=>[i,z+points[Math.max(0,rig.parents[i])][2]])
 const cream=skin==='neon'?'#bcfbff':focus>.5?'#fff6da':'#dfefea'
 for(const [i,depth] of segments.sort((a,b)=>a[1]-b[1])){
   if(i===0)continue
   let col=cream
   if(i>4){
     if(skin==='bones')col=rig.names[i].endsWith('L')?'#64f9d4':'#ff9966'
     else if(depth<mid*2)col=skin==='neon'?'#ca95ff':focus>.5?'#e5ccb0':'#abc2bc'
   }
   line(points[rig.parents[i]],points[i],i<3?.145:i>12?.096:.075,col)
 }
 const [x,y]=points[4]
 c.fillStyle=cream;c.beginPath();c.arc(x,y,.138,0,2*Math.PI);c.fill()
 if(skin==='ink'&&focus>0){
   c.globalAlpha=focus
   line([x+.115,y+.044],[x-.12,y+.006],.064,'#ff6238')
   c.strokeStyle='#ff6238';c.beginPath();c.moveTo(x-.1,y+.007)
   c.bezierCurveTo(x-.43,y+.24,x-.45,y-.15,x-.75,y+.075);c.lineWidth=.059;c.stroke()
 }
}

// The spring travels in unbounded clip indices. Wrap only for choosing a
// clip or finding the nearest visible copy, so the seam never reverses it.
export function createReel(strip,move){
 let position=0,target=0,velocity=0,items=[],drag,dirty=true
 let width,height,step,visible,accent,skin
 // Match the native gallery's perspective arc, keeping five slots on
 // compact hosted displays so the labels remain readable.
 function place(offset){
   const far=(visible-1)/2,angle=offset/far*.92
   const depth=(1-Math.cos(angle))/(1-Math.cos(.92))
   const perspective=1/(1+depth*.19)
   // Ease the outer curve toward even spacing. The last two figures
   // still need room for four-character captions as they cross the edge.
   const arc=Math.sin(angle)*perspective*1.19/Math.sin(.92)
   const p=Math.max(0,1-Math.abs(offset)),focus=p*p*(3-2*p)
   return {
     focus,
     x:width*.402*(.56*arc+.44*offset/far),
     y:height*(.021*(1-focus)+.047*depth)/.27,
     scale:perspective*(1-.21*depth)*(.9+.225*focus),
     yaw:-angle*30,
     opacity:clamp((far+.5-Math.abs(offset))*2,0,1)*(1-.33*depth)
   }
 }
 function resize(id,aspect){
   skin=id
   width=strip.clientWidth;height=strip.clientHeight
   visible=width>=760&&aspect>1.56?7:5
   step=width/visible
   accent=skin==='neon'?'#6cf9ff':'#ffb26e'
   dirty=true
 }
 function populate(entries,selected){
   items=entries
   strip.replaceChildren(...items.map(item=>item.button))
   position=target=Math.max(0,selected);velocity=0;drag=null;dirty=true
 }
 function center(index){
   if(index<0)return
   const n=items.length
   const around=drag?.moved?position:target
   target=index+n*Math.round((around-index)/n)
   if(velocity*(position-target)>0)velocity=0
   dirty=true
 }
 function update(dt){
   if(!dirty||!width||!height||!items.length)return
   if(!drag){
     const t=Math.min(.06,dt),omega=23,decay=Math.exp(-omega*t)
     const delta=position-target,v=velocity+omega*delta
     position=target+(delta+v*t)*decay
     velocity=(velocity-omega*v*t)*decay
     if(Math.abs(position-target)<.001&&Math.abs(velocity)<.02){
       position=target;velocity=0;dirty=false
     }
   }
   for(const [i,item] of items.entries()){
     const {button,label}=item
     const offset=i+items.length*Math.round((position-i)/items.length)-position
     const distance=Math.abs(offset)
     button.hidden=distance>=visible*.5
     if(button.hidden)continue
     const slot=place(offset)
     button.style.transform='translate('+slot.x+'px,'+(-slot.y)+'px)'
     button.style.opacity=slot.opacity
     item.x=slot.x
     // Keep the canvas allocation stable throughout a swipe.
     button.style.width=step+'px'
     button.style.zIndex=Math.round(100*slot.scale)
     label.style.transform='scale('+(.76+.24*Math.min(slot.scale,1))+')'
     figure(item,slot,step,height*.81,accent,skin)
   }
 }
 strip.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||items.length<2)return
   strip.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,position}
 }
 strip.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   const dx=e.clientX-drag.x
   if(!drag.moved&&Math.abs(dx)<5)return
   drag.moved=true;position=drag.position-dx/place(1).x;velocity=0;dirty=true
   const shift=Math.round(position)-target
   if(shift)move(shift)
 }
 strip.onpointerup=strip.onpointercancel=strip.onlostpointercapture=e=>{
   if(e.pointerId!==drag?.id)return
   if(!drag.moved&&e.type==='pointerup'){
     // The gaps around each floating figure belong to its hit area too.
     const x=e.clientX-strip.getBoundingClientRect().left-width/2
     let nearest,dist=Infinity
     for(const item of items){
       const d=Math.abs(item.x-x)
       if(!item.button.hidden&&d<dist){dist=d;nearest=item.button}
     }
     nearest?.click()
   }
   drag=null;dirty=true
 }
 let wheel=0,when=0
 strip.onwheel=e=>{
   e.preventDefault()
   if(drag)return
   const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
   if(e.timeStamp-when>140||wheel*delta<0)wheel=0
   when=e.timeStamp
   wheel+=delta*(e.deltaMode?42:1)
   if(Math.abs(wheel)>=42){move(Math.sign(wheel));wheel=0}
 }
 return {resize,populate,center,update}
}

// Cache the sky, reflected ridges and broken sunlight in the background
// canvas. None of the paint work needs to run when an actor moves.
export function scenery(canvas,w,h,d,skin){
 canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 const c=canvas.getContext('2d')
 c.scale(d,d)
 if(skin!=='ink'){
   const grid=c.createLinearGradient(0,h*.4,0,h)
   grid.addColorStop(0,'#608ed200');grid.addColorStop(.4,'#8fc9ef4a');grid.addColorStop(1,'#90b7ef0c')
   c.strokeStyle=grid;c.lineWidth=.75;c.beginPath()
   for(let i=-24;i<=24;i++){
     c.moveTo(w*(.555+i*.015),h*.4);c.lineTo(w*(.555+i*.16),h)
   }
   for(let i=1;i<=10;i++){
     const y=h*(.4+.006*i*i)
     c.moveTo(0,y);c.lineTo(w,y)
   }
   c.stroke();return
 }
 const hills=document.createElement('canvas')
 paper(hills,w*1.07,h*.637,d)
 c.fillStyle='#f2eee3';c.fillRect(0,0,w,h)
 c.drawImage(hills,-w*.012,h*.009,w*1.07,h*.637)
 const horizon=h*.56
 const water=c.createLinearGradient(0,horizon,0,h)
 water.addColorStop(0,'#325a57');water.addColorStop(.4,'#274944');water.addColorStop(1,'#112628')
 c.fillStyle=water;c.fillRect(0,horizon,w,h-horizon)
 let seed=671
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let j=0;j<h*.31*d;j++){
   const y=j/d
   c.globalAlpha=.82*Math.exp(-((y/(h*.046))**2))+.046*(1-y/(h*.31))
   const row=(horizon-y*(.8+rand()*.36)-h*.009)*d
   c.drawImage(hills,0,row,hills.width,1,-w*.012+(rand()-.5)*y*.45,horizon+y,w*1.07,1/d)
 }
 for(let i=0;i<2600;i++){
   const sun=i%5===0,z=rand()**1.7
   const x=sun?w*.625+(rand()+rand()-1)*h*(.064+.087*z):w*rand()
   c.globalAlpha=(1-z*.93)*rand()*(sun?.64:.21)
   c.fillStyle=sun?'#ffad70':rand()<.52?'#fffcd9':'#122a2b'
   c.beginPath();c.ellipse(x,horizon+z*h*(sun?.25:.44),(.001+rand()**3*.038)*h,(rand()+.17)*h*.0018,0,0,Math.PI*2);c.fill()
 }
 c.globalAlpha=1
}
