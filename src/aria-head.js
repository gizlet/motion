// Aria's head uses millimetres. The face and the cosmetic lines share the
// same curved surface, so the expression reads from oblique views as well.
import * as T from 'three'
import {builder,paint} from './form.js'

const {sin,cos,exp,sqrt,PI,abs,min,max}=Math
const vector=([x,y,z])=>new T.Vector3(x,y,z)
const mix=(a,b,t)=>a+(b-a)*t
const ease=t=>t*t*(3-2*t)
const bell=(x,s)=>exp(-((x/s)**2))
const tint=(c,e=.18)=>paint(c,.8,0,e)

function geometry(p,f){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(f)
  g.computeVertexNormals()
  return g
}
function grid(nx,ny,point,wrap=false,reverse=false){
  const p=[],f=[],w=wrap?nx:nx+1
  for(let i=0;i<=ny;i++)for(let j=0;j<w;j++){
    p.push(...point(j/nx,i/ny))
    if(i&&j<nx){
      const a=(i-1)*w+j,b=(i-1)*w+(j+1)%w
      if(reverse)f.push(a,b+w,b,a,a+w,b+w)
      else f.push(a,b,b+w,a,b+w,a+w)
    }
  }
  return geometry(p,f)
}

// A cubic section through the temples, cheekbones, lips and chin. Each row
// specifies height, breadth, front plane and back of the cranium.
const skull=[
  [-126,.05,70,69.9],[-124,11,79,59],[-118,24,86,42],[-104,41,94,17],
  [-89,58,101,-9],[-72,75,106,-49],[-51,93,110,-83],[-28,106,111,-106],
  [0,113,113,-118],[29,115,113,-122],[64,110,103,-119],[97,99,88,-109],
  [123,77,64,-88],[144,41,33,-52],[151,.1,-7,-7.2],
]
function bounds(y){
  let i=0
  while(i<skull.length-2&&y>skull[i+1][0])i++
  const a=skull[max(0,i-1)],b=skull[i],c=skull[i+1],d=skull[min(i+2,skull.length-1)]
  const h=c[0]-b[0],t=max(0,min(1,(y-b[0])/h))
  return [1,2,3].map(j=>mix(b[j],c[j],ease(t))+h*t*(1-t)*
    ((1-t)*(c[j]-a[j])/(c[0]-a[0])-t*(d[j]-b[j])/(d[0]-b[0])))
}
function surface(x,y,profile=bounds(y)){
  const [w,f,b]=profile
  const u=min(1,abs(x/w)), power=2+.45*bell(y+13,69)
  let z=(f+b)/2+(f-b)/2*sqrt(max(0,1-u**power))
  z+=4.2*bell(abs(x)-66,27)*bell(y+43,22)+3.8*bell(abs(x)-54,27)*bell(y+15,19)
  z+=11.2*bell(x,8.3)*bell(y+50,10.8)+8.2*bell(x,10.1)*bell(y+27,28)
  z+=3.1*bell(x,27)*bell(y+77,9)+1.3*bell(x,19)*bell(y+89,3.4)
  return z
}

export function ariaHead(root,mat){
  Object.assign(mat,{
    headInk:tint(0x1c1027,.07),headLine:tint(0x572345),
    headRose:tint(0xff9399,.32),headBlush:tint(0xffb8b5,.35),
    headMouth:tint(0x8d294a),headLip:tint(0xfc6976),headNose:tint(0xe38a81),
    headWhite:tint(0xfff6eb,.61),headShadow:tint(0xc6b6de,.34),
    headIris:tint(0x43307e,.24),headBlue:tint(0x5752d0,.38),
    headAzure:tint(0x73c9ff,.72),headFlash:tint(0xfffbec,1.6),
    headDeep:tint(0x3e2e68),headIndigo:tint(0x524488),
    headViolet:paint(0x7561bb,.57,.02,.23),headPeri:paint(0x9b86ec,.56,.02,.19),
    headLilac:paint(0xc5b6ff,.55,.02,.22),headPearl:tint(0xffecff,.45),
    headCandy:paint(0xff5879,.44,.08,.22),headGold:paint(0xffc56b,.37,.46,.18),
  })
  const make=builder(root,mat)
  return make(({put,ball,tube,rod})=>{
    put('skin',grid(86,66,(u,v)=>{
      const y=-126+277*v,profile=bounds(y),[w,f,b]=profile,a=2*PI*u,x=w*sin(a)
      const z=cos(a)>=0?surface(x,y,profile):(f+b)/2+(f-b)/2*cos(a)
      return [x,y,z]
    },true))
    // Face details are small curved shells. Drawing toward +X and then +Y
    // gives outward winding, reversed explicitly on the opposite cheek.
    function ribbon(m,side,a,b,bottom,top,offset,depth=surface,n=20,k=2){
      put(m,grid(n,k,(u,v)=>{
        const x=mix(a,b,u),y=mix(bottom(u,x),top(u,x),v)
        return [x*side,y,depth(x,y)+offset*.47]
      },false,side<0))
    }
    function disc(m,x,y,w,h,depth,z,tilt=0){
      const ring=(u,v)=>{
        const r=.001+.999*v,a=PI*2*u
        const xx=x+cos(a)*w*r,yy=y+sin(a)*h*r+tilt*(xx-x)
        return [xx,yy,depth(xx,yy)+z*.47]
      }
      put(m,grid(16,2,ring,true,true))
    }
    for(const sign of [-1,1]){
      // Inner canthus to outer corner. The two arcs have different peaks,
      // leaving an open crescent of white on both sides of the iris.
      const eye=(x,y)=>surface(x,y)+.71+.7*bell(abs(x)-54,30)*bell(y+9,15)
      const arc=t=>max(.001,sin(t*PI))**.82
      const above=t=>mix(-15,-4,t)+(15.3+2.5*t)*arc(t)
      const below=t=>mix(-15,-4,t)-(10.5+3.75*t)*arc(t)
      const at=x=>max(0,min(1,(x-21)/63))
      const upper=(_,x)=>above(at(x)),lower=(_,x)=>below(at(x))
      ribbon('headBlush',sign,23,84,upper,(t,x)=>upper(t,x)+8.4*arc(t),1.04,surface,30,3)
      ribbon('headWhite',sign,21,84,lower,upper,0,eye,32,7)
      ribbon('headShadow',sign,21,84,(t,x)=>upper(t,x)-5.1*arc(t),upper,.49,eye,32)
      const iris=(m,cx,cy,w,h,offset)=>{
        const lim=t=>sqrt(max(.001,1-(2*t-1)**2))*h
        const top=(t,x)=>min(cy+lim(t),upper(t,x)+.45)
        const bottom=(t,x)=>min(top(t,x)-.01,max(cy-lim(t),lower(t,x)+.27))
        ribbon(m,sign,cx-w,cx+w,bottom,top,offset,eye,25,5)
      }
      iris('headInk',50.5,-6.6,16.6,16.9,.89)
      iris('headIris',50.5,-6.6,14.92,15.42,1.32)
      iris('headBlue',50.5,-10.8,13.96,10.8,1.7)
      iris('headAzure',50.5,-15.6,11.36,5.1,2.08)
      iris('headIris',50.5,-9.2,9.91,8.7,2.49)
      iris('headInk',50.5,-5.8,6.26,9.4,2.93)
      const shine=(m,x,y,w,h)=>disc(m,sign*50.5+x,y,w,h,eye,3.55)
      shine('headFlash',-7.8,-1.45,3.47,3.18)
      shine('headFlash',7.5,-15.1,1.82,1.67)
      shine('headWhite',1,-19.8,2.51,.59)
      shine('headBlue',-.38,-14.4,3.26,.96)
      shine('headWhite',-10,-12.5,.84,.78)
      shine('headGold',7.58,-4.74,.87,2.52)
      shine('headWhite',7.58,-4.74,2.07,.63)
      const lash=t=>max(.004,sin(PI*t))**.57
      ribbon('headInk',sign,21,84,t=>above(t)-(.59+1.85*t)*lash(t)-1.53*t,
        t=>above(t)+(1.44+1.76*t)*lash(t)+1.01*t,4.32,eye,32)
      ribbon('headInk',sign,69,93.5,t=>mix(1,3.3,t)-7.62*arc(t),
        t=>mix(7,3.35,t)-4.68*arc(t),4.72,eye,15)
      ribbon('headInk',sign,78,90.2,t=>mix(-8.6,-.5,t)-1.02*arc(t),
        t=>mix(-2,-.45,t)+.27*arc(t),4.88,eye,15)
      ribbon('headInk',sign,76,86.6,t=>mix(-1.1,8,t)-1.6*arc(t),t=>mix(2.9,8.08,t)-1.12*arc(t),4.97,eye,9)
      ribbon('headInk',sign,70,76.9,t=>mix(3.9,9.68,t),t=>mix(6,9.69,t)+.36*arc(t),5.12,eye,9)
      ribbon('headLine',sign,30,84,(t,x)=>below(at(x))-.68*arc(t)-1.08*t*t,
        (t,x)=>below(at(x))+.06*arc(t)+1.49*t*t*t,3.85,eye,25)
      ribbon('headNose',sign,31,74,(t,x)=>upper(t,x)+7.7,(t,x)=>upper(t,x)+7.75+.9*arc(t),1.43)
      const brow=t=>22.4+6.8*sin(PI*t*.96)-2.25*t
      ribbon('headLine',sign,22,84,t=>brow(t)-2.21*arc(t),t=>brow(t)+1.27*arc(t)+1.34*(1-t),1.3)
      // A small beauty mark echoes the off-centre star.
      if(sign===1)disc('headLine',69,-28.1,1.17,1.15,surface,1.18)
      ball('skin',sign*108,-29,-.8,15,26,13)
      ball('headBlush',sign*117,-29,5.2,7.5,15,9)
    }
    disc('headWhite',-1.1,-49,1.37,1.21,surface,.97)
    disc('headNose',1.75,-54.4,2.25,.5,surface,1.42,.33)
    // Taper at the corners of the mouth, with a quiet cupid's bow.
    const smile=t=>-73.19-4.86*sin(PI*t)+1.36*t+.44*cos(PI*4*t)*sin(PI*t)
    const plump=t=>max(0,sin(PI*t))
    ribbon('headRose',1,-24.7,24.7,t=>smile(t)-5.8*plump(t)**1.7-.05,
      t=>smile(t)+3.03*plump(t)**1.3,1.03,surface,36,4)
    ribbon('headLip',1,-24.7,24.7,t=>smile(t)-2.42*plump(t)**1.8-.1,
      t=>smile(t)+(3.4-2.3*bell(t-.5,.113))*plump(t)**1.7,1.59,surface,33,4)
    ribbon('headMouth',1,-24.7,24.7,t=>smile(t)-1.24*plump(t)**.62-.11,
      t=>smile(t)+.58*plump(t)**.62+.02,2.08,surface,32,2)
    disc('headWhite',-2.9,-81.1,4.2,.81,surface,2.68)
    // Each lock has a rounded back and a convex ribbon face. Its glints use
    // the identical parametric frame, and taper to a point with the strand.
    function lock(material,points,out,thickness=.46,streaks=[]){
      const spline=new T.CatmullRomCurve3(points.map(vector),false,'catmullrom',.43)
      const V=vector(out)
      const at=(t,phi,offset=0)=>{
        const p=spline.getPoint(t),d=spline.getTangent(t)
        const x=new T.Vector3().crossVectors(V,d).normalize()
        const y=new T.Vector3().crossVectors(d,x).normalize()
        const f=t*(points.length-1),i=min(points.length-2,Math.floor(f)),u=f-i
        const [a,b,c,e]=[-1,0,1,2].map(j=>points[max(0,min(points.length-1,i+j))][3])
        const r=max(.05,b+.5*u*(c-a+u*(2*a-5*b+4*c-e+u*(3*b-a-3*c+e))))
        const ridge=.97+.03*cos(5*phi+1.1*t)
        return p.addScaledVector(x,r*cos(phi)).addScaledVector(y,(thickness*r*ridge+offset)*sin(phi)).toArray()
      }
      const rows=3*(points.length-1)
      put(material,grid(10,rows,(u,t)=>at(t,2*PI*u),true))
      for(const [m,start,end,pos,w,drift=0] of streaks){
        const detail=max(8,Math.ceil((end-start)*rows*1.45))
        put(m,grid(2,detail,(u,v)=>at(mix(start,end,v),pos+drift*v+w*(u-.5)*max(.025,sin(PI*v)**.64),.89)))
      }
    }
    const violet='headViolet',indigo='headIndigo',deep='headDeep',peri='headPeri'
    const light='headLilac',pearl='headPearl'
    const dome=(a,b)=>[134*sin(a)*sin(b),13+153*cos(b),-8+146*cos(a)*sin(b)]
    put(indigo,grid(56,24,(u,t)=>{
      const a=u*PI*2
      const boundary=1.01+1.57*ease(max(0,min(1,(min(a,2*PI-a)-.49)/1.21)))
      return dome(a,.001+(1-t)*boundary)
    },true))
    // Shadow mass inside the bob, cut away at the cheeks.
    put(deep,grid(38,14,(u,v)=>{
      const a=mix(1.18,PI*2-1.18,u),q=sin(PI*v)
      return [(99+29*v+14*q)*sin(a),mix(-189+28*cos(3*a),83,v),-5+(114+22*v+12*q)*cos(a)]
    }))
    for(let j=0;j<12;j++){
      const a=1.3+(PI*2-2.6)*j/11,x=sin(a),z=cos(a)
      const p=(b,w)=>[...dome(a,b),w]
      const sweep=7*sin(j*3.51),tip=-195+17*sin(j*2.72)-8*x
      const glint=[[violet,.44,.965,1.97,.33,-.15]]
      if(j%3!==1)glint.push([peri,.29,.66,.95,.18,.32])
      lock(indigo,[p(.31,8),p(.89,28),[125*x,57,137*z-8,37],
        [136*x,-14,146*z-8,37],[137*x,-92,142*z-15,32],
        [113*x+sweep,tip+16,108*z-17,16],[94*x+sweep*2,tip,91*z-22,.08]],
        [x,.43,z],.64,glint)
    }
    // The outer layer climbs over the crown, then turns out at the ends.
    for(let j=0;j<14;j++){
      const a=1.34+(PI*2-2.68)*j/13,x=sin(a),z=cos(a)
      const p=(k,r)=>[...dome(a,k),r]
      const rise=sin(j*2.57)
      const w=11*rise,tip=-165+17*rise-6*cos(a)-9*x
      const streaks=[
        [peri,.06,.93,1.07,.68+.29*rise,.46],
        [light,.13+.06*rise,.41+.04*x,1.16,.46-.22*rise,.53],
        [light,.59-.11*rise,.97,1.89,.14,.12],
      ]
      if(j%3!==1)streaks.push([pearl,.217+.06*rise,.315+.052*rise,1.31,.22,-.07])
      lock(j%3===0?indigo:violet,[[-21+22*x,163,26*z+1,9],p(.54,16),p(.94,26),
        [130*x+14,81,139*z-9,34],[143*x+w+13,8,156*z-10,34],
        [144*x+w-9,-66,154*z-11,31],[148*x+w+6,-117,150*z-16,24],[154*x+w+11,tip,147*z-24,14],[158*x+w*2+12,tip-17,146*z-32,.08]],
        [x,.92,z],.462,streaks)
    }
    // Separate wave crests break the meridians across the back.
    for(let i=0;i<5;i++){
      const shift=[-114,-66,-15,46,111][i]
      const bulge=(u,y,depth,width)=>{
        const a=(u+shift)*.0069
        return [sin(a)*depth,y,-cos(a)*depth-9,width]
      }
      const q=cos(i*1.94),sweep=[23,6,-16,12,32][i]
      const path=[bulge(-12,145,67,4),bulge(13,109,122,16),
        bulge(24+10*q,52+14*q,155,20),bulge(6+sweep*.49,-6+7*q,161+6*q,18+6*q),
        bulge(-12,-49+17*q,162+6*q,17),bulge(-14+sweep,-95+25*q,165+4*q,15),
        bulge(12+sweep,-128+21*q,168,11),bulge(23+sweep*1.6,-153+26*q,176,.06)]
      lock(i%2?indigo:violet,path,[sin(shift*.0069),.5,-cos(shift*.0069)],.39,
        [[peri,.11,.87,1.61,.62,-.19],[light,.21,.45+.045*q,1.18,.38,.39],
        [pearl,.29,.37+.04*q,1.42,.18,.07],[light,.49,.97,.94,.23,.27]])
    }
    // Swept fringe. The side part and contrasting tips keep both eyes open.
    const fringe=(points,shade=violet,dir=1)=>{
      lock(shade,points,[dir*.36,.84,1],.43,[
        [peri,.05,.94,1.25,1.19,.32],[light,.23,.6,1.23,.92,.18],
        [pearl,.33,.45,1.51,.38,.33],[light,.62,.96,2.04,.41,-.3]])
    }
    fringe([[-30,162,19,4],[-72,139,63,21],[-109,100,68,31],[-129,63,63,31],
      [-137,24,47,25],[-137,-31,57,17],[-144,-69,56,.1]],indigo,-1)
    fringe([[-30,164,26,4],[-50,151,65,17],[-79,119,96,27],[-106,77,91,29],
      [-107,38,84,20],[-101,2,82,13],[-92,-25,88,.05]],violet,-1)
    fringe([[-30,161,20,6],[-32,141,81,19],[-49,108,112,28],[-72,80,119,28],
      [-105,60,101,21],[-131,62,85,10],[-147,76,77,.12]],violet,-1)
    fringe([[-28,165,22,8],[-33,146,83,22],[-29,116,118,27],[-42,78,130,25],
      [-64,54,124,16],[-95,45,107,9],[-108,48,102,.1]],violet,-1)
    fringe([[-33,164,32,7],[35,160,60,23],[86,138,75,33],[126,95,65,38],
      [146,41,51,29],[148,-15,37,13],[162,-50,34,.1]])
    fringe([[-34,165,26,8],[18,164,68,24],[71,137,96,34],[107,96,99,35],
      [111,55,82,29],[114,11,81,22],[117,-31,78,12],[105,-81,67,.1]])
    fringe([[-30,167,25,6],[7,164,72,21],[54,141,111,35],[88,101,114,32],
      [93,65,105,21],[106,19,87,.1]])
    fringe([[-33,165,33,7],[-1,152,93,25],[29,115,130,34],[59,83,130,30],
      [84,64,106,20],[103,38,83,.1]])
    fringe([[-31,164,44,4],[-19,140,109,21],[-1,100,133,32],[33,70,136,26],
      [61,53,119,16],[81,33,104,.06]])
    fringe([[-31,164,36,5],[-30,144,94,14],[-23,105,135,22],
      [0,73,149,18],[7,45,139,14],[-3,22,127,7],[-19,8,118,.07]])
    lock(peri,[[-19,98,145,5],[7,66,151,6],[20,39,134,4],[30,27,121,.05]],[0,.3,1],.34)
    for(const s of [-1,1]){
      const out=[s,.33,.68]
      const pts=(x,y,z,w)=>[x*s,y,z,w]
      const end=s>0?-185:-160
      lock(violet,[pts(107,105,69,12),pts(131,65,75,26),pts(141,27,59,24),
        pts(136,-25,41,17),pts(134,-88,40,20),pts(153,-126,48,17),pts(176,-135,54,9),pts(190,-128,61,.1)],out,.56,
        [[peri,.22,.91,1.45,.65],[light,.46,.95,1.6,.20],[pearl,.52,.72,1.43,.18]])
      lock(indigo,[pts(99,87,87,5),pts(117,40,75,24),pts(120,-15,65,21),pts(124,-74,53,24),
        pts(145,end+25,52,24),pts(127,end,82,17),pts(107,end-19,79,.1)],out,.7,[[violet,.07,.95,1.5,.95],[peri,.48,.95,1.9,.21]])
      lock(violet,[pts(105,78,100,7),pts(111,37,91,18),pts(110,-12,79,15),pts(96,-67,88,16),pts(114,-118,87,18),pts(105,end+12,107,12),pts(76,end-3,114,5),pts(67,end+3,110,.05)],out,.62,[[peri,.19,.90,1.43,.49],[light,.4,.97,1.17,.21]])
      lock(light,[pts(103,34,94,2.9),pts(99,12,85,3.9),pts(101,-34,86,3.6),
        pts(91,-70,103,4.1),pts(107,-122,106,3.7),pts(86,end+16,106,.05)],out,.47)
      // Gold-rimmed in-ear monitors and hanging prism earrings.
      const disc=(m,x,r,w)=>rod(m,[s*x,-26,42],[s*(x+w),-26,42],r,r,24)
      disc(deep,113,31,38)
      disc('headGold',150,29,7)
      disc(indigo,156,24,5)
      disc('headCandy',160,17,4)
      disc(deep,163,12,3)
      put('headGold',new T.OctahedronGeometry(1).scale(4,11,7),166*s,-26,42)
      tube('headGold',[[149*s,-46,50],[151*s,-66,72],[140*s,-86,75]],1.8,8)
      ball('headGold',140*s,-86,75,5)
      put('headCandy',new T.OctahedronGeometry(1).scale(6,13,6),140*s,-103,75)
    }
    tube('headInk',[[-160,-26,49],[-161,-46,72],[-127,-75,102],[-89,-87,116],[-61,-89,126]],3.2,30,9)
    ball('headInk',-57,-89,126,13,8,8,[0,0,-.13])
    ball('headGold',-66,-88,126,4,8.3,8.3,[0,0,-.13])
    ball('headCandy',-54,-89,133,4,2.8,2.1)
    function star(m,x,y,z,size,angle,depth){
      const shape=new T.Shape()
      for(let i=0;i<10;i++){
        const a=PI*.5+i*PI/5,r=(i%2 ? .49 : 1)*size
        const p=[r*cos(a),r*sin(a)]
        if(i)shape.lineTo(...p)
        else shape.moveTo(...p)
      }
      shape.closePath()
      put(m,new T.ExtrudeGeometry(shape,{depth,bevelThickness:1,bevelSize:1,bevelSegments:2}),x,y,z,[-.27,.72,angle])
    }
    tube('headGold',[[79,85,137],[101,67,126],[123,54,105]],2.7)
    tube('headCandy',[[85,89,137],[104,76,125],[124,61,106]],3.1)
    star('headGold',100,74,124,23,.28,5)
    star('headCandy',104,75,129,15,.28,3)
    star('headWhite',106,76,132,7,.28,1)
    star('headGold',128,53,106,11,-.34,3)
    // Floating front locks, narrow colour breaks and glints on the fringe.
    const wisps=[
      [[-37,163,48,4],[-37,137,109,8],[-57,93,137,8],[-87,75,124,4],[-109,56,100,.1]],
      [[-31,157,72,2],[-34,120,130,7],[-42,86,143,8],[-47,65,136,4],[-63,44,126,.1]],
      [[-32,157,54,3],[-13,143,116,5],[5,105,148,7],[29,78,151,5],[57,71,140,.1]],
      [[-31,163,49,4],[12,155,97,6],[43,128,136,9],[62,100,141,5],[84,83,127,.1]],
      [[-21,164,49,4],[28,157,83,8],[79,129,112,8],[103,93,114,5],[125,72,97,.1]],
    ]
    for(const [i,points] of wisps.entries()){
      lock(i===1?indigo:peri,points,[i<2?-.42:.45,.96,1],.47,[[light,.21,.89,1.12,.48,.28]])
    }
    for(const s of [-1,1]){
      lock(peri,[[s*119,66,83,1],[s*115,19,90,6.5],[s*110,-48,87,9],[s*126,-113,91,8],[s*145,-146,92,4],[s*157,-155,87,.06]],
        [s,.26,1],.44,[[pearl,.26,.78,1.38,.37]])
      lock(violet,[[s*111,112,-48,4],[s*145,60,-26,11],[s*155,1,-25,18],[s*148,-78,-19,19],[s*167,-133,-13,15],[s*196,-150,-5,7],[s*202,-152,-8,.08]],
        [s,.6,.02],.62,[[peri,.23,.97,1.6,.44],[light,.33,.42,1.32,.58]])
    }
    // Longer, swept face-framing strands with a fine silver edge.
    lock(peri,[[-36,163,43,5],[-55,142,101,13],[-79,113,118,13],[-106,84,111,12],[-142,78,84,6],[-161,97,72,.05]],
      [-.64,.63,.9],.48,[[light,.12,.89,1.26,.92,.52],[pearl,.25,.65,1.2,.26,.18]])
    lock(light,[[-31,145,77,4],[-29,118,134,6],[-40,83,149,7],[-69,58,137,5],[-103,51,113,.1]],
      [-.44,.87,1],.47,[[pearl,.07,.92,1.09,.5]])
    lock(peri,[[135,70,59,3],[141,32,65,9],[122,-33,75,14],[115,-77,96,9],
      [132,-104,98,6],[149,-111,87,.07]],[.6,.3,1],.41,[[light,.4,.99,1.64,.58],[pearl,.46,.78,1.49,.32]])
    for(const s of [-1,1]){
      lock(violet,[[s*144,23,-34,5],[s*151,-52,-11,17],[s*148,-97,22,12],[s*173,-121,45,7],[s*201,-110,39,.08]],
        [s,.39,1],.6,[[light,.2,.97,1.39,.37],[pearl,.63,.86,1.81,.38]])
      lock(peri,[[s*140,-44,-42,5],[s*143,-113,-21,17],[s*160,-152,21,11],[s*189,-169,28,.1]],
        [s,.18,1],.65,[[light,.25,.87,1.17,.3]])
    }
    // A single high crystal feather. The longer twin plumes sweep out
    // diagonally behind the ear, leaving the other side clean in profile.
    lock('headGold',[[104,61,118,4],[130,96,99,13],[143,139,62,10],[151,171,44,.08]],
      [.7,.46,1],.36,[['headCandy',.03,.94,1.55,1.64],[pearl,.28,.88,1.84,.33]])
    lock(peri,[[113,66,98,3],[157,103,64,14],[185,118,28,9],[198,122,6,.08]],
      [.57,.31,1],.45,[['headGold',.05,.96,1.04,.39],[pearl,.19,.92,1.45,.44]])
    lock('headCandy',[[119,65,106,3],[140,51,93,7],[156,12,75,8],[147,-44,72,8],
      [168,-91,54,7.2],[199,-124,23,.08]],[.73,.18,1],.35,[['headGold',.03,.95,1.04,.31]])
    // Silver flyaways alongside the smooth swept sections.
    lock(light,[[-28,158,39,1],[-30,133,120,2.35],[-39,82,147,2.45],[-75,51,131,1],[-99,43,105,.05]],
      [-.34,.51,1],.61)
    lock(peri,[[-21,164,52,1],[9,138,124,2.2],[43,79,154,1.83],[76,62,137,1],[89,69,127,.06]],
      [.37,.51,1],.51)
    lock(peri,[[111,56,98,1.4],[107,5,91,2.3],[96,-56,101,1.9],[89,-77,106,.7],[83,-87,112,.06]],
      [.47,.24,1],.58)
    // A single buoyant curl above the part.
    lock(peri,[[-42,146,30,4],[-21,174,46,6],[4,181,34,4],[25,177,32,2.4],[43,168,26,.08]],
      [0,.5,1],.54,[[light,.02,.95,1.3,.33]])
  })
}
