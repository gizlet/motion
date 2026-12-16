// Curves pass through the projected skeleton. Clip each tangent to the shorter
// adjacent bone so a foreshortened elbow can fold back without a large loop.
const tau=Math.PI*2
const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
const clamp=x=>Math.max(0,Math.min(1,x))
function curve(nodes,widths){
  const tangents=nodes.map((p,i)=>{
    const a=nodes[i-1]||p,b=nodes[i+1]||p
    const l=span(a,p),r=span(p,b),reach=.76*Math.min(l,r)
    if(reach<.001)return [0,0]
    const raw=[0,1].map(k=>(p[k]-a[k])/l+(b[k]-p[k])/r)
    const factor=reach/Math.max(1.06,Math.hypot(...raw))
    return raw.map(x=>x*factor)
  })
  const pts=[]
  for(let i=0;i<nodes.length-1;i++){
    const a=nodes[i],b=nodes[i+1],v=tangents[i],w=tangents[i+1]
    if(span(a,b)<.1)continue
    const turn=(b[0]-a[0])*(w[1]-v[1])-(b[1]-a[1])*(w[0]-v[0])
    const arc=.012*Math.tanh(turn/(span(a,b)**2)*3)
    for(let j=0;j<12;j++){
      const t=j/12,s=1-t,f=t*t*(3-2*t)
      const bow=arc*Math.sin(t*Math.PI)**2
      pts.push([a[0]+(b[0]-a[0])*f+t*s*(s*v[0]-t*w[0])+(b[1]-a[1])*bow,
        a[1]+(b[1]-a[1])*f+t*s*(s*v[1]-t*w[1])-(b[0]-a[0])*bow,widths[i]*(1-f)+widths[i+1]*f])
    }
  }
  const end=nodes.at(-1)
  pts.push([end[0],end[1],widths.at(-1)])
  return pts
}

function outline(points,scale,offset=0){
  const shape=new Path2D()
  for(const side of [1,-1]){
    for(let k=0;k<points.length;k++){
      const i=side===1?k:points.length-1-k
      const [x,y,r]=points[i],a=points[i-1]||points[i],b=points[i+1]||points[i]
      const d=(side*scale+offset)*r/Math.max(.0001,span(a,b))
      shape.lineTo(x+(b[1]-a[1])*d,y-(b[0]-a[0])*d)
    }
  }
  shape.closePath()
  return shape
}

export function drawNeon(ctx,points,unit,time=0,pace=0){
  if(!(unit>0) || points.length!==21)return
  ctx.save()
  const alpha=ctx.globalAlpha, u=unit, p=points
  ctx.lineJoin='round'
  ctx.lineCap='round'
  const stroke=(path,paint,width,opacity=1)=>{
    ctx.globalAlpha=alpha*opacity
    ctx.strokeStyle=paint;ctx.lineWidth=width;ctx.stroke(path)
  }
  const fill=(path,paint,opacity=1)=>{
    ctx.globalAlpha=alpha*opacity
    ctx.fillStyle=paint;ctx.fill(path)
  }
  function gradient(a,b,colors){
    const g=ctx.createLinearGradient(a[0],a[1],b[0],b[1])
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function glow([x,y],radius,color){
    const halo=ctx.createRadialGradient(x,y,0,x,y,radius)
    halo.addColorStop(0,color);halo.addColorStop(1,'rgba(0,115,255,0)')
    ctx.fillStyle=halo;ctx.globalAlpha=alpha
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  function circle([x,y],radius,a=0,b=tau){
    const path=new Path2D()
    path.arc(x,y,radius,a,b)
    return path
  }
  const layers=[]
  function strand(nodes,radii,colors,depth,bright){
    const points=curve(nodes,radii.map(r=>u*r))
    if(points.length<2)return
    const origin=nodes[0],end=nodes.at(-1)
    const far=nodes.reduce((a,b)=>span(origin,a)>span(origin,b)?a:b)
    const paint=gradient(origin,span(origin,end)<span(origin,far)*.6?far:end,colors)
    const spine=new Path2D()
    for(const [x,y] of points)spine.lineTo(x,y)
    const body=outline(points,1)
    const filament=outline(points,.17,.31)
    // Only a short, soft spill outside each stroke.
    stroke(spine,paint,u*.10,.025)
    stroke(spine,paint,u*.069,.049)
    stroke(spine,paint,u*.05,.09)
    layers.push([depth,()=>{
      stroke(body,'#071732',u*.0055,.48)
      fill(body,paint)
      fill(filament,'#eeffff',bright)
    }])
  }

  const velocity=clamp(Math.abs(pace)/2.95)
  // Apparent forward motion in screen space. The wake collapses head-on.
  const heading=Math.tanh(((p[16][0]-p[15][0])+(p[20][0]-p[19][0]))*4/u)
  if(velocity>.025 && Math.abs(heading)>.025){
    const n=p[3],length=(.17+.49*velocity)*u*heading
    for(let k=0;k<2;k++){
      const nodes=[]
      for(let i=0;i<=7;i++){
        const f=i/7
        nodes.push([n[0]-f*length*(1-k*.23),n[1]+u*f*(.071+k*.073+.067*Math.sin(6*f-time+k*.94))])
      }
      const ink=gradient(nodes[0],nodes.at(-1),['#86ffff','#2bc8ff','#9576ff','#a876ff00'])
      const taper=nodes.map((_,i)=>u*(k===0?.014:.006)*(1-i/7))
      fill(outline(curve(nodes,taper),1),ink,Math.abs(heading)*velocity*.93)
    }
  }

  // A brief echo follows the lifted heel and fades continuously at footfall.
  for(const i of [15,19]){
    const ankle=p[i],other=p[34-i]
    const lift=clamp((other[1]-ankle[1])/u*4)
    const intensity=lift*Math.abs(heading)*velocity**2
    if(intensity<.015)continue
    const [x,y]=ankle, dx=heading*u*(.06+.33*intensity)
    const nodes=[[x,y],[x-dx*.26,y+u*.04],[x-dx*.62,y+u*.067],[x-dx,y+u*.063]]
    const paint=gradient(ankle,nodes.at(-1),i===15?
      ['#99feff','#26baff','#4c83ff00']:['#dfaaff','#9d5eff','#7854ff00'])
    fill(outline(curve(nodes,[.005,.006,.003,0].map(w=>w*u)),1),paint,intensity*.71)
  }

  const blue=['#63edff','#458dff','#7468ff','#b57cff','#f1b4ff']
  const aqua=['#69fdff','#23e5ff','#40baff','#4c8eff','#92f8ff']
  for(const [a,s] of [[5,1],[9,-1],[13,1],[17,-1]]){
    const leg=a>=13
    const nodes=[p[leg?0:2],p[a],p[a+1],p[a+2],p[a+3]]
    let depth=(nodes[1][2]+nodes[2][2]*2+nodes[3][2])/4
    // A hand can fold behind the head even when its elbow is closer.
    const closest=nodes.reduce((a,b)=>span(a,p[4])<span(b,p[4])?a:b)
    if(span(closest,p[4])<u*.14)depth=closest[2]
    strand(nodes,leg?[.017,.019,.014,.011,.004]:[.014,.015,.012,.009,.003],
      s>0?aqua:blue,depth,s>0?.71:.50)
    glow(nodes[3],.063*u,s>0?'#35ceff4d':'#9764ff52')
  }
  const neck=span(p[3],p[4])
  const tip=p[4].map((x,i)=>x+(p[3][i]-x)*Math.min(.95,u*.111/Math.max(.001,neck)))
  strand([p[0],p[1],p[2],p[3],tip],[.017,.017,.021,.011,.008],
    ['#827cff','#36c7ff','#49f8ff','#b5ffff'],(p[0][2]+p[2][2])/2,.84)

  // A hollow, luminous ring with a dark core. Keep its silhouette circular
  // in every view and use the projected neck for the highlight direction.
  layers.push([p[4][2],()=>{
    const center=p[4],[x,y]=center,r=.112*u
    const arc=Math.atan2(p[3][1]-y,p[3][0]-x)+1.62
    const ring=circle(center,r)
    const paint=gradient([x-r*.48,y-r],[x+r*.48,y+r],['#dcffff','#5bffff','#04ccff','#6178ff'])
    glow(center,r*1.73,'#179efa8c')
    stroke(ring,paint,r*.48,.07)
    stroke(ring,paint,r*.29,.16)
    fill(ring,gradient([x-r,y-r],[x+r,y+r],['#154a71','#0b2245','#111c45']))
    stroke(ring,paint,r*.132)
    stroke(circle(center,r*.984,arc,arc+1.94),'#deffff',r*.051,.96)
    stroke(circle(center,r*.84,arc+2.56,arc+3.87),'#377fff',r*.035,.65)
  }])
  layers.sort((a,b)=>b[0]-a[0])
  for(const [,draw] of layers)draw()
  ctx.restore()
}
