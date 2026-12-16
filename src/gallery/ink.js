// Brush centres follow the supplied projection. Each edge is built from
// pressure stations and keyed bristles so scrubbing preserves the texture.
export function paintInk(ctx,pts,unit,time,phase,opts={}){
 if(!pts||pts.length!==21||!(unit>0))return
 const {sin,cos,hypot,PI,abs,max,min}=Math
 const small=opts.small||unit<64, accent=opts.accent||'#d8452f'
 const front=opts.facing??1, sign=front<-.05?-1:1, tau=2*PI
 const tone='#121515', back='#272b2c', dust='#ebdfc6'
 const u=unit/1000, base=pts[0]
 const p=pts.map(([x,y])=>[(x-base[0])/u,(y-base[1])/u])
 const offset=([x,y],a,b)=>[x+a,y+b]
 const along=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
 const perp=(a,b)=>{
   const x=b[0]-a[0],y=b[1]-a[1],s=max(.01,hypot(x,y))
   return [-y/s,x/s]
 }
 const push=(a,d,k)=>[a[0]+k*d[0],a[1]+k*d[1]]
 const alpha=ctx.globalAlpha
 ctx.save()
 ctx.translate(base[0],base[1]);ctx.scale(u,u)
 const dot=(a,r,col,stretch=1,angle=0,opacity=1)=>{
   ctx.beginPath();ctx.ellipse(a[0],a[1],r,r*stretch,angle,0,tau)
   ctx.globalAlpha=alpha*opacity;ctx.fillStyle=col;ctx.fill()
 }
 const blot=(points,col,opacity=1)=>{
   ctx.beginPath();ctx.moveTo(...points[0])
   for(let i=1;i<points.length;i++)ctx.lineTo(...points[i])
   ctx.closePath();ctx.globalAlpha=alpha*opacity;ctx.fillStyle=col;ctx.fill()
 }
 function brush(at,rad,col,key,fine=1){
   const steps=small?10:fine===2?76:24
   const q=[],n=[],width=[]
   let seed=key*337+763
   const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
   for(let k=0;k<=steps;k++){q.push(at(k/steps));width.push(rad(k/steps)*(small?1.19:1))}
   for(let k=0;k<=steps;k++)n.push(perp(q[max(0,k-1)],q[min(steps,k+1)]))
   const strand=(from,to,center,thickness,color,opacity,rough=0)=>{
     const a=[],b=[]
     for(let k=from;k<=to;k++){
       const t=(k-from)/(to-from),l=k/steps
       const c=center*(1+.055*sin(key+l*6.3))+.035*sin(l*11+center*4)
       const r=thickness*(thickness>.9?1:max(0,sin(t*PI))**.55)
       a.push(push(q[k],n[k],(c-r-rough*rand())*width[k]))
       b.push(push(q[k],n[k],(c+r+rough*rand())*width[k]))
     }
     blot(a.concat(b.reverse()),color,opacity)
   }
   strand(0,steps,0,.963,col,1,small?0:.085)
   if(small)return
   const count=fine===2?28:fine?19:6
   for(let i=0;i<count;i++){
     const from=Math.floor(rand()*.65*steps),to=min(steps,from+Math.ceil(steps*(.12+.66*rand())))
     const side=i%2?1:-1
     const pos=.89+.46*rand()
     strand(from,to,side*pos,.018+.069*rand(),col,.22+.7*rand(),.026)
     if(i%2===0)strand(from,to,side*(.31+rand()*.63),.012+rand()*.058,dust,.21+rand()*.56)
   }
   if(fine===1){
     const tip=q[steps],dir=perp(n[steps],[0,0])
     for(let j=0;j<6;j++){
       const side=(j%2?1:-1)*(.52+rand()*.63)
       const a=push(q[steps-3],n[steps-3],width[steps-3]*side)
       const b=push(tip,n[steps],width[steps]*side)
       const c=push(push(b,dir,width[steps]*(.2+1.35*rand())),n[steps],side*rand()*7)
       blot([a,b,c,push(b,n[steps],1+rand()*2.1)],col,.32+rand()*.56)
     }
   }
   if(fine){
     for(let i=0;i<9;i++){
       const k=2+Math.floor(rand()*(steps-2)),s=i%2?1:-1
       const a=push(q[k],n[k],width[k]*s*(1.16+rand()*1.47))
       dot(a,.8+rand()*2.75,col,.46+rand()*.7,0,.35+rand()*.48)
     }
   }
 }
 function slash(a,b,r0,r1,bow,bulge,col,key,fine=1){
   const n=perp(a,b)
   brush(t=>push(along(a,b,t),n,4*t*(1-t)*bow),
      t=>max(.04,r0*(1-t)+r1*t+4*t*(1-t)*bulge),col,key,fine)
 }
 const head=p[4],scale=small?.58:1,flow=tau*(Number.isFinite(phase)?phase:time||0)
 const knot=offset(head,-sign*90,-8)
 function silk(t,split){
   const w=(split?813:1070)*scale
   const a=flow-7.45*t
   const y=(split?85:-120)*t+sin(t*5.82+.24)*(-63)*t
      +sin(a)*(split?60:78)*t + (split?54:-66)*sin(PI*t*2.28)
   return offset(knot,-sign*(w*t+(split?11:24)*sin(PI*t*2.2)),scale*y)
 }
 for(const split of [1,0]){
   const path=t=>silk(t,split)
   if(!small)brush(t=>offset(path(t),0,5),t=>max(.2,sin(t*PI)*(split?19:32)+6*(1-t)),
      split?'#8b1c16':'#a02417',60+split,0)
   brush(path,t=>(split?16:28)*(.41+.8*sin(PI*(t*.91+.05))**1.6)*(1+.31*cos(t*11.5-flow))*(1-t**5)+.5,
     split?'#a02c22':accent,63+split,2)
   if(!small){
     brush(t=>offset(path(t),0,(split?1:-1)*(7+sin(PI*t)*36)*t),
       t=>2.7*sin(t*PI)**.66,accent,71+split,0)
   }
 }
 const axes=[5,9,13,17].map(j=>({j,z:(pts[j][2]||0)-(pts[j>12?0:2][2]||0)}))
 axes.sort((a,b)=>a.z-b.z)
 const limb=(i,near)=>{
   const leg=i>=13,a=along(p[leg?0:2],p[i],leg?.76:.69),b=p[i+1],w=p[i+2],tip=p[i+3]
   const c=near?tone:back,side=leg?-1:1
   slash(a,b,leg?54:37,leg?25:20,sign*side*14,leg?8:5,c,i)
   dot(a,leg?49:35,c);dot(b,leg?24:20,c)
   slash(b,w,leg?28:22,leg?16:13,-sign*side*16,leg?10:6,c,i+1)
   dot(w,leg?18:15,c)
   const heel=along(w,tip,leg?-.13:-.06)
   slash(heel,tip,leg?25:19,leg?3:13,sign*(leg?12:-7),leg?10:9,c,i+2,0)
   if(!leg){
     dot(tip,14,c)
     dot(along(w,tip,.72),22,c)
   }
 }
 for(const part of axes)if(part.z<0)limb(part.j,false)
 slash(p[4],p[2],27,48,sign*9,-6,tone,31,0)
 slash(along(p[5],p[2],.25),along(p[9],p[2],.25),30,30,-2,26,tone,32,0)
 slash(along(p[13],p[0],.2),along(p[17],p[0],.2),38,38,0,11,tone,33,0)
 const spine=t=>along(along(p[2],p[1],t),along(p[1],p[0],t),t)
 brush(spine,t=>57+20*sin(PI*t*1.9+.64)+14*t**7,tone,34)
 dot(p[2],60,tone);dot(p[0],54,tone)
 // Tilt the round ink seal into the direction of travel.
 const r=small?124:117
 const edge=[]
 for(let i=0;i<(small?24:99);i++){
   const a=tau*i/(small?24:99),d=r*(1+.015*sin(3*a)+.007*cos(9*a)+.006*sin(27*a))
   edge.push(offset(head,cos(a)*d,sin(a)*1.055*d))
 }
 blot(edge,tone)
 if(!small){
   const arc=(a,d)=>offset(head,cos(a)*d,sin(a)*1.055*d)
   brush(t=>arc(2.22+t*3.9,r+5),t=>2.1*sin(PI*t),tone,50,0)
   brush(t=>arc(3.78+t*1.34,r-8),t=>1.9*sin(PI*t), '#786f60',51,0)
 }
 const band=t=>offset(head,sign*r*(2*t-1),-10-22*t+16*sin(PI*t))
 brush(band,t=>15+9*sin(t*PI),accent,44,0)
 dot(knot,19,accent,.79,.8)
 for(const part of axes)if(part.z>=0)limb(part.j,true)
 ctx.restore()
}
