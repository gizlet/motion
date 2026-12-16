// Zenith, horizon, near silhouettes, deep water, reflected light.
const palettes={
 neon:['#100d32','#8e307f','#21173f','#0b1029','#48eafa'],
 bones:['#061520','#186570','#0a2d39','#061b24','#82ffd4'],
 chalk:['#14142c','#685078','#282742','#151831','#ffe3a4'],
 robot:['#0a1c31','#94513a','#192935','#0b1723','#ffad61'],
 unitree:['#081538','#224e9f','#122549','#061329','#87dcff'],
 optimus:['#0c111c','#505661','#171d27','#090e17','#ff8384'],
 anatomy:['#0a1c21','#356054','#163433','#081a1c','#8cecc7'],
 'anatomy-female':['#1f142e','#654066','#302241','#140f20','#e8acf1']
}

export function glowColor(skin){return palettes[skin]?.[4]??'#ffb97d'}

// Paint in thousandths of the scene height to keep celestial bodies round.
// The caller caches the result, including the reflected shore.
export function sky(c,w,h,skin){
 const W=w*1000/h,H=565,tau=2*Math.PI
 const [top,mist,rock,water,light]=palettes[skin]
 const city=['neon','unitree','optimus'].includes(skin)
 const mineral=skin.startsWith('anatomy')
 let seed=137+Object.keys(palettes).indexOf(skin)*491
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const rect=(x,y,a,b,tint)=>{c.fillStyle=tint;c.fillRect(x,y,a,b)}
 const fade=(a,b,from,to)=>{
   const g=c.createLinearGradient(0,a,0,b)
   g.addColorStop(0,from);g.addColorStop(1,to)
   return g
 }
 function glow(x,y,r,ink){
   const g=c.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00')
   rect(x-r,y-r,2*r,2*r,g)
 }
 function line(points,ink,size=1){
   c.beginPath()
   for(const p of points)c.lineTo(...p)
   c.strokeStyle=ink;c.lineWidth=size;c.stroke()
 }
 function shape(points,ink){
   c.beginPath()
   for(const p of points)c.lineTo(...p)
   c.fillStyle=ink;c.fill()
 }
 function disc(x,y,r,tint){
   c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=tint;c.fill()
 }
 function hill(layer){
   const outline=[],smooth=skin==='chalk',step=smooth?4:10
   for(let x=0;x<=W+step;x+=step){
     const u=x/W,t=u*16+4*layer
     const height=125-39*layer+82*Math.abs(u-.57)
     const edge=smooth?24*Math.sin(t)+13*Math.sin(t*.6):56*Math.sin(t)+32*Math.sin(2.6*t)+8*Math.cos(t*8)+rand()*10
     outline.push([x,H-height+edge*(1-.19*layer)])
   }
   shape([[0,H],...outline,[W,H]],layer===2?rock:rock+(layer?'a0':'66'))
   line(outline,light+(smooth?'4d':'21'),1.5)
 }
 function skyline(layer){
   const base=layer?rock:rock+'8f'
   for(let x=-10;x<W;){
     const width=8+rand()*30
     const u=x/W
     const y=H-(22+rand()**2*(layer?112:190))*(.23+.84*Math.abs(Math.sin(u*10-.9)))
     rect(x,y,width,H-y,base)
     if(rand()>.62){
       rect(x+.24*width,y-10,.55*width,11,base)
       rect(x+.54*width,y-24,1,24,base)
       disc(x+.54*width,y-24,1.6,light)
     }
     if(layer){
       if(rand()>.6)rect(x+1,y,2,H-y,light+'7a')
       for(let row=y+6;row<H;row+=6){
         if(rand()>.55)rect(x+3,row,(width-6)*rand(),1.5,light+'89')
       }
     }
     x+=width+rand()*6
   }
 }
 c.save();c.scale(h/1000,h/1000)
 rect(0,0,W,H,fade(0,H,top,mist))
 const x=.783*W
 glow(x,420,490,skin==='neon'?'#fa289fbd':light+'65')
 if(skin==='bones'){
   // Each narrow translucent stroke hangs from a fold of the aurora.
   for(let j=0;j<3;j++){
     const ink=['#4ab6ff','#21fbb6','#85ffca'][j]
     const curtain=fade(-200,0,ink+'00',ink+'98')
     for(let i=0;i<W;i+=2){
       const u=i/W
       const y=226+j*50+63*Math.sin(u*10+j)+22*Math.sin(u*21+1.5*j)+10*Math.sin(u*34+j)
       c.save();c.translate(i,y);c.transform(1,-.08,-.12,1,0,0)
       c.globalAlpha=(.35+.55*rand())*Math.sin(Math.PI*u)
       rect(0,-200,2,202,curtain);c.restore()
     }
   }
   glow(x,340,310,'#14f3a542')
 }
 if(mineral||skin==='unitree'){
   for(const [u,lean] of [[.44,.23],[.66,-.23],[.91,-.13]]){
     const a=W*u,b=W*(u+lean)
     shape([[a-12,0],[a+12,0],[b+130,H],[b-130,H]],fade(0,H,light+'22',light+'00'))
     line([[a,0],[b,H]],light+'18')
   }
 }
 for(let i=0;i<W*.21;i++){
   const sx=rand()*W,sy=rand()*H,r=.4+rand()**6*1.58
   disc(sx,sy,r,'#fff5dca8')
   if(r>1.8)glow(sx,sy,10,light+'68')
 }
 if(skin==='neon'){
   const y=331,r=158
   glow(x,y,263,'#ff527a9f')
   c.save();c.beginPath();c.arc(x,y,r,0,tau);c.clip()
   const sun=fade(y-r,y+r,'#ffe598','#ff0083')
   rect(x-r,y-r,2*r,r*.84,sun)
   for(let j=0;j<10;j++)rect(x-r,y-r*.16+j*19,2*r,17-j*1.35,sun)
   c.restore()
 }else if(skin==='robot'){
   const y=284,r=107
   glow(x,y,204,'#ff956788')
   const orbit=a=>{
     c.beginPath();c.ellipse(x,y,178,30,-.29,a,a+Math.PI)
     c.strokeStyle='#ffd096bb';c.lineWidth=6;c.stroke()
   }
   orbit(Math.PI)
   const sphere=c.createRadialGradient(x+49,y+59,0,x+40,y+27,156)
   sphere.addColorStop(0,'#261e2a');sphere.addColorStop(.76,'#a44f39');sphere.addColorStop(1,'#ffd59b')
   disc(x,y,r,sphere);orbit(0)
 }else if(skin==='chalk'){
   const y=244
   glow(x,y,185,'#fff7b330')
   c.save();c.beginPath();c.arc(x,y,65,0,tau);c.clip()
   c.beginPath();c.arc(x,y,68,0,tau);c.arc(x+28,y-16,58,0,tau,true)
   c.fillStyle='#fff2c8';c.fill('evenodd');c.restore()
   for(const [u,v,size] of [[.36,223,.72],[.86,309,.84],[.23,131,.46]]){
     const group=[[0,0],[63,-42],[115,-26],[165,-65],[208,25],[115,-26]].map(([dx,dy])=>[W*u+dx*size,v+dy*size])
     line(group,'#f6ecbf77',1.6)
     for(const [a,b] of group)disc(a,b,3.2,'#ffefcc')
   }
 }else if(skin==='optimus'){
   glow(.81*W,417,361,'#ef163dae')
   for(let i=0;i<3;i++){
     const u=.64*W+i*54
     shape([[u,510],[u+298,0],[u+314,0],[u+88,510]],fade(0,500,'#ff164200','#ff203a7c'))
   }
 }else if(mineral){
   for(const sign of [-1,1]){
     c.save();c.translate(sign<0?W:0,0);c.scale(sign,1)
     for(let j=0;j<12;j++){
       const a=rand()*W*.28,b=H-rand()*320-60
       shape([[a-149,H],[a,b],[a+54,b+131],[a+106,H]],fade(b,H,rock+'c8',rock))
       shape([[a,b],[a+54,b+131],[a+106,H]],light+'26')
       line([[a,b],[a+54,b+131],[a+106,H]],light+'45',1.6)
     }
     c.restore()
   }
 }
 if(city){
   skyline(0);glow(.565*W,H,226,light+'80');skyline(1)
 }else if(!mineral)for(let j=0;j<3;j++)hill(j)
 const shade=c.createLinearGradient(0,0,W*.53,0)
 shade.addColorStop(0,top+'a6');shade.addColorStop(.5,top+'73');shade.addColorStop(1,top+'00')
 rect(0,0,W,H,shade)
 // Reflect the finished skyline in broken horizontal strips. Let the
 // glints die away behind the captions and controller legends.
 const shore=document.createElement('canvas')
 shore.width=c.canvas.width;shore.height=Math.round(c.canvas.height*H/1000)
 shore.getContext('2d').drawImage(c.canvas,0,0)
 rect(0,H,W,1000-H,fade(H,934,rock,water))
 const d=shore.height/H
 for(let y=0;y<350;y+=2){
   const shift=(rand()-.5)*(.48*y+9)
   c.globalAlpha=.81*(1-y/350)**3
   c.drawImage(shore,0,shore.height-(y+3)*d,shore.width,2*d,shift,H+y,W,2)
 }
 c.globalAlpha=1
 glow(x,H,177,light+'40')
 for(let i=0;i<980;i++){
   const z=rand()**2,y=H+z*293,near=i<280
   const u=near?x+(rand()+rand()-1)*(192+z*134):rand()*W
   c.globalAlpha=rand()*(1-z)**2*(near?.8:.36)
   rect(u,y,rand()**3*63+.7,.5+rand()*1.35,light)
 }
 c.restore()
}
