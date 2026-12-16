import {BufferGeometry,Float32BufferAttribute,Vector3,CatmullRomCurve3} from 'three'

const {PI,sin,cos,exp}=Math
const V=(x,y,z)=>new Vector3(x,y,z)
const tau=2*PI

function mesh(positions,indices){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

// Sweep a flattened shaft around a changing centreline. Each control stores
// lateral and vertical radii separately so the neck, angle and shaft can twist.
function sweep(put,material,s,rows,steps=34,n=12,costal=false){
  const line=new CatmullRomCurve3(rows.map(([x,y,z])=>V(s*x,y,z)),false,'catmullrom',.45)
  const section=new CatmullRomCurve3(rows.map(([,,,w,h])=>V(w,h,0)),false,'catmullrom',.36)
  const points=[],idx=[]
  let up=V(0,1,0)
  for(let j=0;j<=steps;j++){
    const t=j/steps,p=line.getPoint(t),axis=line.getTangent(t)
    if(costal)up.lerp(V(0,1,0),.07)
    const tangent=V().crossVectors(up,axis).normalize()
    up=V().crossVectors(axis,tangent).normalize()
    const r=section.getPoint(t)
    for(let i=0;i<n;i++){
      const a=tau*i/n,h=sin(a),b=cos(a)
      const concavity=costal?1.14*s*sin(PI*t)*exp(-(((h+.62)/.27)**2)):0
      const v=p.clone().addScaledVector(tangent,r.x*b*(1+.18*h)-concavity).addScaledVector(up,r.y*h)
      points.push(...v.toArray())
      if(j){
        const k=(j-1)*n+i,l=(j-1)*n+(i+1)%n
        idx.push(k,l,k+n,l,l+n,k+n)
      }
    }
  }
  // Keep the end faces independent so that their normals stay planar.
  const a=points.length/3,e=a+n
  points.push(...points.slice(0,3*n),...points.slice(-3*n))
  for(let j=1;j<n-1;j++)idx.push(a,a+j+1,a+j,e,e+j,e+j+1)
  put(material,mesh(points,idx))
}

// Maximum span, anterior end of the ossified portion, then a separate costal
// cartilage. Ribs 8 to 10 meet the cartilage directly above, forming the arch.
const maleRibs=[
  [69,[35,-29,36],[[29,-27,43],[22,-24,53]]],
  [88,[45,-59,49],[[34,-54,58],[16,-52,64]]],
  [102,[48,-91,59],[[33,-84,66],[13,-81,69]]],
  [114,[52,-121,66],[[34,-111,72],[14,-107,74]]],
  [124,[56,-151,68],[[40,-140,76],[25,-132,78],[15,-130,79]]],
  [133,[63,-181,68],[[44,-164,76],[29,-153,80],[13,-149,80]]],
  [140,[72,-208,65],[[52,-193,74],[33,-175,81],[14,-162,81]]],
  [143.85,[85,-230,57],[[65,-220,69],[49,-205,76],[32,-177,81]]],
  [143.4,[102,-249,43],[[81,-242,61],[63,-231,69],[49,-205,76]]],
  [139,[117,-259,22],[[101,-263,42],[87,-257,55],[75,-239,64]]],
  [124,[119,-248,-7]],
  [91,[92,-235,-54]]
]
// The second profile has a higher inferior margin, shorter costal cartilages
// and a distinct lower taper. Both profiles share all twelve vertebral levels.
const femaleRibs=[
  [63,[31,-27,29],[[25,-24,38],[19,-22,45]]],
  [81,[40,-55,37],[[28,-50,46],[14,-48,51]]],
  [94,[43,-84,44],[[29,-78,51],[11,-74,54]]],
  [105,[47,-112,49],[[31,-103,55],[12,-98,57]]],
  [115,[50,-141,52],[[36,-130,57],[22,-122,60],[13,-119,61]]],
  [124,[55,-169,52],[[39,-153,58],[25,-141,61],[11,-137,62]]],
  [130,[63,-195,48],[[45,-181,56],[28,-162,62],[12,-149,63]]],
  [131,[74,-215,41],[[57,-204,51],[43,-191,57],[28,-163,62]]],
  [129,[87,-231,30],[[71,-226,43],[55,-215,50],[43,-191,57]]],
  [120,[99,-240,11],[[90,-244,28],[76,-238,37],[66,-223,46]]],
  [108,[104,-236,-19]],
  [81,[81,-227,-56]]
]
function rib(put,s,index,female){
  const [span,[x,y,z],cartilage]=(female?femaleRibs:maleRibs)[index]
  const h=5-18.5*index,back=-51-29*sin(PI*index/11)
  const tip=index>=10
  const angle=back-(index===11?20:31)
  const gauge=female?.925:1
  const section=rows=>rows.map(([x,y,z,w,d])=>[x,y,z,w*gauge,d*gauge])
  const base=13+index*.53
  // The inferior scapular angle leaves less room for the posterior shaft
  // on the compact frame. Move the bend, keeping the vertebral facets fixed.
  const bladeClearance=(female?[0,0,0,0,0,0,3.6,2.6]:[0,0,0,0,0,0,1.5])[index]??0
  const path=[
    [base-2,h+1,back-4,4,5.5],[base+5,h+1.8,back-7,5,6.2],
    [28,h+1.6,back-14,3.5,4],[37,h,back-20,5,5.6],
    [span*.46+17,h-2.3,angle+1+bladeClearance,3.9,6.6]
  ]
  if(!tip){
    const f=index/9
    path.push([span*.81,h-(h-y)*.15,angle*.843+(female?4:1),4.2,6.8],
      [span*.963,h-(h-y)*.33,angle*.48,3.9,7.5],
      [span,h-(h-y)*(.53+.043*f),(angle+z)*.5,3.6,7.15],
      [span-(span-x)*.18,h-(h-y)*.778,z*.49,3.55,6.5],
      [x+(span-x)*.51,y+(h-y)*.066,z*.811,3.85,6.15],
      [x+(span-x)*.21,y+(h-y)*.008,z*.955,4.3,6.3],
      [x-.7,y+.18,z+.25,5.15,6.6])
    if(!index)for(const q of path.slice(4)){q[3]*=1.48;q[4]*=.7}
    const start=[x+2.4,y-.35,z-1.25,5.2,6.35]
    const middle=[x-3.5,y+.12,z+2,5.4,6.4]
    sweep(put,'cartilage',s,section([start,middle,...cartilage.map(q=>[...q,5.1,5.8])]),18,10)
  }else{
    if(index===10)path.push([span*.765,h-12,angle+8,3.8,6.25],
      [span*.91,h-(h-y)*.47,-63,3.6,6.2],[span*.988,h-(h-y)*.79,z-24,3.2,5.4],[x,y,z,1.65,2.4])
    else path.push([span*.83,h-12,-73,3.9,5.6],[span*.942,h-(h-y)*.72,-64,3.1,4.1],[x,y,z,1.55,2.35])
    sweep(put,'cartilage',s,[[x,y,z,1.8,2.6],[x+(index===10?-.52:2.4),y-2,z+3,1.2,1.85],
      [x+(index===10?-1:4),y-3,z+4,.32,.42]],5,8)
  }
  sweep(put,'bone',s,section(path),tip?29:42,12,true)
}

// Clavicular curvature is independent of the height and width of the sternum.
// Keep the medial facet on the manubrium and the lateral end on the acromion.
function clavicle(put,s,female){
  const shaft=female?[
    [8,-9,46,5,6],[12,-9,48,9,8],[21,-9,49,9,8.5],[32,-7,51,8,7],
    [51,-4,54,7,6],[71,1,50,6,5.8],[94,10,36,6,5.8],[113,17,19,7,5.9],
    [132,21,11,9,5.4],[144,22,12,10.8,5],[153,21,14,8.8,4],[155,21,14,5,3]
  ]:[
    [10,-10,55,6,7],[14,-10,57,11,10],[24,-10,59,11,10],[34,-9,61,9,8.3],
    [56,-8,64,8,7],[79,-3,60,7,6.6],[105,10,43,7,6.7],[126,19,25,8,6],
    [148,23,14,10,5.8],[161,25,14,12,5.5],[169,25,16,10,4.5],[172,24,16,6,3]
  ]
  const end=shaft.at(-1),medial=shaft[0]
  sweep(put,'bone',s,shaft,40)
  sweep(put,'joint',s,[[medial[0]-1,-10,medial[2],4,6],shaft[0],shaft[1]],6,10)
  sweep(put,'joint',s,[shaft.at(-2),[end[0],end[1],end[2],9,4],
    [end[0]+3,end[1]+.5,end[2],7,3.5]],6,10)
}

export function thorax(make,female=false){
  return make(({put,loft})=>{
    for(const s of [-1,1]){
      for(let i=0;i<12;i++)rib(put,s,i,female)
      scapula(put,s,female)
      clavicle(put,s,female)
    }
    // Preserve the sternal angle while bringing the breastbone towards the
    // spine. The upper and lower ends shift by different amounts.
    const width=female?.87:1,height=female?.918:1,thickness=female?.91:1
    const depth=z=>female?44+(z-68)*.55:52+(z-68)*.839
    const sternum=(mat,rows,...opts)=>loft(mat,rows.map(([y,w,d,z,x=0])=>
      [y*height,w*width,d*thickness,depth(z),x*width]),...opts)
    const ridge=(s,rows,n,k)=>sweep(put,'ridge',s,rows.map(([x,y,z,w,h])=>
      [x*width,y*height,depth(z)+(z>85?(female?2.62:1):0),w*width,h*height]),n,k)
    sternum('bone',[[-52,15,6.3,82],[-44,17,7,79],[-29,24,8,74],[-24,25,8,72],
      [-17,22.5,7,70],[-10,20,6.5,68],[-7,14,5,68]],.73,28)
    for(const s of [-1,1])ridge(s,[[0,-9,69,3.8,2],[8,-8,69,4.7,3.5],
      [17,-5,68,5,4.7],[23,-8,67,4.7,5.7],[25,-15,67,3.5,4.5]],15,9)
    sternum('cartilage',[[-56,16,6,83],[-51,16,7,82]],.69)
    sternum('bone',[[-166,11,6,101],[-158,13,6.6,101],[-151,13,7,101],[-140,16.7,6.7,100],
      [-131,15,6.7,99],[-119,16,6.6,98],[-108,14,6.4,95],[-95,15.1,6,92],[-82,13.3,6,88],
      [-69,14,6,85],[-57,16,7,83],[-54,14,6,83]],.72,24,2)
    for(const [y,z,w] of [[-55,89,15],[-82,93.7,13],[-108,101,13.7],[-131,105,14.5]]){
      ridge(1,[[-w,y,z-2,1,1],[-w*.6,y+.48,z,1.25,1.6],[0,y+1.1,z+.34,1.14,1.3],
        [w*.6,y+.48,z,1.25,1.6],[w,y,z-2,1,1]],13,8)
    }
    sternum('bone',[[-193,1,1,95,3],[-189,3,2,97,2],[-181,5,3,99],
      [-174,6.8,4,101],[-166,7.4,4.6,102],[-164,6,4,102]],.83,16,2)
  })
}

// The narrow, curved scapular blade has a shallow subscapular fossa facing the
// ribs. Its spine stands proud on the opposite face and continues to the acromion.
function scapula(put,s,female){
  // Translate the lateral column toward the new socket. Leave clearance for
  // the posterior ribs and raise the inferior angle on the smaller blade.
  const shape=([x,y,z,w=0,h=0])=>{
    if(!female)return [x,y,z,w,h]
    const shift=5+12.4*Math.min(1,Math.max(0,(x-61)/92))
    return [x-shift,y*.915,z<0?z*.963:z*.89,w*.92,h*.92]
  }
  const edge=rows=>new CatmullRomCurve3(rows.map(shape).map(([x,y,z])=>V(s*x,y,z)),false,'catmullrom',.53)
  const medial=edge([[63,6,-91],[61,-9,-98],[60,-29,-106],[63,-58,-115],
    [70,-85,-116],[79,-112,-115],[90,-133,-114],[97,-142,-110]])
  const lateral=edge([[127,-6,-43],[149,-8,-22],[143,-25,-38],[132,-52,-69],
    [121,-75,female?-94:-87],[113,-99,female?-111:-103],
    [106,-128,-114],[97,-142,-110]])
  const blade=(u,v)=>{
    const a=medial.getPoint(v),b=lateral.getPoint(v)
    const w=sin(PI*u)*(1-v)
    const q=a.lerp(b,u)
    q.z-=w*(22+(female?6:9)*sin(PI*v))
    // Seat the medial margin outside the posterior angles of ribs 5–7.
    const lower=exp(-(((q.y+97)/31)**2))
    q.z-=lower*exp(-((u*6)**2))*(female?4.15:1.15)
    q.y+=4*w*sin(2*PI*u-.45)-4*w
    q.x+=s*3.2*w
    return q
  }
  const pts=[],idx=[],n=22,rows=28
  for(const back of [false,true]){
    const base=pts.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/rows
      const p=blade(u,v)
      const border=2.4*exp(-(((1-u)*8)**2))+1.65*exp(-((u*11)**2))
      const ridge=3.3*exp(-(((v-.26+.23*u)*15)**2))
      const grooves=sin(PI*u)*sin(PI*v)*(1.05*sin(17*u+14*v)+.42*sin(32*u+22*v))
      const d=(back?1:-1)*(1.5+border+grooves*.41)+(back?ridge:0)
      p.z-=d;p.x+=s*d*(.18+.5*u)
      if(back)p.z+=.72*exp(-(((p.y+100)/55)**2))
      pts.push(...p.toArray())
      if(i&&j){
        const k=base+j*(n+1)+i
        const f=[k-n-2,k-n-1,k,k-n-2,k,k-1]
        idx.push(...((s===1)===back?f:f.reverse()))
      }
    }
  }
  const rim=[],N=(n+1)*(rows+1)
  for(let i=0;i<n;i++)rim.push(i)
  for(let j=0;j<rows;j++)rim.push(n+j*(n+1))
  for(let i=n;i>0;i--)rim.push(rows*(n+1)+i)
  for(let j=rows;j>0;j--)rim.push(j*(n+1))
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length],f=[a,b,b+N,a,b+N,a+N]
    idx.push(...(s===1?f:f.reverse()))
  }
  put('bone',mesh(pts,idx))
  const sweepSide=(mat,rows,steps)=>sweep(put,mat,s,rows.map(shape),steps,10)
  sweepSide('ridge',[[61,-30,-107,2,2],[77,-28,-109,6,5],[104,-18,-100,10,7],
    [123,-9,-85,11,8],[140,1,-67,13,7],[159,15,-47,13,6],
    [178,23,-28,12,6],[186,27,-7,12,5],[183,27,11,9,5],[175,26,15,6,4]],37)
  // Neck of the scapula and the forward-curving coracoid process.
  sweepSide('bone',[[119,-14,-64,12,11],[136,-15,-47,14,12],
    [147,-10,-25,12,14],[151,-3,-13,10,15],[152,-1,-3,6,10]],19)
  sweepSide('ridge',[[121,-6,-51,5,5],[133,8,-35,7,7],[132,13,-11,7,6],
    [132,11,10,6,6],[139,8,22,6,5],[146,3,30,5,5],[149,1,31,3,3]],23)
  sweepSide('ridge',[[99,-141,-111,2,2],[108,-114,female?-113:-109,4,4],[119,-80,female?-100:-91,5,5],
    [130,-53,-71,5,6],[144,-26,-37,6,7],[154,-15,-10,5,8]],25)
  // Pear-shaped glenoid. The lip is farther lateral than the hollow centre.
  const bowl=[],tri=[],count=24
  const shoulder=female?165:184,radius=female?19.3:21
  const size=radius/21
  const profile=[[0,0],[.42,.6],[.78,2],[.98,4.8],[1.07,3],[1,-2],[.66,-9],[0,-15]]
  for(const [j,[r,relief]] of profile.entries())for(let i=0;i<count;i++){
    const a=tau*i/count,y=r*18*size*cos(a),z=r*(12-2.4*cos(a))*sin(a)*size
    const x=shoulder-radius+relief*size
    bowl.push(s*(x-.12*y-.18*z),y,z-4*size)
    if(j){
      const k=(j-1)*count+i,l=(j-1)*count+(i+1)%count
      const f=[]
      if(j>1)f.push(k,l,l+count)
      if(j<profile.length-1)f.push(k,l+count,k+count)
      tri.push(...(s===1?f.reverse():f))
    }
  }
  put('joint',mesh(bowl,tri))
}
