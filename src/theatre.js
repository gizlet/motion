// A fixed proscenium behind the WebGL stage. Draw it once at display resolution
// rather than introducing more geometry into the pose or the glTF export.
export function theatre(w,h,ratio){
  const surface=document.createElement('canvas')
  surface.width=Math.round(w*ratio)
  surface.height=Math.round(h*ratio)
  surface.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  surface.setAttribute('aria-hidden','true')
  const ctx=surface.getContext('2d')
  ctx.scale(ratio,ratio)
  const pi=Math.PI,S=Math.min(w,h)
  let seed=933
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const path=(points,col,thickness=0)=>{
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    if(thickness){ctx.lineWidth=thickness;ctx.strokeStyle=col;ctx.stroke()}
    else{ctx.closePath();ctx.fillStyle=col;ctx.fill()}
  }
  const rect=(x,y,dx,dy,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,dx,dy)}
  function glow(x,y,r,col){
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
    rect(x-r,y-r,2*r,2*r,g)
  }
  const bg=ctx.createLinearGradient(0,0,0,h)
  for(const [t,c] of [[0,'#17142f'],[.27,'#523455'],[.57,'#925674'],[.75,'#e68f66'],[.78,'#61425a'],[1,'#16152c']])bg.addColorStop(t,c)
  rect(0,0,w,h,bg)
  glow(w*.65,h*.49,S*.64,'#ffba78ac')
  glow(w*.25,h*.47,S*.52,'#716fffb3')
  ctx.save()
  ctx.translate(.5*w,0)
  // Tall arches and folded velvet curtains.
  for(const side of [-1,1]){
    ctx.save()
    ctx.scale(side,1)
    const r0=.32*S
    for(let k=0;k<6;k++){
      const x=r0+k*.128*S
      const y=(.46-.057*k)*h
      ctx.strokeStyle='#23193838';ctx.lineWidth=.046*S
      ctx.beginPath();ctx.arc(0,y,x,-pi*.49,0);ctx.lineTo(x,h*.81);ctx.stroke()
      ctx.strokeStyle='#ffdb9a61';ctx.lineWidth=1
      ctx.beginPath();ctx.arc(0,y,x-.022*S,-pi*.49,0);ctx.lineTo(x-.022*S,h*.81);ctx.stroke()
      for(const offset of [0,.73,.81]){
        const top=offset===0?y:h*offset
        rect(x-.033*S,top,.066*S,5,'#f5ce913d')
        rect(x-.029*S,top+6,.058*S,2,'#21173091')
      }
    }
    const shade=ctx.createLinearGradient(0,0,.5*w,0)
    shade.addColorStop(0,'#21163410');shade.addColorStop(1,'#100c24c9')
    for(let k=0;k<8;k++){
      const start=S*(.156+k*.014)
      ctx.beginPath();ctx.moveTo(start,0)
      ctx.quadraticCurveTo(.27*w,.354*h,w*.55,(.51-k*.03)*h)
      ctx.lineTo(w*.55,0);ctx.closePath()
      ctx.fillStyle=shade;ctx.fill()
      if(k%3===0){ctx.strokeStyle='#ffd49240';ctx.lineWidth=1;ctx.stroke()}
    }
    ctx.restore()
  }
  // A brass orrery with marks cut to a common radius.
  ctx.save()
  ctx.translate(0,.404*h)
  const r=S*.335
  for(const d of [1,.974,.83]){
    ctx.beginPath();ctx.arc(0,0,r*d,0,pi*2)
    ctx.lineWidth=d===1?1.4:.8;ctx.strokeStyle='#ffdb9e66';ctx.stroke()
  }
  for(let i=0;i<144;i++){
    const a=i*pi/72,x=Math.cos(a),y=Math.sin(a)
    const l=i%12===0?.89:i%3===0?.93:.955
    path([[x*r*l,y*r*l],[x*r*.972,y*r*.972]],'#ffe0a468',1)
    if(i%12===0)path([[x*r*.964,y*r*.964],[x*r-y*3,y*r+x*3],[x*r*1.04,y*r*1.04],[x*r+y*3,y*r-x*3]],'#ffe7b5a3')
  }
  ctx.restore()
  ctx.restore()
  const floor=ctx.createLinearGradient(0,.737*h,0,h)
  floor.addColorStop(0,'#20163400');floor.addColorStop(.29,'#382842cf');floor.addColorStop(1,'#161229ff')
  rect(0,.737*h,w,h*.263,floor)
  ctx.save()
  ctx.globalCompositeOperation='screen'
  for(const [x,y,a] of [[.78,.30,.21],[.682,.334,.085],[.19,.57,.083]]){
    const g=ctx.createLinearGradient(w*x,0,w*y,.85*h)
    g.addColorStop(0,'#fff0cdad');g.addColorStop(1,'#ffd19500')
    ctx.globalAlpha=a
    path([[x*w,0],[(x+.044)*w,0],[(y+.19)*w,.89*h],[(y-.1)*w,.89*h]],g)
    ctx.globalAlpha=1
    glow(x*w,0,S*.43,'#ffc96f73')
  }
  for(let i=0;i<212;i++){
    const x=rand()*w,y=rand()*h,r=.5+rand()**4*S*.006
    ctx.globalAlpha=.25+rand()*.65
    glow(x,y,r*2.5,'#ffd7a5b0')
    if(i%7===0){
      const k=r*1.85
      path([[x,y-k*1.68],[x+k*.17,y-k*.23],[x+k,y],[x+k*.17,y+k*.23],[x,y+k*1.68],[x-k*.17,y+k*.23],[x-k,y],[x-k*.17,y-k*.23]],'#fff1c5')
    }
  }
  ctx.restore()
  const vignette=ctx.createRadialGradient(w*.49,h*.46,S*.2,w*.49,h*.46,Math.hypot(w,h)*.58)
  vignette.addColorStop(0,'#0b092000');vignette.addColorStop(1,'#09091bd9')
  rect(0,0,w,h,vignette)
  return surface
}
