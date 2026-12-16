import * as T from 'three'

// All dimensions for the rigid pieces are millimetres, in the local frame of
// the bone. The robot never changes the joint locations or lengths of a clip.
export const finishes=[
  {name:'极地白',id:'pearl',shell:0xf1f4fb,inner:0x192438,metal:0x51627b,visor:0x061324,accent:0x39faff,trim:0xf44426,edge:0xb7c4d4},
  {name:'曜石黑',id:'onyx',shell:0x2a3340,inner:0x12131a,metal:0x5a636d,visor:0x080f1b,accent:0xbaff34,trim:0xdaff4a,edge:0x949d9e},
  {name:'落日橙',id:'orange',shell:0xff5823,inner:0x2a1b2a,metal:0x584359,visor:0x0a1022,accent:0xffee94,trim:0x5fe3ff,edge:0xffd8ad},
  {name:'夜隼',id:'falcon',shell:0x41577c,inner:0x141b2b,metal:0x23324c,visor:0x070a17,accent:0x02e5ff,trim:0xff7430,edge:0xcddeee}
]
export const defaultFinish=3

export function materials(){
  const standard=(metalness,roughness)=>new T.MeshStandardMaterial({metalness,roughness})
  return {
    shell:standard(.46,.31),inner:standard(.28,.48),metal:standard(.62,.29),
    visor:standard(.73,.19),accent:standard(.12,.21),trim:standard(.22,.34),edge:standard(.59,.31)
  }
}

const point=p=>new T.Vector3(...p)
const sides=[-1,1]
const reflect=(s,points)=>points.map(([x,y,z])=>[s*x,y,z])

// Bake the plates for each bone into a single flat-shaded buffer per finish.
// Short bevels catch the key light even at the editor's normal zoom.
function builder(root,mat){
  return function build(make){
    const group=new T.Group(), batches=new Map()
    root.add(group)
    let tip=false
    function face(m,a,b,c){
      const id=m+(tip?':tip':'')
      if(!batches.has(id))batches.set(id,[])
      const dst=batches.get(id)
      for(const p of [a,b,c])dst.push(p[0]*.001,p[1]*.001,p[2]*.001)
    }
    function cap(m,ring){
      for(let i=1;i+1<ring.length;i++)face(m,ring[0],ring[i],ring[i+1])
    }
    function join(m,lo,hi){
      for(let i=0;i<lo.length;i++){
        const j=(i+1)%lo.length
        face(m,lo[i],lo[j],hi[j]);face(m,lo[i],hi[j],hi[i])
      }
    }
    // Row: height, half width, half depth, depth offset, side offset, rake.
    function hull(m,rows,cut=.52){
      let prev
      for(const [y,w,d,z=0,x=0,rake=0] of rows){
        const ring=[[0,1],[cut,.89],[1,.43],[1,-.44],[cut,-.93],[-cut,-.93],
          [-1,-.44],[-1,.43],[-cut,.89]].map(([a,b])=>[x+a*w,y+rake*b,z+b*d])
        if(prev)join(m,prev,ring)
        else cap(m,ring.slice().reverse())
        prev=ring
      }
      cap(m,prev)
    }
    // Extrude an outline backwards from its exposed face. Preserve winding on
    // mirrored parts. Split the surface around a high point to create a ridge.
    function plate(m,points,axis=[0,0,1],depth=6,bevel=1.5,ridge=0){
      const n=point(axis).normalize()
      const center=points.reduce((c,p)=>c.add(point(p)),new T.Vector3()).multiplyScalar(1/points.length)
      const next=point(points[1]).sub(point(points[0]))
      const inward=center.clone().sub(point(points[0]))
      if(next.cross(inward).dot(n)<0)points=points.slice().reverse()
      const move=(v,d)=>point(v).addScaledVector(n,d).toArray()
      const base=points.map(p=>move(p,-depth))
      cap(m,base.slice().reverse())
      if(bevel>0){
        const wall=points.map(p=>move(p,-bevel))
        join(m,base,wall)
        const mid=points.map(p=>{
          const v=point(p)
          return v.lerp(center,Math.min(.28,bevel*1.4/Math.max(1,v.distanceTo(center)))).toArray()
        })
        join(m,wall,mid);points=mid
      }else join(m,base,points)
      if(ridge){
        const peak=move(center.toArray(),ridge)
        points.forEach((p,i)=>face(m,p,points[(i+1)%points.length],peak))
      }else cap(m,points)
    }
    // A stepped axle or bearing aligned with the transverse axis.
    function axle(m,x,y,z,r,len,n=10){
      const ring=(u,t)=>Array.from({length:n},(_,i)=>{
        const a=(i+.5)*Math.PI*2/n
        return [x+u,y+t*Math.cos(a),z+t*Math.sin(a)]
      })
      const d=Math.min(2.6,len*.2),a=ring(-len/2,r-d),b=ring(-len/2+d,r),
        c=ring(len/2-d,r),e=ring(len/2,r-d)
      cap(m,a.slice().reverse());join(m,a,b);join(m,b,c);join(m,c,e);cap(m,e)
    }
    make({hull,plate,axle,distal:()=>{tip=true}})
    for(const [key,positions] of batches){
      const [name,end]=key.split(':')
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geo.computeVertexNormals()
      const mesh=new T.Mesh(geo,mat[name])
      mesh.userData.tip=!!end
      group.add(mesh)
    }
    return group
  }
}

export function armor(root,mat){
  const make=builder(root,mat)
  const head=make(({hull,plate,axle})=>{
    // Crown, recessed smoked glass and the two halves of the swept brow.
    hull('inner',[[-105,41,47,19],[-67,78,78,9],[-28,94,93],[35,97,101],[81,79,81],[100,49,55]])
    hull('shell',[[9,99,103,-5,0,-12],[42,96,110,-7,0,-11],[82,75,94,-5],[104,44,61,-9],[109,33,45,-9]],.64)
    hull('visor',[[-56,79,87,12],[-31,88,111,5],[-6,95,114,5],[26,95,108,2]],.70)
    for(const s of sides){
      const front=(m,p,...rest)=>plate(m,reflect(s,p),[0,0,1],...rest)
      const side=(m,p,...rest)=>plate(m,reflect(s,p),[s,0,0],...rest)
      front('shell',[[0,3,123],[0,69,89],[51,67,80],[91,33,59],[99,16,51],[64,14,102]],9,2,7)
      front('edge',[[1,5,125],[64,17,104],[94,30,59],[91,20,63],[62,9,104],[0,-2,124]],5,1)
      // A continuous downward V reads as a visor even at thumbnail size.
      front('accent',[[0,-10,125],[48,0,116],[67,5,105],[94,14,64],[79,-7,89],[45,-19,116],[0,-25,125]],5,.7)
      front('metal',[[7,-33,117],[52,-23,108],[80,-11,82],[71,-51,77],[31,-91,87],[14,-81,104]],15,2,6)
      front('shell',[[80,-8,85],[89,-26,60],[60,-75,69],[22,-102,81],[43,-66,95]],13,2,6)
      for(let k=0;k<3;k++)front('visor',[[25,-39-9*k,115-k*3],[51,-32-9*k,109-k*2],
          [49,-37-9*k,109-k*2],[23,-44-9*k,115-k*3]],3,.3)
      side('metal',[[85,47,59],[88,80,-42],[73,53,-100],[70,-34,-94],[90,-67,6],[93,-35,44]],18,3,12)
      // Folded swept fins, with an inlaid strip along the leading edge.
      side('shell',[[94,1,25],[102,52,2],[126,134,-136],[116,34,-92],[107,-8,-30]],22,3,10)
      side('edge',[[105,47,5],[127,135,-137],[125,114,-121],[113,49,-19]],7,1)
      side('accent',[[113,31,4],[123,87,-83],[120,64,-59],[113,22,-5]],4,.4)
      side('metal',[[96,19,-20],[117,49,-138],[95,-13,-88],[90,-35,-24]],16,2,6)
      axle('inner',s*97,-8,-7,36,27)
      axle('edge',s*111,-8,-7,27,8)
      axle('visor',s*116,-8,-7,22,6)
      axle('accent',s*120,-8,-7,14,3)
      axle('metal',s*122,-8,-7,9,3)
      plate('metal',reflect(s,[[32,94,-71],[53,68,-93],[61,21,-105],[31,-10,-108],[15,6,-112]]),[0,0,-1],12,2)
    }
    plate('edge',[[0,-33,124],[20,-50,116],[18,-87,107],[0,-109,97],[-18,-87,107],[-20,-50,116]],[0,0,1],12,2,6)
    plate('metal',[[0,4,128],[21,67,100],[14,103,51],[-14,103,51],[-21,67,100]],[0,0,1],9,2,5)
    plate('trim',[[0,22,125],[9,61,113],[-9,61,113]],[0,0,1],4,.5)
    plate('accent',[[-25,18,-111],[25,18,-111],[21,11,-112],[-21,11,-112]],[0,0,-1],5,.5)
  })
  const collar=make(({hull})=>{
    hull('inner',[[-57,60,59],[26,56,54],[68,44,47]])
    for(const h of [-27,-6,15])hull('metal',[[h,62,58],[h+9,62,58]])
    hull('shell',[[-57,87,71],[-21,79,71],[-7,71,66]],.68)
    hull('accent',[[3,58,56],[9,58,56]])
  })
  const torso=make(({hull,plate})=>{
    hull('inner',[[-259,62,53],[-229,82,65],[-132,111,76],[-58,158,95],[17,144,86],[54,75,62]])
    hull('metal',[[-180,94,81],[-125,130,87],[-57,166,104],[13,161,88],[37,122,78]])
    for(const s of sides){
      const front=(m,p,...rest)=>plate(m,reflect(s,p),[0,0,1],...rest)
      const rear=(m,p,...rest)=>plate(m,reflect(s,p),[0,0,-1],...rest)
      // An open V frames the reactor, with a second row of rib plates.
      front('shell',[[9,-30,124],[51,14,109],[139,23,71],[174,-10,65],[140,-85,82],[65,-126,109],[38,-92,127]],30,3,17)
      front('edge',[[10,-30,129],[47,10,116],[135,26,77],[164,8,74],[77,-6,116],[29,-42,136]],12,2,4)
      front('inner',[[51,-55,138],[155,-11,96],[142,-43,101],[70,-75,134]],11,2)
      front('accent',[[54,-56,140],[144,-20,103],[133,-33,107],[66,-66,137]],5,.7)
      front('trim',[[129,-53,108],[148,-44,99],[140,-61,96],[121,-70,104]],6,1)
      front('metal',[[19,-147,99],[116,-103,87],[112,-138,77],[49,-188,81],[10,-175,98]],16,2,6)
      front('edge',[[46,-173,90],[111,-127,82],[95,-151,79],[49,-182,86]],8,1)
      // Split collar stands proud of the chest and behind the jaw.
      plate('shell',reflect(s,[[64,24,79],[82,89,12],[99,118,-78],[121,52,-108],[131,11,37]]),[s,1,0],18,2,5)
      // Twin high-mounted cooling vanes, flared out to leave the arms free.
      rear('inner',[[42,43,-92],[114,48,-87],[131,-66,-125],[91,-134,-117],[52,-102,-112]],52,3,22)
      rear('shell',[[48,26,-131],[106,36,-122],[125,-43,-155],[78,-92,-156],[43,-67,-143]],36,3,9)
      rear('visor',[[55,-4,-147],[103,9,-146],[107,-42,-164],[78,-74,-166],[58,-58,-166]],14,2)
      for(let k=0;k<3;k++)rear('accent',[[61,-15-13*k,-156-7*k],[101,-6-13*k,-154-7*k],[99,-13-13*k,-159-7*k],[63,-22-13*k,-161-7*k]],6,.55)
      const fin=(m,p,...rest)=>plate(m,reflect(s,p),[s,0,-.24],...rest)
      fin('metal',[[78,8,-79],[133,111,-162],[219,164,-303],[149,26,-235],[110,-61,-133]],25,3,9)
      fin('shell',[[83,43,-74],[139,138,-178],[219,164,-304],[157,83,-199],[113,20,-119]],23,2,7)
      fin('edge',[[135,131,-168],[215,164,-299],[178,140,-239],[139,119,-180]],10,1.2)
      fin('accent',[[128,46,-152],[207,138,-280],[180,90,-239],[134,33,-167]],9,1)
      fin('shell',[[95,-8,-91],[179,2,-246],[127,-78,-188],[88,-113,-126]],25,3,7)
      fin('trim',[[146,-17,-175],[175,-4,-229],[167,-22,-219],[148,-36,-187]],12,1)
    }
    plate('visor',[[-57,-38,134],[0,-14,133],[57,-38,134],[49,-91,130],[0,-148,108],[-49,-91,130]],[0,0,1],30,3,4)
    plate('edge',[[-42,-50,140],[42,-50,140],[0,-122,126]],[0,0,1],10,2)
    plate('inner',[[-35,-54,142],[35,-54,142],[0,-113,132]],[0,0,1],6,1)
    plate('accent',[[-27,-59,144],[27,-59,144],[0,-104,138]],[0,0,1],6,1,3)
    plate('shell',[[-38,40,-107],[38,40,-107],[41,-87,-136],[0,-166,-89],[-41,-87,-136]],[0,0,-1],35,3,12)
    for(let j=0;j<4;j++)plate('inner',[[-23,6-j*21,-134-j*4],[23,6-j*21,-134-j*4],[19,-3-j*21,-136-j*4],[-19,-3-j*21,-136-j*4]],[0,0,-1],8,1)
  })
  const waist=make(({hull,plate})=>{
    hull('inner',[[0,74,59],[94,79,62],[156,76,62],[232,91,73]])
    for(const h of [79,141,203]){
      hull('metal',[[h-8,75,66,0,0,-14],[h+13,93,75,0,0,-15],[h+50,93,72,0,0,-13]])
      for(const s of sides){
        plate('shell',reflect(s,[[0,h-12,89],[67,h+5,72],[91,h+32,32],[80,h+52,50],[0,h+36,87]]),[0,0,1],17,2,6)
        plate('metal',reflect(s,[[0,h-14,94],[34,h+1,89],[28,h+41,93],[0,h+34,98]]),[0,0,1],9,1,2)
        plate('edge',reflect(s,[[33,h+2,91],[72,h+12,76],[84,h+26,55],[38,h+9,91]]),[0,0,1],5,.8)
        plate('shell',reflect(s,[[11,h,-89],[80,h+11,-67],[87,h+50,-55],[14,h+44,-82]]),[0,0,-1],14,2,7)
      }
      hull('inner',[[h,25,18,-84],[h+48,24,19,-83]])
      plate('accent',[[-13,h+10,-104],[13,h+10,-104],[10,h+16,-104],[-10,h+16,-104]],[0,0,-1],6,.5)
    }
  })
  const hip=make(({hull,plate})=>{
    hull('inner',[[-81,46,49],[-37,124,73],[39,118,88],[66,93,65]])
    hull('metal',[[10,120,84],[33,131,96],[62,115,87]])
    for(const s of sides){
      plate('shell',reflect(s,[[16,29,104],[122,48,60],[138,16,47],[114,-53,51],[40,-16,90]]),[0,0,1],26,3,8)
      plate('edge',reflect(s,[[52,28,99],[126,45,62],[120,29,71],[60,15,100]]),[0,0,1],7,1)
      plate('shell',reflect(s,[[14,32,-95],[103,32,-73],[128,-4,-60],[89,-46,-76],[27,-41,-77]]),[0,0,-1],21,3,8)
    }
    plate('metal',[[-44,25,98],[0,53,103],[44,25,98],[27,-53,78],[0,-75,66],[-27,-53,78]],[0,0,1],23,2,11)
    plate('accent',[[-22,27,115],[22,27,115],[15,16,115],[-15,16,115]],[0,0,1],9,1)
  })
  const limbs=[5,9,13,17].map(start=>limb(make,start))
  return {head,collar,torso,waist,hip,limbs}
}

// Limb frames point down the limb. +Z is the leading surface of the armour.
// The tread and toe ramp are built around the ankle with the world up axis.
function limb(make,start){
  const leg=start>=13
  const s=start===5||start===13?-1:1
  const top=make(({hull,plate,axle})=>{
    const front=(m,p,...rest)=>plate(m,reflect(s,p),[0,0,1],...rest)
    const side=(m,p,...rest)=>plate(m,reflect(s,p),[s,0,0],...rest)
    if(leg){
      hull('inner',[[-40,42,45],[26,73,73],[118,74,72],[258,55,61],[406,45,46],[455,43,42]])
      hull('shell',[[45,68,79,4],[88,78,83,4,0,17],[176,71,82,5,0,25],[310,54,61,4,0,27],[335,47,51,0,0,19]])
      front('metal',[[-46,92,86],[3,117,101],[53,74,82],[36,252,81],[12,311,78],[-23,287,78]],18,3,5)
      front('edge',[[4,117,106],[48,78,87],[30,155,99],[8,185,108]],7,1)
      front('inner',[[-20,183,101],[9,199,104],[10,261,95],[-11,254,95]],14,1)
      front('accent',[[-15,194,103],[-7,199,105],[-4,245,99],[-11,241,99]],6,.5)
      side('metal',[[58,39,42],[82,62,-69],[87,182,-53],[65,283,-18],[75,196,59]],24,4,9)
      side('trim',[[87,88,11],[90,100,-47],[89,117,-45],[88,104,15]],7,1)
      side('accent',[[87,136,4],[92,142,-13],[90,185,-11],[78,232,7]],7,1)
      for(const h of [340,371])hull('metal',[[h,48,50],[h+17,48,50]])
    }else{
      hull('inner',[[-59,41,48],[-27,65,67],[36,64,68],[129,55,55],[219,42,43],[309,33,31]])
      axle('metal',0,0,0,58,132)
      // The overlapping shoulder cap sweeps backwards to keep the hands clear.
      hull('shell',[[-84,39,45,-15,14],[-65,84,87,-6,14,10],[-12,96,99,-14,15,16],[32,88,98,-17,23,13],[85,67,77,-5,16,10]],.64)
      front('shell',[[-70,-44,58],[23,-79,79],[95,-53,57],[128,22,37],[63,63,70],[1,53,90]],30,3,18)
      front('edge',[[-65,-45,61],[20,-82,77],[95,-56,57],[124,-4,49],[38,-33,99],[-25,-18,90]],16,2,7)
      front('visor',[[-15,6,103],[28,-11,109],[114,12,58],[83,32,76],[26,17,108]],9,1.5)
      front('accent',[[7,6,109],[27,-3,112],[103,15,69],[89,22,76],[25,10,111]],6,.8)
      side('shell',[[65,-65,55],[58,-71,-68],[120,-11,-144],[133,33,-69],[122,53,34]],31,3,13)
      side('metal',[[107,29,50],[119,12,-95],[111,86,-52],[90,117,27]],23,3,9)
      side('trim',[[126,34,20],[131,24,-38],[127,39,-45],[123,50,18]],7,1)
      hull('metal',[[101,55,59],[116,58,60],[191,51,52],[214,43,47]],.66)
      hull('shell',[[122,58,63,0,0,13],[139,59,65,0,0,14],[198,50,54,0,0,9]])
      front('inner',[[-34,129,53],[-18,115,67],[13,131,67],[22,200,56],[-24,194,55]],12,1.5,4)
      hull('metal',[[225,43,46],[240,43,46]])
    }
  })
  const lower=make(({hull,plate,axle})=>{
    const front=(m,p,...rest)=>plate(m,reflect(s,p),[0,0,1],...rest)
    const side=(m,p,...rest)=>plate(m,reflect(s,p),[s,0,0],...rest)
    const r=leg?54:43
    axle('inner',0,0,0,r,2*r)
    axle('metal',s*r,0,0,r*.80,16)
    axle('edge',s*(r+9),0,0,r*.58,8)
    axle('visor',s*(r+14),0,0,r*.41,6)
    axle('accent',s*(r+18),0,0,r*.22,4)
    axle('metal',-s*r,0,0,r*.75,10)
    axle('visor',-s*(r+6),0,0,r*.45,5)
    if(leg){
      hull('inner',[[1,47,58],[100,59,67],[213,55,62],[329,38,40],[435,34,35]])
      hull('metal',[[49,54,59],[117,75,87,-8,0,19],[196,68,78,-9],[309,48,55],[367,47,58]])
      hull('shell',[[78,56,73],[133,73,89,-2],[216,63,81,0,0,17],[316,46,60,3],[366,54,64],[396,45,56]],.58)
      front('shell',[[-52,74,46],[0,32,76],[56,64,51],[43,190,73],[0,295,78],[-47,174,69]],23,3,12)
      front('metal',[[-29,105,90],[5,121,103],[38,95,83],[28,222,84],[0,332,78],[-19,233,83]],19,2,6)
      front('accent',[[0,139,109],[17,124,105],[10,218,99],[0,289,87],[-4,202,101]],7,1)
      front('edge',[[-47,-12,49],[0,-66,50],[51,-29,47],[52,39,64],[0,94,94],[-48,51,68]],27,3,19)
      front('shell',[[-42,1,65],[0,-34,82],[41,-11,63],[32,34,86],[0,72,97],[-32,38,81]],19,2,8)
      front('inner',[[-26,15,88],[0,24,97],[25,14,89],[0,48,101]],6,1)
      side('metal',[[57,68,-13],[72,72,-94],[80,161,-132],[66,275,-57],[71,195,14]],20,2,8)
      side('trim',[[78,93,-66],[77,86,-30],[82,100,-24],[82,109,-66]],8,1)
      side('edge',[[74,119,32],[65,140,-26],[73,224,5],[53,325,38]],12,2)
      hull('inner',[[387,41,42],[426,42,42]])
      hull('metal',[[393,45,47],[404,45,45]])
    }else{
      hull('inner',[[2,37,39],[78,53,54],[190,41,43],[270,33,34]])
      hull('shell',[[29,52,56],[58,69,77,0,0,15],[121,65,71,3],[203,48,55,2,0,14],[222,44,45,1,0,8]],.66)
      side('shell',[[47,67,49],[67,-12,-110],[76,99,-81],[51,207,-32],[51,194,28]],45,2,9)
      side('edge',[[54,54,60],[73,2,-87],[75,67,-58],[64,110,39]],16,2,5)
      side('visor',[[74,83,-48],[79,79,19],[67,155,5],[59,205,-19]],9,2)
      side('accent',[[80,85,-23],[83,81,1],[70,145,0],[62,189,-17]],4,.7)
      front('metal',[[-51,80,68],[2,56,95],[54,85,66],[18,192,68],[-29,166,75]],32,2,7)
      front('trim',[[-22,84,97],[7,68,101],[23,82,94],[-9,98,99]],6,1)
      front('edge',[[-19,110,97],[-7,122,96],[0,171,80],[-13,159,83]],13,1)
      hull('metal',[[213,42,48],[227,47,48],[241,43,43]])
      hull('accent',[[226,47,49],[232,46,47]])
    }
  })
  const end=make(({hull,plate,distal})=>{
    if(leg){
      hull('inner',[[-65,52,115,44],[-56,62,129,44],[-26,61,124,43],[14,50,77,8],[52,41,46,0]])
      hull('shell',[[-48,63,115,37],[-19,63,111,41],[22,48,62,17],[39,43,45,4]])
      hull('metal',[[-67,60,126,45],[-56,65,130,45],[-47,64,129,45]])
      for(const q of sides){
        plate('edge',reflect(q,[[49,29,44],[57,2,89],[62,-26,110],[67,-23,15],[50,24,-37]]),[q,0,0],16,2,6)
        plate('accent',reflect(q,[[60,-37,-38],[67,-37,93],[66,-44,79],[61,-44,-37]]),[q,0,0],6,.5)
      }
      distal()
      hull('shell',[[-47,60,57,118],[-32,64,62,119],[-5,49,46,111],[6,37,27,98]],.69)
      hull('metal',[[-64,54,52,122],[-49,60,59,122],[-38,61,60,122]],.7)
    }else{
      hull('inner',[[-10,34,37],[16,43,43],[63,49,46],[93,41,38]])
      hull('shell',[[13,43,40],[33,52,48],[74,49,44],[86,44,40]])
      plate('metal',reflect(s,[[42,9,22],[51,38,-30],[52,83,-27],[55,96,20]]),[s,0,0],17,2,7)
      hull('inner',[[32,21,20,32,-29*s],[53,27,27,39,-29*s],[86,20,21,35,-28*s]])
      distal()
      for(let k=0;k<4;k++){
        const z=(k-1.5)*23,h=109+Math.sin(k)*6
        hull('inner',[[68,40,11,z],[h,43,11,z],[h+9,32,9,z]])
        hull('metal',[[77,12,11,z,s*36],[h,12,11,z,s*36],[h+4,9,9,z,s*32]])
      }
    }
  })
  return {top,lower,end,leg,start}
}
