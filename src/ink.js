// Screen-space calligraphy over a 3D pose. Keep seeds stable across time and scrubbing.
const {sin,cos,PI,hypot,abs,pow,min,max}=Math
const TAU=PI*2
const scaleFor=u=>u/200
const ink='#171b1c',paper='#f4f0e5',red='#cc3526'
const add=(p,u,a)=>[p[0]+u[0]*a,p[1]+u[1]*a]
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const tangent=(a,b)=>{
  const x=b[0]-a[0],y=b[1]-a[1],d=hypot(x,y)
  return d<.001?[0,1]:[x/d,y/d]
}
const normal=([x,y])=>[-y,x]
const shift=(p,x,y)=>[p[0]+x,p[1]+y]
function random(seed){
  let n=seed|0
  return ()=>((n=(Math.imul(n,1664525)+1013904223)|0)>>>0)/4294967296
}
function dot(ctx,p,rx,ry=rx,a=0){
  ctx.beginPath();ctx.ellipse(p[0],p[1],rx,ry,a,0,TAU);ctx.fill()
}
function fill(ctx,points,color){
  ctx.fillStyle=color;ctx.beginPath()
  for(const p of points)ctx.lineTo(p[0],p[1])
  ctx.closePath();ctx.fill()
}

// A quadratic stroke has independently ragged edges, stray bristles and short dry slivers.
function stroke(ctx,a,b,control,start,pressure,end,color,seed,detail=1){
  const width=max(start,pressure,end)
  const N=detail?31:12
  const randomAt=random(6753+seed*671)
  const points=[],widths=[],normals=[]
  for(let i=0;i<=N;i++){
    const t=i/N,L=mix(a,control,t),R=mix(control,b,t)
    const q=mix(L,R,t),n=normal(tangent(L,R))
    const r=.5*(start*(1-t)**2+pressure*2*t*(1-t)+end*t*t)
    points.push(q);widths.push(r);normals.push(n)
  }
  const path=(i,v)=>add(points[i],normals[i],widths[i]*v)
  const left=[],right=[]
  for(let i=0;i<=N;i++){
    left.push(path(i,1+detail*.12*randomAt()))
    right.push(path(i,-1-detail*.09*randomAt()))
  }
  fill(ctx,left.concat(right.reverse()),color)
  if(!detail)return
  ctx.save()
  for(let j=0;j<10;j++){
    const edge=(j%2?1:-1)*(.70+randomAt()*.65),w=.03+randomAt()*.081
    const u=Math.floor(randomAt()*N*.54),v=min(N,u+5+Math.floor(randomAt()*N*.7))
    const strip=[]
    for(let i=u;i<=v;i++)strip.push(path(i,edge+.1*sin(.22*i+j)))
    for(let i=v;i>=u;i--)strip.push(path(i,edge+.1*sin(.22*i+j)+w*sin(PI*(i-u)/(v-u))))
    ctx.globalAlpha=(.32+.55*randomAt())*detail
    fill(ctx,strip,color)
  }
  if(width>6){
    ctx.globalAlpha=.65*detail
    for(let j=0;j<5;j++){
      const u=Math.floor(randomAt()*.69*N),v=min(N,u+3+Math.floor(randomAt()*N*.38))
      const x=(j%2?1:-1)*(.56+randomAt()*.42)
      fill(ctx,[path(u,x),path((u+v)>>1,x+.024),path(v,x+.081),path((u+v)>>1,x+.147)],paper)
    }
  }
  ctx.restore()
}

function circleInk(ctx,p,r,color,grain=true){
  const pts=[]
  for(let j=0;j<100;j++){
    const a=j*TAU/100
    const v=r*(1+.015*cos(3*a)+.012*sin(a*4+1)+.006*cos(13*a)+.0065*sin(a*33))
    pts.push(shift(p,v*cos(a),v*sin(a)*1.03))
  }
  fill(ctx,pts,color)
  if(grain){
    for(const [start,end,hue,w] of [[1.12,4.6,color,.026],[2.55,4.2,'#706b605a',.035],[4.38,5.6,paper,.018],[1.65,3.46,'#edece253',.023]]){
      ctx.strokeStyle=hue;ctx.lineWidth=r*w;ctx.beginPath()
      ctx.arc(p[0],p[1],r*(hue===color?1.042:.935),start,end)
      ctx.stroke()
    }
  }
}

// The layered paper and stone washes are generated once per viewport, without network assets.
export function landscape(w,h,ratio){
  const image=document.createElement('canvas')
  image.width=Math.round(w*ratio);image.height=Math.round(h*ratio)
  const ctx=image.getContext('2d')
  ctx.scale(ratio,ratio)
  const rand=random(1991)
  const bg=ctx.createRadialGradient(w*.54,h*.47,0,w*.5,h*.45,.78*max(w,h))
  bg.addColorStop(0,'#faf7ed');bg.addColorStop(.72,'#eee9db');bg.addColorStop(1,'#dfd7c7')
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
  const S=min(w,h)
  const sun=[w*.747,h*.284],r=S*.069
  const scarlet=ctx.createLinearGradient(0,sun[1]-r,0,sun[1]+r)
  scarlet.addColorStop(0,'#dc4e35');scarlet.addColorStop(.72,'#e86446');scarlet.addColorStop(1,'#eb9974')
  circleInk(ctx,sun,r,scarlet,false)
  for(let i=0;i<5;i++){
    ctx.globalAlpha=.32+rand()*.48
    const q=shift(sun,r*(rand()-.5),r*(.48+i*.15))
    stroke(ctx,shift(q,-r*(.86+rand()*1.3),0),shift(q,r*(1.05+rand()*1.7),-2),q,.5,1+rand()*2,.4,paper,i,0)
  }
  ctx.globalAlpha=1
  // Broken peaks, not a repeating wallpaper. Leave room for the central silhouette.
  const banks=[
    [[0,.45],[.06,.40],[.13,.48],[.20,.45],[.33,.57],[.42,.55],[.60,.59],[.69,.52],[.81,.37],[.84,.39],[.92,.31],[1,.374]],
    [[0,.35],[.068,.48],[.105,.46],[.19,.56],[.25,.53],[.44,.68],[.65,.61],[.75,.59],[.85,.48],[.90,.50],[1,.39]],
    [[0,.55],[.045,.56],[.125,.63],[.2,.61],[.33,.70],[.6,.76],[.8,.66],[.89,.64],[.96,.545],[1,.525]]
  ]
  function ridge(a,b,noise,points){
    if(b[0]-a[0]<1.65){points.push(a);return}
    const m=mix(a,b,.5);m[1]+=noise*(rand()-.5)
    ridge(a,m,noise*.57,points);ridge(m,b,noise*.57,points)
  }
  banks.forEach((bank,k)=>{
    const pts=[]
    for(let i=1;i<bank.length;i++){
      const a=bank[i-1],b=bank[i]
      ridge([a[0]*w,a[1]*h],[b[0]*w,b[1]*h],h*.07,pts)
    }
    pts.push([w,bank.at(-1)[1]*h])
    const wash=ctx.createLinearGradient(0,h*(.345+k*.08),0,h*(.574+.109*k))
    wash.addColorStop(0,['#66727350','#374b5159','#21323953'][k])
    wash.addColorStop(1,'#97a29c00')
    fill(ctx,pts.concat([[w,h],[0,h]]),wash)
    for(let i=0;i<pts.length;i+=2){
      const p=pts[i],x=p[0]/w
      if(x>.30&&x<.69)continue
      ctx.globalAlpha=.008+rand()*.075
      const q=shift(p,(x>.6?-1:1)*rand()*S*.095,rand()*h*.13)
      stroke(ctx,p,q,shift(mix(p,q,.5),rand()*3,-rand()*3),rand()*4,5*rand(),.1,'#395358',i,0)
      if(k===2&&rand()<.58){
        const l=S*(.013+rand()*.052),top=shift(p,0,-l)
        ctx.globalAlpha=.10+rand()*.16
        fill(ctx,[top,shift(p,-.125*l,1),shift(p,.12*l,2)],'#273c3b')
        for(let j=0;j<3;j++){
          const end=shift(top,l*(rand()-.5)*.08,l*.25*(j+1))
          fill(ctx,[top,shift(end,-.15*l,0),shift(end,.15*l,0)],'#253635')
        }
      }
    }
    ctx.globalAlpha=1
  })
  for(const [x,y,size] of [[.172,.326,1.1],[.21,.294,.86],[.253,.32,.56],[.14,.372,.52],[.652,.197,.47],[.691,.183,.65]]){
    const a=x*w,b=y*h,l=size*S*.018
    const p=[a,b]
    stroke(ctx,p,[a-l,b-l*.44],[a-l*.48,b-l*.71],1.2,2.1,.15,'#50575a',6,0)
    stroke(ctx,p,[a+l,b-l*.33],[a+l*.31,b-l*.46],1.2,1.92,.2,'#50575a',8,0)
  }
  const pix=ctx.getImageData(0,0,image.width,image.height)
  for(let i=0;i<pix.data.length;i+=4){
    const noise=(rand()+rand()-1)*11
    for(let c=0;c<3;c++)pix.data[i+c]+=noise
  }
  ctx.putImageData(pix,0,0)
  ctx.fillStyle='#574a32'
  for(let i=0;i<w*h*.009;i++){
    ctx.globalAlpha=.035+rand()*.07
    dot(ctx,[rand()*w,rand()*h],.3+rand()*1.55,.16+rand()*.36,rand()*PI)
  }
  return image
}

function specks(ctx,p,r,seed,count,col,stretch=1){
  const rand=random(seed)
  ctx.save();ctx.fillStyle=col
  for(let i=0;i<count;i++){
    const a=rand()*TAU,d=r*pow(rand(),1.4)
    ctx.globalAlpha=.34+rand()*.63
    const w=r*(.004+pow(rand(),5)*.048)
    dot(ctx,shift(p,d*stretch*cos(a),d*sin(a)),w,.57*w,rand()*PI)
  }
  ctx.restore()
}

// Blend the shoulder and hip bars into the limbs. The joints remain in their original
// projected positions for editing. A single stroke may cross a joint without a cap.
function lerpKnot(a,b,c,q){
  const extent=hypot(c[0]-b[0],c[1]-b[1])
  return mix(b,a,q*min(1,extent/19))
}
function limb(ctx,p,i,unit,hue,leg){
  const [a,b,c,d]=p.slice(i,i+4)
  const base=leg?p[0]:p[2]
  const origin=lerpKnot(base,a,b,leg?.42:.19)
  const diag=hypot(a[0]-base[0],a[1]-base[1])/unit
  const linkTip=mix(origin,b,min(.24,diag*.84))
  const f=leg?1:.74
  const n=normal(tangent(a,b))
  const q=add(mix(a,b,.52),n,(i===5||i===13?-1:1)*unit*.018)
  const near=mix(base,origin,.70)
  stroke(ctx,base,near,mix(base,near,.53),unit*.089*f,unit*.085*f,unit*.067*f,hue,i+42)
  stroke(ctx,near,linkTip,origin,.069*unit*f,.081*unit*f,.074*unit*f,hue,i+48)
  stroke(ctx,linkTip,b,q,.077*unit*f,.099*unit*f,.037*unit*f,hue,i)
  ctx.fillStyle=hue
  dot(ctx,b,.023*unit*f)
  const m=normal(tangent(b,c))
  stroke(ctx,b,c,add(mix(b,c,.52),m,.012*unit),unit*.042*f,unit*.083*f,unit*.023*f,hue,i*8)
  ctx.fillStyle=hue
  dot(ctx,c,.015*unit*f)
  const end=add(d,tangent(c,d),unit*(leg?.032:.021))
  const bend=normal(tangent(c,d))
  if(bend[1]<0){bend[0]*=-1;bend[1]*=-1}
  const heel=add(c,tangent(c,d),-.006*unit)
  stroke(ctx,heel,end,add(mix(heel,d,.5),bend,.01*unit),unit*.034*f,unit*(leg?.087:.091)*f,.001*unit,hue,23+i)
  if(!leg){
    ctx.fillStyle=hue
    const u=tangent(c,d)
    const ang=Math.atan2(u[1],u[0])
    dot(ctx,mix(c,d,.77),unit*.037,unit*.021,ang)
    stroke(ctx,mix(c,d,.3),add(mix(c,d,.85),normal(u),unit*.031),add(mix(c,d,.68),normal(u),unit*.026),unit*.018,unit*.022,0,hue,33)
  }
}
export function drawInk(ctx,p,u,phase,pace,dir,ground){
  const [hip,spine,chest,neck,head]=p
  const legs=[13,17],arms=[5,9]
  const depth=i=>p[i][2]+p[i+1][2]+p[i+2][2]
  legs.sort((a,b)=>depth(b)-depth(a));arms.sort((a,b)=>depth(b)-depth(a))
  const radius=.128*u
  const wind=dir[0]
  const motion=Math.min(1,Math.abs(pace)*.37)
  const [x,y]=ground
  const side=wind<0?1:-1
  const floorY=y+.004*u
  ctx.save();ctx.translate(x,floorY);ctx.scale(side,1)
  // A dry horizontal sweep fades towards the outer edges of the paper.
  const scatter=random(288)
  for(let j=0;j<19;j++){
    const h=(scatter()-.5)*.07*u
    const z=(scatter()-.5)*.19*u
    const l=.26+scatter()*.46
    const r=.26+scatter()*.73
    const alpha=pow(scatter(),2)*.58
    ctx.globalAlpha=alpha
    stroke(ctx,[-l*u,h],[r*u,h+z*.08],[z,h*.2],.002*u,(.013+.027*scatter())*u,.001*u,'#343536',j,0)
  }
  ctx.globalAlpha=1
  specks(ctx,[.51*u,0],.125*u,214,61,ink,3.1)
  specks(ctx,[-.32*u,0],.079*u,441,17,ink,2.48)
  ctx.restore()
  for(const foot of [16,20]){
    const [x,y]=p[foot],k=1-min(1,abs(y-floorY)/(.23*u))
    if(k<.1)continue
    const from=shift([x,y],wind*-.046*u,.019*u)
    ctx.save()
    ctx.globalAlpha=.76*k
    stroke(ctx,shift(from,-.17*u,.002*u),shift(from,.12*u,.003*u),from,0,.027*u,0,ink,14,0)
    ctx.restore()
  }
  const draw=(i,h,l)=>limb(ctx,p,i,u,h,l)
  draw(legs[0],'#343936',true);draw(arms[0],'#383c39',false)
  const s=normal(tangent(hip,chest))
  const control=add(spine,s,wind*u*.044)
  stroke(ctx,hip,chest,control,.081*u,.057*u,.116*u,ink,26)
  ctx.fillStyle=ink;dot(ctx,hip,.045*u);dot(ctx,chest,.053*u)
  stroke(ctx,chest,neck,mix(chest,neck,.4),.105*u,.082*u,.044*u,ink,36)
  stroke(ctx,neck,head,mix(neck,head,.5),.044*u,.06*u,.075*u,ink,37)
  draw(legs[1],ink,true)
  draw(arms[1],ink,false)
  specks(ctx,p[legs[1]+1],.083*u,473,15,ink)
  specks(ctx,p[arms[1]+1],.062*u,349,12,ink)
  // Short dry strokes along the trailing side of the back.
  stroke(ctx,add(hip,s,-.04*u),add(chest,s,-.047*u),add(control,s,-.057*u),.007*u,.012*u,.002*u,'#232a2a',142)
  const tilt=Math.atan2(neck[0]-head[0],neck[1]-head[1])*.57
  ctx.save()
  ctx.translate(head[0],head[1]);ctx.rotate(-tilt)
  const lean=wind-.29*max(0,1-abs(wind)*1.88)
  const start=-.73*radius*lean
  const length=.5+.46*motion
  // Tails are time-periodic, so exporting or seeking never leaves a stale simulation.
  for(let j=0;j<2;j++){
    const pts=[]
    const s=j===0?1:.73
    for(let k=0;k<=42;k++){
      const t=k/42
      const flutter=sin(phase*2-6*t+j*.56)*(.052+.024*motion)*t+sin(phase-11*t)*.018*t
      const dx=-lean*length*(.83+.17*abs(wind))*s*t-.055*t
      const drop=pow(t,1.45)*(.25-.21*motion+j*.097)
      pts.push([start+u*dx,radius*(-.22+j*.04)+u*(flutter+drop-.035*sin(t*PI))])
    }
    const col=j?'#a62a20':red
    const l=[],r=[]
    for(let k=0;k<pts.length;k++){
      const f=k/42,n=normal(tangent(pts[max(0,k-1)],pts[min(42,k+1)]))
      const w=u*((j?.012:.021)+.009*sin(PI*f))*(1-pow(f,3.5))
      l.push(add(pts[k],n,w));r.push(add(pts[k],n,-w*(1+.18*cos(32*f))))
    }
    fill(ctx,l.concat(r.slice().reverse()),col)
    const end=pts.at(-1)
    stroke(ctx,l[9],l[30],l[18],.65*scaleFor(u),1.2*scaleFor(u),0,'#f4814e8a',j,0)
    for(let a=0;a<4;a++){
      const path=r.slice(27)
      ctx.lineWidth=.63*scaleFor(u)
      ctx.strokeStyle=col
      ctx.beginPath()
      for(let h=0;h<path.length;h++){
        const pt=path[h];ctx.lineTo(pt[0]-h*wind*.41*a*scaleFor(u),pt[1]+sin(h*.32+a)*h*.105*scaleFor(u))
      }
      ctx.stroke()
    }
    stroke(ctx,pts[30],shift(end,-.052*wind*u,-.009*u),pts[36],.011*u,.013*u,0,col,93)
  }
  circleInk(ctx,[0,0],radius,ink)
  // An interrupted crescent of exposed paper on the rough edge of the ink.
  ctx.strokeStyle='#f5f1e263';ctx.lineWidth=radius*.021;ctx.beginPath()
  ctx.arc(0,0,radius*.905,3.49,4.61);ctx.stroke()
  specks(ctx,[-.91*radius*wind,-.12*radius],.62*radius,41,14,ink)
  stroke(ctx,[-radius*.998,-radius*.22],[radius*.99,-radius*.095],[0,-radius*.005],radius*.25,radius*.32,radius*.184,red,391)
  if(dir[1]>-.31){
    const side=wind<0?-1:1
    ctx.scale(side,1)
    const x=radius*(.42+.39*abs(wind))
    stroke(ctx,[x-radius*.40,radius*.164],[x+radius*.105,.014*radius],[x-.011*radius,radius*.14],radius*.044,radius*.167,.008*radius,paper,34,0)
    if(abs(wind)<.46){
      const f=1-abs(wind)/.46
      stroke(ctx,[-.04*radius,radius*.16],[-radius*.55*f,.019*radius],[-radius*.21*f,radius*.148],radius*.03*f,radius*.154*f,.008*radius,paper,37,0)
    }
  }
  ctx.restore()
}
