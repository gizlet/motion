import * as T from 'three'
import {builder,paint} from './form.js'
import {ariaHead} from './aria-head.js'

const sides=[-1,1],pi=Math.PI
const {cos,sin}=Math

// Each band is cut from its own curved surface. The lining uses the opposite
// winding so a raised arm or a low camera also sees the inside of a sleeve.
function fabric({put},m,point,uCount=24,vCount=4,back=m){
  const pos=[],idx=[]
  for(let j=0;j<=vCount;j++)for(let i=0;i<=uCount;i++){
    pos.push(...point(i/uCount,j/vCount))
    if(i&&j){
      const k=j*(uCount+1)+i
      idx.push(k-uCount-2,k-uCount-1,k,k-uCount-2,k,k-1)
    }
  }
  for(const [name,faces] of [[m,idx],[back,idx.slice().reverse()]]){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(faces);g.computeVertexNormals()
    const {position,normal}=g.attributes
    for(let i=0;i<position.count;i++){
      const q=new T.Vector3().fromBufferAttribute(position,i)
      q.addScaledVector(new T.Vector3().fromBufferAttribute(normal,i),.22)
      position.setXYZ(i,q.x,q.y,q.z)
    }
    put(name,g)
  }
}

function jewel({put},m,x,y,z,w,h,points=4,angle=0){
  const shape=new T.Shape()
  const n=points===4?4:points*2
  for(let i=0;i<n;i++){
    const a=i*2*pi/n+angle,r=points===4||!(i%2)?1:.42
    const p=[sin(-a)*w*r,cos(a)*h*r]
    if(!i)shape.moveTo(...p)
    else shape.lineTo(...p)
  }
  shape.closePath()
  const g=new T.ExtrudeGeometry(shape,{depth:2,bevelSegments:1,bevelSize:1.2,bevelThickness:1.2})
  put(m,g,x,y,z)
}

function star(parts,x,y,z,r){
  jewel(parts,'gold',x,y,z,r*.74,r,8)
  jewel(parts,'aqua',x,y,z+3,r*.34,r*.55)
}

// The coat panels are split down the centre and follow the corresponding thigh.
// Each piece has a short pleated overskirt and a longer lined swallowtail.
function skirt(p,s){
  const panel=(a,t,layer=0)=>{
    const f=sin(a*pi),b=sin(a*6*pi+.3)
    const width=140+117*t+b*9*t+layer
    const depth=105+72*t+8*t*b+layer
    const theta=(.194+.79*a)*pi
    return [s*(sin(theta)*width-95+10*t),-74+t*(191+f*117+14*b),depth*cos(theta)-16*t]
  }
  const norm=u=>s===1?1-u:u
  const silk=(m,from,to,lift=0)=>fabric(p,m,(a,f)=>panel(norm(a),from+(to-from)*f,lift),42,4,'velvet')
  silk('violet',0,.99)
  silk('velvet',.84,.96,2)
  silk('gold',.946,.979,3)
  silk('lilac',.978,1,1)
  for(const a of [.154,.49,.824]){
    fabric(p,'iris',(u,t)=>panel(a+(u-.5)*.145*t,.16+t*.69,1.8),7,6)
    p.tube('gold',[panel(a-.065,.84,3),panel(a,.926,3),panel(a+.064,.84,3)],1.7,8)
  }
  function tail(u,t,d=0){
    const w=114+152*sin(t*pi)-68*t
    const x=44+t*(s===1?229:166)+(u-.5)*w
    const y=2+t*(s===1?505:434)-t*t*99*Math.abs(2*u-1)
    const z=-109-82*t-107*t*t+33*u+11*cos(t*2*pi-u*3)
    return [s*(x+d),y,z-d]
  }
  fabric(p,'night',(u,t)=>tail(u,t),18,14,'iris')
  for(const [u,t,r] of [[.44,.38,4],[.47,.48,6],[.56,.57,4],[.39,.62,3],[.55,.72,7],[.68,.64,2],[.71,.32,4],[.31,.68,3]]){
    p.ball(r>5?'gold':'lilac',...tail(u,t),r*.74,r*1.27,r*.74,undefined,8)
  }
  fabric(p,'gold',(u,t)=>tail(u,.95+.05*t,2),18,2)
  fabric(p,'lilac',(u,t)=>tail(u,.82+.09*t,2),18,3)
  for(const a of [0,1])p.tube('gold',Array.from({length:12},(_,i)=>tail(a,i/11,1)),2.7,15)
  p.ball('gold',...tail(.5,1),8,14,8)
}

export function aria(root){
  const mat={
    skin:paint(0xffdbc8,.85,0,.45),body:paint(0xffd9c3,.83,0,.23),
    velvet:paint(0x261b4a,.81,0,.24),night:paint(0x30285b,.64,0,.26),
    violet:paint(0x5142a1,.66,0,.29),iris:paint(0x7564dd,.68,0,.3),
    lilac:paint(0xc7b7ff,.6,0,.27),ice:paint(0xf7f3ff,.68,0,.25),
    coral:paint(0xff5879,.65,0,.3),gold:paint(0xf7bb61,.31,.36,.35),
    aqua:paint(0x40f6ee,.24,.08,.75),
    sole:paint(0x201932,.76,0,.2)
  }
  const make=builder(root,mat)
  const head=ariaHead(root,mat)
  head.scale.setScalar(.895)
  const collar=make(({loft})=>{
    loft('body',[[-73,67,57],[-46,47,47],[-12,38,39],[49,36,38],[74,47,50]])
    loft('velvet',[[-23,45,47],[-18,44,46],[-2,44,45],[1,43,45]])
    loft('gold',[[-7,44,46],[-3,44,46]])
  })
  const torso=make(p=>{
    const {loft,tube,ball}=p
    // A sweetheart neckline follows the same curved sections as the bodice.
    loft('body',[[-138,87,67],[-92,101,74,8],[-51,125,84,9],[-32,138,82,7],[-5,174,77,3],[11,171,69],[28,134,61],[43,92,51],[58,64,51],[82,47,44]],.97,36)
    const corset=(u,t,lift=0)=>{
      const a=2*pi*u,c=cos(a),b=sin(a),f=Math.max(0,c)
      const y=-228+(186-19*cos(4*a)*f+14*c)*t
      const w=84+65*Math.pow(t,.96)+9*sin(pi*t)
      const d=67+21*t+18*sin(pi*t)+23*f*sin(t*pi*.81)
      const cup=12*f*(1-cos(4*a))*t*t
      return [b*(w+lift),y,c*(d+lift+cup)+11*t]
    }
    const piece=(m,x0,x1,y0,y1,lift=0)=>fabric(p,m,(u,t)=>corset(x0+(x1-x0)*u,y0+(y1-y0)*t,lift),Math.ceil(Math.abs(x1-x0)*80),8)
    piece('velvet',0,1,0,1)
    piece('violet',0,1,.64,.995,1)
    // The rolled neckline returns to the shoulders along its inside edge.
    fabric(p,'violet',(u,v)=>{
      const [x,y,z]=corset(u,1,1)
      return [x*(1-.24*v),y+v*7,z*(1-.41*v)]
    },80,3)
    piece('gold',0,1,.965,1.01,3)
    piece('lilac',0,1,.912,.947,3)
    for(const s of sides){
      // Feather-like lapels with gilt piping. A fitted shoulder line leaves
      // the arm silhouette free from the folds of the cloak.
      const edge=(u,t)=>corset(s*(.021+t*.16+.062*u*Math.sin(t*pi)),.57+.42*t,6)
      fabric(p,'ice',edge,10,14,'lilac')
      tube('gold',Array.from({length:17},(_,i)=>edge(1,i/16)),2,18)
      tube('gold',Array.from({length:17},(_,i)=>corset(.09*s,i/22,3)),2.4,16)
      tube('gold',[[s*34,56,37],[s*50,21,82],[s*89,1,93],[s*138,-35,65],[s*143,-45,53]],2.4,17)
      tube('night',[[s*23,55,47],[s*30,26,77],[s*44,-16,113],[s*62,-45,126]],5.2)
      tube('gold',[[s*22,55,51],[s*26,26,83],[s*38,-16,115],[s*56,-45,132]],1.9)
      for(let k=0;k<3;k++){
        const x=53+19*k
        ball('gold',s*x,19-9*k,83+5*k,3.4,4,3.4,undefined,9)
      }
      const cape=(u,t)=>{
        const a=(.29+.71*u)*pi
        return [s*(58+t*(116-56*u))*sin(a),67-t*(s===1?80:49)-98*u*t+12*cos(3*a)*t,(60+t*65)*cos(a)-6]
      }
      fabric(p,s===1?'violet':'night',cape,28,6,'lilac')
      tube('gold',Array.from({length:24},(_,i)=>cape(i/23,1)),3.4,24)
      tube('gold',Array.from({length:24},(_,i)=>cape(i/23,.88)),1.7,24)
      ball('gold',s*121,-18,82,7,9,6)
    }
    // Gathered ribbons at both shoulder seams.
    for(const s of sides){
      const ribbon=(u,t)=>{
        const a=pi*(.16+u*1.15)
        return [s*(139+sin(a)*(51+21*t)),20-47*t+23*cos(a)-22*u,cos(a)*(67+t*5)]
      }
      fabric(p,'night',ribbon,24,4,'violet')
      for(const f of [0,1])tube('gold',Array.from({length:21},(_,i)=>ribbon(i/20,f)),2.15,24)
      ball('gold',s*149,10,64,14,10,10)
      ball('aqua',s*149,11,71,8,6,6)
    }
    // Pendant and long suspended drop below the choker.
    star(p,0,29,87,20)
    tube('gold',[[0,23,87],[0,5,94],[0,-29,125]],1.8)
    ball('aqua',0,-22,122,5,9,6)
    star(p,0,-104,138,30)
    jewel(p,'gold',0,-146,116,7,14)
    star(p,0,-53,-126,31)
  })
  const waist=make(({loft,tube})=>{
    loft('velvet',[[-8,131,84],[45,118,84],[100,94,72],[155,81,65],[201,83,67],[246,92,75]])
    loft('night',[[174,84,67],[215,87,70],[253,96,77],[263,87,64]])
    loft('gold',[[200,87,70],[206,88,71]])
    for(const s of sides){
      tube('gold',[[s*68,22,76],[s*53,82,73],[s*47,138,57],[s*52,219,56]],3.1,12)
      tube('violet',[[s*78,37,68],[s*62,100,61],[s*56,151,51],[s*58,214,51]],7.5,12)
      for(const y of [98,131,164])tube('lilac',[[s*29,y,69],[0,y+14,73],[-s*29,y+29,69]],2.7,6)
    }
  })
  const hip=make(p=>{
    const {loft,tube,ball}=p
    loft('velvet',[[-87,90,68],[-51,139,106,-3],[-10,152,112,-4],[43,136,94],[96,99,77]])
    loft('violet',[[-15,148,114],[28,151,111],[62,132,99],[95,108,85]])
    loft('gold',[[86,113,90],[94,110,87]])
    loft('night',[[40,147,109],[67,135,103],[86,116,91]])
    for(const s of sides){
      tube('gold',[[s*124,65,49],[s*91,39,97],[s*42,33,118],[0,56,113]],3.3)
      for(let n=0;n<5;n++){
        const t=n/4
        ball('gold',s*(89-46*t),30-t*3,98+21*t,4,5,4,undefined,8)
      }
    }
    star(p,0,60,115,32)
    for(const side of sides){
      ball('iris',-128+side*40,49,91,46,21,16,[0,0,side*.55])
      tube('gold',[[-131,45,114],[-138+side*53,75,104],[-129+side*66,56,103],[-124,39,117]],2)
    }
    star(p,-131,42,110,32)
    ball('gold',-131,0,112,6,12,7)
    ball('aqua',-131,-17,111,7,13,7)
  })
  return {mat,head,torso,collar,waist,hip,limbs:[5,9,13,17].map(i=>limb(make,i))}
}

function limb(make,start){
  const leg=start>=13,s=start===5||start===13?-1:1
  const top=make(p=>{
    const {loft,ball,tube}=p
    if(leg){
      loft('body',[[-26,42,47],[14,70,76],[76,71,76],[133,67,70],[217,57,64],[301,46,53],[382,35,41,1],[425,34,39,4],[447,35,38,0]],1,26)
      loft('night',[[-32,68,73],[24,83,95],[84,79,87],[110,78,83],[118,75,82]],.94)
      loft('lilac',[[108,79,85],[114,78,84]])
      loft('gold',[[115,78,84],[119,77,83]])
      skirt(p,s)
      // A fine ribbon and enameled charm above the stocking.
      const y=s===1?180:161
      loft('velvet',[[y,69,72],[y+16,68,70]])
      loft('gold',[[y+12,69,72],[y+15,68,71]])
      jewel(p,'gold',0,y+8,74,8,12)
      if(s<0){
        tube('gold',[[0,y+5,74],[s*36,y+39,65],[s*48,y+54,51]],2)
        ball('aqua',s*45,y+60,53,6,11,6)
      }
      ball('body',0,439,3,35,41,39)
    }else{
      ball('body',-13*s,6,0,48,46,48)
      loft('body',[[-16,36,39],[22,46,48],[76,43,46],[145,37,41],[157,32,34],[173,24,28]])
      const fall=(a,t)=>{
        const angle=.2+pi*1.3*a
        const r=51+23*t+sin(a*4*pi)*7*t
        return [s*r*sin(angle),59+t*(36+sin(a*pi)*(s===1?114:53))-17*cos(angle),r*cos(angle)]
      }
      fabric(p,'violet',fall,30,8,'iris')
      tube('gold',Array.from({length:27},(_,i)=>fall(i/26,1)),2.8,28)
      tube('lilac',Array.from({length:27},(_,i)=>fall(i/26,.85)),3,28)
      loft('night',[[43,50,55],[60,51,55]])
      loft('gold',[[39,50,54],[45,51,56]])
      star(p,0,53,59,18)
      loft('velvet',[[149,40,44],[174,39,43],[220,33,38],[252,29,31],[301,25,29]])
      loft('gold',[[149,41,45],[155,41,45]])
      loft('iris',[[168,40,44],[180,39,44]])
      ball('velvet',0,294,0,26,30,29)
    }
  })
  const lower=make(p=>{
    const {loft,tube,ball}=p
    if(leg){
      loft('body',[[-15,34,37],[29,34,39],[84,42,47,-7],[122,44,50,-9],[176,39,45,-6],[246,30,38,-4],[315,25,30],[369,22,26],[426,23,27]],1,26)
      // Dark ankle boots with a sloping cuff and pale turned-in lining.
      loft('night',[[267,33,40],[304,32,36],[364,27,31],[395,31,35],[433,37,42]])
      const rim=(u,t)=>{
        const a=2*pi*u
        return [sin(a)*(43-7*t),256-51*cos(a)+t*(55+51*cos(a)),cos(a)*(48-8*t)-1]
      }
      fabric(p,'velvet',rim,32,6,'lilac')
      for(const f of [0,.16,1])tube('gold',Array.from({length:33},(_,i)=>rim(i/32,f)),f===.16?1.25:2.4,36)
      star(p,0,255,49,20)
      for(const q of sides)tube('iris',[[q*21,307,35],[q*13,336,33],[q*10,387,37]],3.2,12)
      loft('gold',[[376,30,34],[383,31,36]])
      jewel(p,'gold',0,378,37,8,14)
    }else{
      loft('velvet',[[-9,25,27],[39,32,36],[92,32,35],[150,26,29],[218,19,22],[270,19,22]])
      loft('iris',[[178,25,29],[211,35,38],[227,43,48]],.94)
      loft('gold',[[217,39,44],[222,42,47]])
      loft('ice',[[223,40,44],[228,43,48],[237,36,39]])
      loft('gold',[[242,23,26],[251,25,27]])
      tube('gold',[[0,27,34],[0,58,38],[0,122,34],[0,170,30],[0,223,46]],1.9)
      star(p,0,166,33,16)
      ball('velvet',0,258,0,21,24,23)
    }
  })
  const end=make(p=>{
    const {loft,ball,tube,rod}=p
    if(leg){
      loft('night',[[-35,27,73,44],[-26,37,83,36],[5,38,76,18],[32,31,43,-4],[52,27,31,-4]],.89)
      loft('sole',[[-68,14,15,-33],[-60,13,13,-33],[-39,15,18,-32],[-17,26,27,-30],[-3,29,27,-28]],.7)
      loft('gold',[[-57,13,15,-33],[-51,13,15,-33]])
      for(const q of sides){
        tube('gold',[[q*24,36,-14],[q*36,12,23],[q*40,-16,80],[q*43,-24,118]],2.4)
      }
      ball('iris',s*33,2,-8,8,17,14)
      ball('gold',s*38,2,-8,5,11,9)
      p.distal()
      loft('sole',[[-68,36,59,114],[-59,41,68,111],[-46,43,72,109],[-37,42,64,106]],.84)
      loft('velvet',[[-52,43,73,110],[-32,43,75,111],[-8,37,61,96],[9,28,38,64]],.84)
      loft('gold',[[-53,44,75,110],[-48,44,76,110]],.85)
      ball('gold',0,-2,102,11,6,18)
      ball('aqua',0,2,102,6,4,11)
    }else{
      loft('velvet',[[-14,23,22],[6,24,22],[37,26,39],[57,23,38],[69,17,30]])
      ball('violet',s*20,39,2,9,24,25)
      ball('gold',s*27,36,0,4,13,10)
      rod('velvet',[0,17,17],[-s*17,43,46],13,11)
      rod('body',[-s*17,43,46],[-s*24,65,36],11,9)
      ball('body',-s*24,65,36,9)
      p.distal()
      for(let i=0;i<4;i++){
        const z=(i-1.5)*17,h=[94,111,120,114][i]
        const a=[1,50,z],b=[2,84,z*1.03],c=[-s*14,h,z]
        rod('velvet',a,b,10,8)
        ball('body',...b,8)
        rod('body',b,c,8,6.5)
        ball('body',...c,6.5)
      }
    }
  })
  if(!leg)end.scale.set(.84,1,.83)
  return {top,lower,end,start,leg}
}
