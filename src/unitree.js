import * as T from 'three'
import {builder, paint} from './form.js'

// An original articulated study of a compact humanoid. No mesh or texture assets.
// The limb frames point down the long axis, with the actuator on local +/- X.
const sides=[-1,1]
const pi=Math.PI
const plain=[0,0,0]

// The smoked face shield follows two different curvatures: a broad brow and a
// narrower, receding chin. The outline and the light guide share the same rim.
function shield({put,tube,ball,rod}){
  const rim=new T.CatmullRomCurve3([
    [0,60],[41,54],[72,39],[86,17],[82,-5],[72,-45],[57,-78],
    [33,-98],[0,-105],[-33,-98],[-57,-78],[-72,-45],[-82,-5],[-86,17],[-72,39],[-41,54]
  ].map(([x,y])=>new T.Vector3(x,y,0)),true)
  const depth=(x,y)=>114-.0054*x*x-.00193*(y-8)**2+.05*y
  function sample(a,rise=0,f=1){
    const pt=rim.getPoint(a)
    const x=pt.x*f,y=-17+(pt.y+17)*f
    return [x,y,depth(x,y)+rise]
  }
  const count=64
  function guide(m,offset,radius){
    const edge=Array.from({length:count},(_,i)=>new T.Vector3(...sample(i/count,offset)))
    put(m,new T.TubeGeometry(new T.CatmullRomCurve3(edge,true),96,radius,9,true))
  }
  const panel=(m,radial)=>{
    const pos=[],index=[]
    const fan=radial[0][0]===0
    if(fan)pos.push(...sample(0,radial[0][1],0))
    for(let j=fan?1:0;j<radial.length;j++){
      const [r,d]=radial[j],base=pos.length/3
      for(let i=0;i<count;i++){
        pos.push(...sample(i/count,d,r))
        const a=base+i,b=base+(i+1)%count
        if(fan && j===1)index.push(0,b,a)
        else if(j)index.push(a-count,b-count,b,a-count,b,a)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(index)
    g.computeVertexNormals()
    put(m,g)
  }
  // Rings run clockwise around the centre, from the centre to the lip.
  panel('glass',[[0,-3],[.14,-3],[.28,-3],[.42,-3],[.56,-3],[.7,-3],[.84,-3],[.95,-3],[1,-3]])
  panel('graphite',[[.945,-2],[.955,0],[.996,1],[1.033,-.5],[1.052,-6],[1.046,-30],[.963,-64]])
  guide('seal',0,5)
  guide('diode',4.1,3)
  // Recessed optical slit with a short, interrupted scan line.
  const slit=(x,y,d)=>[x,y,depth(x,y)+d]
  for(const [m,r,d,x] of [['seal',8,-4,72],['motor',5.5,-.1,72],['glass',4,2,72],['diode',2.15,5.5,69]]){
    tube(m,Array.from({length:15},(_,i)=>slit((i-7)*x/7,12,d)),r,20,8)
  }
  for(const x of [-49,-28,0,49]){
    const z=depth(x,12),r=x===0?5.8:3.9
    rod('seal',[x,12,z+4],[x,12,z+8.6],r,r,12)
    ball('optic',x,12,z+8.6,r*.72,r*.72,1.6,plain,12)
    ball('glint',x-1,13,z+10.1,1,.9,.5,plain,8)
  }
}

// A stepped drive with a flush bearing race, annular gap and service fasteners.
function drive({rod},x,y,z,side,r,detail=true,light=false){
  const disk=(m,d0,d1,k)=>rod(m,[x+side*d0,y,z],[x+side*d1,y,z],r*k,r*k,28)
  disk('seal',-r*.37,0,1)
  disk('metal',0,1.5,.91)
  disk(light?'silver':'graphite',1.5,3,.83)
  disk('seal',3,3.8,.58)
  disk(light?'silver':'motor',3.8,4.4,.535)
  if(detail){
    for(let j=0;j<6;j++){
      const a=j*pi/3+.3,b=y+r*.705*Math.cos(a),c=z+r*.705*Math.sin(a)
      rod(light?'graphite':'metal',[x+side*3,b,c],[x+side*3.6,b,c],r*.044,r*.044,6)
    }
  }
}
function joint({rod},y,r,height){
  for(const [m,lo,hi,k] of [['motor',0,.21,.93],['seal',.21,.38,1],['graphite',.38,.76,.92],['metal',.76,.84,.94],['motor',.84,1,.89]]){
    rod(m,[0,y+height*lo,0],[0,y+height*hi,0],k*r,k*r,28)
  }
}

export function unitree(root) {
  const mat={
    silver:paint(0xcbd0d9,.442,.36), satin:paint(0xacb6c0,.46,.47),
    metal:paint(0x737e8e,.29,.76),graphite:paint(0x272d36,.4,.52),
    motor:paint(0x444b57,.39,.61),seal:paint(0x10141b,.62,.13),
    glass:paint(0x070d1a,.24,.35),optic:paint(0x183f65,.15,.42),
    diode:paint(0x0461ff,.25,.18,1.83),glint:paint(0x9bddff,.27,.11,.7),
    power:paint(0x72eb9c,.32,.1,.72)
  }
  const make=builder(root,mat)
  const head=make(g=>{
    const {loft,rod,ball,tube}=g
    // Flared upper canopy over the narrow rear of the sensor column.
    loft('graphite',[[-100,31,25,37],[-88,49,42,35],[-54,65,58,22],
      [-18,73,72,15],[13,82,79,11],[35,80,79,8],[56,71,69,3]],.87,36,3)
    loft('seal',[[-5,73,91,-5],[-1,86,102,-3],[10,91,105,-3],[19,92,106,-3]],.98,36,2)
    loft('graphite',[[0,77,99,-6],[4,88,106,-5],[15,92,109,-4],[35,89,106,-4],
      [58,80,96,-5],[79,64,79,-6],[94,44,56,-8],[102,23,30,-8],[105,2,2,-8]],1,44,4)
    shield(g)
    for(const s of sides){
      rod('seal',[s*66,-25,15],[s*76,-25,15],10,10,18)
      rod('motor',[s*76,-25,15],[s*77,-25,15],6.3,6.3,18)
      for(let i=0;i<4;i++)ball('seal',s*(81-i*1.6),27,-45-i*4.1,1.4,1.6,1.7,plain,8)
    }
    tube('seal',[[-58,11,-84],[-33,10,-103],[0,10,-111],[33,10,-103],[58,11,-84]],1.55,20,6)
  })
  const collar=make(({loft,rod})=>{
    loft('graphite',[[-62,107,77],[-43,88,66],[-23,62,49,1],[-2,45,43,4],
      [19,38,39,8],[38,37,38,14],[65,36,35,18],[79,32,35,19]],.94,32,4)
    rod('seal',[0,24,10],[0,29,11],40,40,30)
    rod('metal',[0,30,11],[0,32,12],39,39,30)
  })
  const torso=make(({loft,rod,box,ball})=>{
    // The chest includes the full battery depth. Its side rails are recessed
    // behind the silver breastplate instead of being painted onto the surface.
    loft('satin',[[-278,75,55,-14],[-262,95,72,-18],[-220,109,74,-24],
      [-132,115,77,-22],[-75,120,78,-22],[0,129,76,-20],[29,125,77,-17],[49,108,66,-10],[56,80,59,-4]],.59,32,3)
    loft('silver',[[-274,75,48,33],[-268,86,58,28],[-230,95,68,25],
      [-141,107,76,25],[-94,111,80,24],[-67,113,81,25],[-54,116,81,26],
      [-24,122,84,25],[14,127,83,21],[38,123,79,14],[55,109,70,10],[61,87,66,7]],.71,36,3)
    // Black upper-chest aperture and a pin-sized status light.
    loft('seal',[[-5,1.8,3,109],[8,16,4,107],[14,19,4,105],[15,18,3,105]],.48,16,2)
    ball('optic',0,11,109,5,3,1.4,plain,12)
    ball('glint',-1,12,110,1.05,.87,.42,plain,8)
    box('graphite',0,-119,-99,155,225,21,9)
    box('satin',0,-116,-107,146,211,19,8)
    box('metal',0,-32,-117,105,20,4,2)
    box('graphite',0,-33,-119,91,11,3,1.5)
    for(let i=-6;i<=6;i++)box('motor',i*8,-184,-116,3,37,3,1)
    for(const s of sides){
      rod('satin',[s*98,1,0],[s*156,1,0],54,51,32)
      rod('seal',[s*143,1,0],[s*163,1,0],49,46,32)
      // Side controller, charge indicators and recessed jack.
      box('motor',s*114,-124,-22,20,163,91,8)
      box('graphite',s*124,-125,-22,6,148,77,3)
      box('seal',s*128,-86,-22,5,35,43,2)
      box('motor',s*131,-87,-22,5,26,33,2)
      for(let i=-2;i<=2;i++)box(i===2?'metal':'power',s*128,-124,-22+8*i,4,5,5,1)
      box('seal',s*128,-164,-22,5,33,43,2)
      box('motor',s*130,-159,-22,3,16,28,1)
      for(let i=0;i<5;i++)box('graphite',s*114,-101-11*i,-72,6,4,15,1)
      for(const y of [-218,-14])rod('graphite',[s*61,y,-114],[s*61,y,-118],2.55,2.55,8)
    }
  })
  const waist=make(g=>{
    const {loft,rod,box}=g
    loft('graphite',[[42,58,60],[58,60,60],[70,58,59],[123,54,55],[173,54,56],[189,65,60]],.87,26,2)
    joint(g,69,61,66)
    rod('metal',[0,135,0],[0,146,0],58,61,32)
    rod('seal',[0,146,0],[0,161,0],72,72,32)
    loft('satin',[[159,73,74],[165,81,77],[176,88,78],[187,90,80]],.69,32,2)
    for(let i=0;i<16;i++){
      const a=pi*(i+.5)/8
      box('motor',61*Math.sin(a),122,61*Math.cos(a),3,21,3,1,[0,a,0])
    }
  })
  const hip=make(({loft,rod,box})=>{
    loft('graphite',[[-55,63,45],[-47,79,56],[-5,80,61],[42,76,64],[66,66,62],[77,61,57]],.48,32,3)
    rod('seal',[-114,0,0],[114,0,0],55,55,24)
    box('motor',0,18,59,76,89,28,10)
    box('graphite',0,19,71,64,73,14,7)
    for(const s of sides){
      rod('motor',[s*56,0,0],[s*95,0,0],68,66,28)
      rod('seal',[s*86,0,0],[s*102,0,0],67,64,28)
      for(const y of [-14,52])rod('seal',[s*30,y,72],[s*30,y,80],3.1,3.1,8)
    }
  })
  const limbs=[5,9,13,17].map(start=>limb(make,start))
  return {mat,head,collar,torso,waist,hip,limbs}
}

function limb(make,start){
  const leg=start>=13,s=start===5||start===13?-1:1
  const top=make(g=>{
    const {rod,ball,loft}=g
    if(leg){
      // Split the upper casting into two continuous curves around the yaw seam.
      rod('motor',[-40,0,0],[40,0,0],47,47,28)
      loft('silver',[[-57,14,25,0,s*4],[-47,36,46,0,s*5],[-21,52,62,0,s*9],
        [28,58,68,8,s*10],[95,60,70,11,s*8],[130,58,69,14,s*8],[137,57,68,14,s*7]],.9,28)
      loft('graphite',[[137,56,66,14,s*7],[142,56,66,14,s*6]],.9,28,1)
      loft('silver',[[141,57,68,14,s*6],[152,58,69,14,s*6],[197,58,68,15,s*4],
        [260,55,63,16,s*2],[312,51,57,15],[359,46,49,12],[389,43,42,9],[402,39,36,8]],.92,32)
      ball('silver',s*20,400,4,26,65,48,[.08,0,0],22)
      // The countersunk screws follow the curvature of the lateral panel.
      for(const [h,width] of [[175,63.3],[220,60.1],[263,57],[303,53.2]]){
        rod('metal',[s*(width-5),h,19],[s*(width+1.3),h,19],2.6,2.6,10)
      }
      for(const side of sides){
        rod('satin',[side*20,427,0],[side*40,427,0],45,41,24)
      }
    }else{
      // Two rolling axes separate the shoulder block from the upper-arm shroud.
      rod('satin',[-44,0,0],[32,0,0],49,49,32)
      rod('seal',[0,62,0],[0,85,0],43,42,28)
      loft('silver',[[-58,5,11],[-53,27,30],[-34,47,48],[-9,55,55],[13,55,55],
        [38,51,51],[69,45,45],[82,44,44]],.98,28)
      drive(g,s*50,0,0,s,35,false,true)
      loft('silver',[[85,44,44],[101,46,46],[141,44,45],[177,40,43],
        [202,35,37],[214,34,34]],.96,28,3)
      rod('motor',[0,195,0],[0,249,0],33,33,24)
      loft('satin',[[204,33,36],[225,36,39],[247,42,41],[275,43,40],[291,36,35]],.84,26)
      ball('silver',s*20,267,2,25,56,41,[.03,0,0],20)
    }
  })
  const lower=make(g=>{
    const {rod,box,ball,loft,tube}=g
    if(leg){
      rod('seal',[-52,0,0],[52,0,0],48,48,32)
      drive(g,s*55,0,0,s,54,true)
      drive(g,-s*54,0,0,-s,51,false)
      loft('silver',[[-38,20,16,25],[-16,36,24,31],[7,41,35,27],
        [46,43,47,8],[89,45,57,2],[145,43,58,2],[207,40,52,2],[259,35,42,1],
        [287,31,36,1],[297,30,33,0]],.87,28,4)
      loft('satin',[[297,29,32,0],[307,28,31,0],[314,26,29,0]],.86,24,2)
      loft('motor',[[279,25,28,-2],[291,29,29,-4],[318,27,27,-3],[378,24,22,0],[414,20,20,0]],.57,24,2)
      box('seal',0,350,22,36,118,12,5,[-.044,0,0])
      box('metal',0,349,29,29,106,5,2,[-.044,0,0])
      for(let i=0;i<10;i++)box('graphite',0,308+i*9,33-i*.38,21,2.4,3)
      for(const side of sides){
        const x=side*26
        rod('graphite',[x,307,-7],[x,421,0],9,7,14)
        rod('silver',[x,314,-7],[x,384,-3],5,5,12)
        rod('motor',[x*.78,421,0],[x*1.1,421,0],22,18,20)
        for(const h of [303,379])rod('seal',[x*.84,h,8],[x*1.18,h,8],3,3,8)
        tube('seal',[[x*.78,211,-42],[x*.8,264,-40],[x*.65,298,-36],[x*.53,331,-24]],3.6,12)
      }
    }else{
      rod('graphite',[-37,0,0],[37,0,0],37,37,28)
      drive(g,-s*38,0,0,-s,35)
      drive(g,s*38,0,0,s,35,false,true)
      loft('silver',[[-30,13,22,1,s*25],[-12,22,36,0,s*21],
        [17,35,42,1,s*9],[41,39,44,2,s*5],[73,42,43,3],
        [92,43,43,4],[104,40,40,3]],.88,28)
      joint(g,99,39,63)
      loft('silver',[[157,30,28],[161,33,31],[173,36,34],[203,34,34],
        [219,32,31],[231,27,30]],.75,24,3)
      rod('motor',[0,216,0],[0,262,0],25,25,22)
      for(const side of sides){
        box('satin',side*27,234,0,14,53,46,7)
        rod('graphite',[side*19,250,0],[side*33,250,0],20,19,22)
        rod('metal',[side*32,250,0],[side*35,250,0],16,16,18)
        rod('seal',[side*34,250,0],[side*36,250,0],4,4,8)
      }
      ball('satin',0,260,0,22,25,23,plain,16)
    }
  })
  const end=make(g=>{
    if(leg)foot(g,s)
    else hand(g,s)
  })
  return {top,lower,end,leg,start}
}

function hand({rod,loft,box,distal},s){
  // An opposed thumb and two separately articulated grasping fingers.
  rod('metal',[0,-6,0],[0,18,0],22,23,20)
  rod('seal',[0,13,0],[0,28,0],27,27,24)
  loft('graphite',[[18,20,26],[25,24,31],[39,24,38],
    [69,21,39],[84,18,35],[88,12,31]],.72,22)
  box('motor',s*18,54,0,11,45,47,5)
  for(const z of [-18,18])rod('seal',[s*19,67,z],[s*24,67,z],3.4,3.4,8)
  distal()
  function finger(points,size){
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],r=size-i
      rod('graphite',a,b,r,r-1,14)
      const [x,y,z]=a
      rod('seal',[x,y,z-r],[x,y,z+r],r+.8,r+.8,14)
      rod('motor',[x,y,z-r-.5],[x,y,z+r+.5],r*.55,r*.55,12)
    }
    const [x,y,z]=points.at(-1)
    box('seal',x,y,z,13,17,17,5,[0,0,.43*s])
  }
  for(const [z,n] of [[-17,-6],[12,1]]){
    finger([[0,80,z],[0,107+n,z],[s*-7,130+n,z],[s*-20,146+n,z]],12)
  }
  finger([[-s*7,47,30],[-s*24,60,47],[-s*39,85,48],[-s*44,101,37]],11)
}

function foot({loft,box,rod,distal},s){
  loft('seal',[[-68,37,67,5],[-64,43,77,7],[-45,43,80,8],
    [-26,40,66,1],[-14,35,45,-6],[-8,30,35,-5]],.69,28)
  box('seal',0,-55,34,69,17,157,7)
  for(const side of sides){
    rod('seal',[side*15,-4,0],[side*39,-4,0],27,27,24)
    rod('motor',[side*37,-4,0],[side*41,-4,0],19,18,20)
    rod('seal',[side*40,-4,0],[side*43,-4,0],10,10,16)
    rod('metal',[side*41,-4,0],[side*44,-4,0],4,4,8)
  }
  distal()
  loft('seal',[[-68,38,71,84,-s*3],[-64,45,83,87,-s*3],[-55,46,87,89,-s*3],
    [-46,46,86,87,-s*3],[-40,43,75,78,-s*3],[-31,39,57,58],[-19,34,37,41],[-12,27,20,27]],.79,28)
  for(let i=0;i<7;i++)box('graphite',-s*3,-65,51+16*i,76,7,7,1)
}
