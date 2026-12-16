import {drawInk,landscape} from './ink.js'
import {drawNeon} from './neon.js'
import {rig} from './motion.js'

const tau=Math.PI*2
const lerp=(a,b,t)=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t]

function round(ctx,p,r,color,h=r){
  ctx.beginPath()
  ctx.ellipse(p[0],p[1],r,h,0,0,tau);ctx.fillStyle=color;ctx.fill()
}
function path(ctx,coords,width,color){
  ctx.lineWidth=width;ctx.beginPath()
  for(const [x,y] of coords)ctx.lineTo(x,y)
  ctx.strokeStyle=color;ctx.stroke()
}
function chalk(ctx,p,u,dir,phase){
  const white='#fffcf6',far='#becbd8',yellow='#ffc24f'
  ctx.lineJoin=ctx.lineCap='round'
  function limb(i,col){
    const leg=i>12,base=p[leg?0:2]
    const [shoulder,bend,end,tip]=p.slice(i,i+4)
    ctx.beginPath();ctx.moveTo(...base.slice(0,2))
    const first=lerp(base,shoulder,.58),elbow=lerp(bend,end,.14)
    ctx.lineTo(...first);ctx.quadraticCurveTo(...shoulder.slice(0,2),...lerp(shoulder,bend,.34))
    ctx.lineTo(...lerp(shoulder,bend,.88));ctx.quadraticCurveTo(...bend.slice(0,2),...elbow)
    ctx.lineTo(...end.slice(0,2))
    ctx.strokeStyle=col;ctx.lineWidth=u*(leg?.061:.048);ctx.stroke()
    path(ctx,[end,tip],u*(leg?.068:.058),col)
    if(!leg)round(ctx,tip,u*.034,col)
  }
  const sorted=(a,b)=>p[a][2]+p[a+1][2]>p[b][2]+p[b+1][2]?[a,b]:[b,a]
  const [a,b]=sorted(5,9),[l,r]=sorted(13,17)
  limb(a,far);limb(l,far)
  path(ctx,[p[0],p[1],p[2],p[3],p[4]],u*.064,white)
  limb(b,white);limb(r,white)
  const [x,y]=p[4]
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(p[4][0]-p[3][0],p[3][1]-p[4][1])*.58)
  const radius=u*.137
  ctx.scale(radius,radius)
  round(ctx,[0,0],1,white,1.032)
  const [turn,front]=dir
  for(const s of [-1,1]){
    const x=.74*turn+s*.27*front
    if(front+s*-turn*.37>-.09)round(ctx,[x,-.032],.089,'#172233',.17)
  }
  ctx.translate(-.23,-1.09+.055*Math.sin(phase))
  ctx.rotate(-.23)
  ctx.beginPath()
  for(const [x,y] of [[-.44,0],[-.58,-.57],[-.23,-.36],[0,-.74],[.22,-.36],[.55,-.57],[.44,0]])ctx.lineTo(x,y)
  ctx.closePath()
  ctx.fillStyle=yellow;ctx.fill()
  for(const [x,y] of [[-.58,-.57],[0,-.74],[.55,-.57]])round(ctx,[x,y],.066,yellow)
  path(ctx,[[-.38,-.134],[.38,-.134]],.056,'#dd852e')
  ctx.restore()
}

function grid(ctx,display,light,moved){
  const {w,h}=display
  ctx.save()
  ctx.globalAlpha=light?.52:1
  const g=ctx.createRadialGradient(w*.5,h*.76,0,w*.5,h*.76,w*.65)
  g.addColorStop(0,light?'#54493747':'#8bbdd443')
  g.addColorStop(1,'#68828a00')
  ctx.strokeStyle=g
  ctx.lineWidth=.75
  ctx.beginPath()
  for(let i=-13;i<=13;i++){
    const d=i*.44,ground=d-(moved%.44)
    for(const endpoints of [[[d,0,-6],[d,0,6]],[[-6,0,ground],[6,0,ground]]]){
      const [a,b]=endpoints.map(x=>display.screen(x))
      ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])
    }
  }
  ctx.stroke();ctx.restore()
}

function shadows(ctx,s,pose,u){
  for(const j of [0,15,19]){
    const [x,y,z]=pose[j],p=s.screen([x,0,z])
    ctx.save()
    ctx.translate(p[0],p[1])
    ctx.scale(u*(j?.28:.83),u*(j?.05:.19))
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'#040815c9');g.addColorStop(1,'#080c1600')
    ctx.globalAlpha=j?Math.max(0,1-y*3.5):.61
    round(ctx,[0,0],1,g)
    ctx.restore()
  }
}
function skeleton(ctx,p,u,hue){
  ctx.lineCap=ctx.lineJoin='round'
  const color=i=>hue||(i<5?'#e0ecf2':rig.names[i].endsWith('L')?'#32eac6':'#ff7748')
  for(let i=1;i<p.length;i++)path(ctx,[p[rig.parents[i]],p[i]],u*.024,color(i))
  p.forEach((q,i)=>round(ctx,q,u*(i===4?.095:.033),color(i)))
}

export const skins=[
  ['ink','水墨','朱砂 · 水墨'],
  ['chalk','极简','小王冠 · 极简'],
  ['neon','霓虹','极光 · 霓虹'],
  ['robot','机甲','夜隼 · 机甲'],
  ['bones','骨架','纯骨架'],
  ['unitree','G1','宇树 G1 风格'],
  ['optimus','Tesla','Optimus Gen 2'],
  ['anatomy','男骨','男性骨骼'],
  ['anatomy-female','女骨','女性骨骼']
]

export function drawStick(ctx,skin,p,u,t,pace,dir,ground){
  if(skin==='ink')drawInk(ctx,p,u,t,pace,dir,ground)
  else if(skin==='chalk')chalk(ctx,p,u,dir,t)
  else if(skin==='neon')drawNeon(ctx,p,u,t,pace)
  else skeleton(ctx,p,u)
}
export function drawFlat(s,pose,ghosts,selected,moved,phase,pace){
  const {ctx,w,h,skin,ratio}=s
  const project=p=>s.screen(p)
  const px=pose.map(project)
  const u=h/(s.camera.top-s.camera.bottom)
  const light=skin==='ink'
  ctx.save()
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,w,h)
  if(light){
    if(!s.paper)s.paper=landscape(w,h,ratio)
    ctx.drawImage(s.paper,0,0,w,h)
  }
  if(s.grid.visible)grid(ctx,s,light,moved)
  if(!light)shadows(ctx,s,pose,u)
  for(let i=ghosts.length-1;i>=0;i--){
    const [q,off]=ghosts[i]
    const trail=q.map(([x,y,z])=>project([x,y,z+off]))
    ctx.save();ctx.globalAlpha=i?.105:.20
    const color=light?'#383e42':'#a6ddee'
    if(skin==='bones')skeleton(ctx,trail,u,color)
    else{
      ctx.lineCap=ctx.lineJoin='round'
      const width=u*(skin==='neon'?.024:.044)
      for(const chain of [[0,1,2,3,4],[2,5,6,7,8],[2,9,10,11,12],[0,13,14,15,16],[0,17,18,19,20]]){
        path(ctx,chain.map(j=>trail[j]),width,color)
      }
      round(ctx,trail[4],u*.12,color)
    }
    ctx.restore()
  }
  const ground=project([pose[0][0],0,pose[0][2]])
  drawStick(ctx,skin,px,u,phase,pace,s.heading,ground)
  if(selected>=0){
    const col=light?'#c72816':'#ffdf74'
    ctx.strokeStyle=col;ctx.lineWidth=2
    ctx.beginPath()
    ctx.arc(px[selected][0],px[selected][1],Math.max(11,u*(selected===4?.17:.067)),0,tau);ctx.stroke()
    round(ctx,px[selected],4,col)
    round(ctx,px[selected],2,'#fff')
  }
  ctx.restore()
}
