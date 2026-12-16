import {Vector3,Quaternion} from 'three'
import {profile} from './form.js'

// Anatomical landmarks use the segment frame. +Y follows the limb. With
// arms hanging, local Z is anterior and each side has its own lateral sign.
export function limbBones(make,start){
  const leg=start>=13,s=start===5||start===13?-1:1
  const top=make(({loft,ball,tube})=>{
    if(leg){
      // A medial femoral head and oblique neck, continuing into the shaft.
      ball('bone',0,0,0,23,23,23,undefined,19)
      tube('bone',[[0,4,0],[21*s,15,2],[37*s,27,3],[42*s,53,4]],14,12,11)
      loft('bone',[
        [3,5,7,-2,s*49],[9,14,12,-2,s*49],[22,19,19,-4,s*47],[42,21,21,-3,s*40],
        [60,16,18,2,s*39],[115,12,14,7,s*32],[220,12,14,11,s*22],[334,13,14,7,s*14],
        [378,17,18,2,s*8],[406,27,22,1,s*4],[425,33,25,1,0],[439,22,16,3,0]
      ],.91,16,3)
      ball('ridge',s*27,51,-14,10,14,10,[.3,0,-.4*s],11)
      tube('ridge',[[s*30,53,-17],[s*28,112,-8],[s*20,221,-4],[s*11,332,-7],[s,381,-14]],2.7,22,6)
      for(const side of [-1,1]){
        ball('bone',side*20,428,-4,18,20,26,[.09,0,.1*side],14)
        ball('joint',side*20,441,-6,15,8,22,[.1,0,.1*side],12)
      }
    }else{
      ball('bone',0,0,0,21,21,22,undefined,16)
      loft('bone',[
        [-11,6,9,0,s*16],[3,16,18,0,s*11],[21,19,19,2,s*6],[42,13,12,3,s*5],
        [96,10,11,3,s*5],[153,11,10,1,s*8],[192,9,10,-2,s*6],[243,10,9,0,s*2],
        [277,19,11,3,0],[286,23,13,4,0],[295,18,10,6,0]
      ],.92,14,3)
      ball('ridge',s*18,3,1,11,15,13,undefined,11)
      ball('bone',-s*21,282,2,10,12,11,undefined,12)
      ball('joint',s*13,291,6,11,11,12,undefined,12)
      ball('joint',-s*4,292,4,12,10,13,undefined,12)
      tube('ridge',[[s*16,22,15],[s*13,53,12],[s*17,125,2],[s*16,151,1]],2.6,13,5)
    }
  })
  const lower=make(({ball,loft,tube})=>{
    if(leg){
      loft('bone',[[10,25,21,-2],[13,35,24,1],[26,32,26,2],[57,22,18,4],
        [102,15,16,2],[186,12,14,0],[285,11,12,1],[348,13,13,1],[392,19,17,0],
        [409,23,20,2],[419,20,17,3]],.83,16,3)
      for(const side of [-1,1])ball('joint',side*18,10,-5,16,5,20,undefined,10)
      ball('bone',-s*17,418,0,9,14,11,undefined,11)
      tube('ridge',[[0,35,25],[0,61,23],[-s*5,138,17],[-s*6,267,12],[-s*5,348,12]],3.2,23,7)
      loft('bone',[[21,3,4,-10,s*33],[29,9,10,-11,s*34],[47,7,7,-12,s*33],
        [102,6,6,-11,s*30],[190,5,6,-8,s*31],[302,5,6,-6,s*28],
        [393,6,9,-4,s*28],[420,10,12,-5,s*28],[436,6,6,-4,s*26]],.91,12,3)
      loft('bone',[[-29,12,6,27],[-21,20,10,30],[-6,20,10,30],[8,9,7,30],[15,2,2,30]],.92,15,2)
    }else{
      // Ulna with an olecranon behind the elbow. The radius broadens at the wrist.
      loft('bone',[[-14,6,4,-11,-s*6],[-8,13,10,-12,-s*7],[8,12,9,-10,-s*9],
        [19,14,15,-3,-s*9],[36,10,11,-2,-s*11],[98,7,8,-3,-s*13],
        [156,6,7,-3,-s*14],[225,5,6,-4,-s*11],[245,8,8,-5,-s*12],[254,4,4,-7,-s*13]],.87,14,2)
      loft('bone',[[8,8,10,6,s*14],[12,11,11,5,s*14],[22,8,8,4,s*14],
        [38,7,9,4,s*12],[71,7,8,4,s*16],[122,7,7,4,s*19],
        [183,7,8,3,s*14],[225,11,10,1,s*10],[247,15,13,0,s*9],[254,9,8,1,s*12]],.87,14,2)
      ball('joint',s*14,8,6,10,3,9,undefined,10)
    }
  })
  const end=make(p=>leg?foot(p,-s):hand(p,s))
  return {start,leg,top,lower,end}
}

// A single curved shaft with expanded articular ends. The joint space
// stays small in absolute units even when two neighbouring bones differ
// in length, as at the transition from the palm to the proximal phalanx.
function digit({put},a,b,r,tip=false){
  const direction=new Vector3(...b).sub(new Vector3(...a))
  const length=direction.length()
  const h=Math.min(.19,r/length)
  const axial=length>46?.53:.66
  const g=profile([
    [.035,.70,.73,0],[h*.75,1.03,.95,0],[h*1.43,.85,.83,.015],
    [.4,axial,.63,.12],[.62,axial*.94,.61,.14],
    [1-h*1.48,.65,.7,.04],[1-h*.88,tip?.78:.99,tip?.56:1,.015],
    [1-h*.35,tip?.66:.87,tip?.45:.93,.01],[.982,.47,.49,0]
  ].map(([t,w,d,z])=>[t*length,w*r,d*r,z*r]),.85,11,2)
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),direction.normalize()))
  put('bone',g,...a)
}

function hand(p,s){
  const {distal}=p
  const carpals=[
    [13,1,3,9,10,9,.56],[1,-1,0,8,9,10,.02],[-12,3,1,6,7,8,-.31],[-16,5,9,5,6,5,-.19],
    [19,13,3,8,8,8,-.67],[8,14,4,5,5,7,-.23],[-2,12,1,7,10,11,.12],[-15,14,-2,8,8,10,.19]
  ]
  for(const [x,y,z,w,h,d,tilt] of carpals){
    const rows=[[-1,.53,.67,.10],[-.53,.98,.95,.14],[.20,1,1,0],[.8,.78,.85,-.13],[1,.48,.46,-.18]]
    const g=profile(rows.map(([u,b,f,o])=>[h*u,w*b,d*f,o*d]),.78,11,2)
    p.put('bone',g,x*s,y,z,[.09,tilt*.52,s*tilt])
  }
  const digits=[]
  for(let i=0;i<5;i++){
    const u=1.5-i
    const origin=i===4?[s*17,14,4]:[s*u*11,17,1-u*u]
    const base=i===4?[s*43,46,17]:[s*u*18,[80,83,79,73][i],5-u*u*1.6]
    digit(p,origin,base,i===4?7.1:7.3)
    digits.push(base)
  }
  distal()
  for(const [i,a] of digits.entries()){
    const u=1.5-i
    if(i===4){
      const b=[s*51,71,24],c=[s*48,92,28]
      digit(p,a,b,6.5);digit(p,b,c,5.3,true)
      continue
    }
    const l=[1,1.11,1,.78][i]
    const b=[a[0]+s*u*3.7,a[1]+l*40,a[2]+7]
    const c=[b[0]+s*u*1.6,b[1]+l*22,b[2]+9]
    const d=[c[0],c[1]+l*15,c[2]+10]
    digit(p,a,b,6.5);digit(p,b,c,5.2);digit(p,c,d,4.1,true)
  }
}

function foot(p,s){
  const {loft,ball,distal}=p
  loft('bone',[[-66,13,21,-35],[-58,22,37,-29],[-43,23,40,-27],[-26,19,32,-21],[-19,15,17,-15]],.82,14,2)
  ball('bone',0,-15,7,22,17,30,undefined,13)
  ball('bone',-s*11,-22,40,19,14,15,undefined,11)
  ball('bone',s*22,-40,36,14,16,24,undefined,11)
  for(let i=0;i<3;i++)ball('bone',s*(i-1)*15,-32+5*(1-i),57,10,13,15,[.35,0,0],10)
  const knuckles=[]
  for(let i=0;i<5;i++){
    const origin=[s*(i-1.7)*13,-29-i*3,i<3?59:43]
    const b=[s*(i-2)*20,-56,[139,143,136,123,105][i]]
    digit(p,origin,b,i===0?11.5:8.9)
    knuckles.push(b)
  }
  distal()
  for(let i=0;i<5;i++){
    const t=1-i*.07,a=knuckles[i],b=[a[0]-.8*s,a[1]+2,a[2]+29*t]
    digit(p,a,b,i?6.6:9.3)
    if(i===0)digit(p,b,[b[0]+s,-58,b[2]+21],8.1,true)
    else{
      const c=[b[0]-2*s,-55,b[2]+14*t]
      digit(p,b,c,5.5)
      digit(p,c,[c[0]-2*s,-56,c[2]+11*t],4.7,true)
    }
  }
}
