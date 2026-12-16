import * as T from 'three'

const {sin,cos,PI}=Math
const v=(x,y,z)=>new T.Vector3(x,y,z)
const curve=(seq,loop=false)=>new T.CatmullRomCurve3(
  seq.map(p=>v(...p)),loop,'catmullrom',.44
)
const sample=(n,fn)=>Array.from({length:n+1},(_,j)=>fn(j/n))

// Closed contour through a stack of cross-sections, with independent
// section axes. End caps face out and both sides of each blade are solid.
function sculpt(n,k,at){
  const xyz=[],idx=[]
  for(let j=0;j<=k;j++){
    for(let i=0;i<n;i++){
      xyz.push(...at(i/n,j/k))
      if(!j)continue
      const l=(j-1)*n+i,r=(j-1)*n+(i+1)%n
      idx.push(l,r,r+n,l,r+n,l+n)
    }
  }
  for(let i=1;i<n-1;i++)idx.push(0,i+1,i,n*k,n*k+i,n*k+i+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(idx)
  // Mirroring a left/right pair reverses the surface orientation.
  let volume=0
  const a=v(),b=v(),c=v()
  for(let i=0;i<idx.length;i+=3){
    a.fromArray(xyz,3*idx[i]);b.fromArray(xyz,3*idx[i+1]);c.fromArray(xyz,3*idx[i+2])
    volume+=a.dot(b.cross(c))
  }
  if(volume<0)g.setIndex(idx.reverse())
  g.computeVertexNormals()
  return g
}

// Variable-radius curved spurs, ridges and arches.
function sweep(put,name,rows,steps=12,sides=9){
  const rail=curve(rows)
  const radii=curve(rows.map(([,,,a,b=a])=>[a,b,0]))
  const axes=rail.computeFrenetFrames(steps,false)
  put(name,sculpt(sides,steps,(u,t)=>{
    const i=Math.round(t*steps),a=u*PI*2
    const r=radii.getPoint(t)
    return rail.getPointAt(t)
      .addScaledVector(axes.normals[i],r.x*cos(a))
      .addScaledVector(axes.binormals[i],r.y*sin(a)).toArray()
  }))
}

function wing({put,ball,tube},s,female){
  // From the sacroiliac surface around the fossa to the anterior spines.
  // Vary the flare and height of the iliac blades independently of the
  // acetabular centres, so a pose can keep both planted feet in place.
  const crest=curve(female?
    [[36,78,-81],[51,99,-79],[88,118,-59],[119,117,-36],
     [148,103,-11],[154,86,11],[151,69,35],[140,65,41]]:
    [[31,82,-84],[46,110,-78],[80,133,-62],[108,135,-45],
     [130,121,-18],[139,99,8],[134,80,33],[125,75,39]])
  const base=curve([[47,45,-68],[60,51,-41],[67,44,-25],[67,26,-21],
    [72,15,-18],[85,18,-2],[91,29,22],[102,44,27]])
  function blade(t,h,depth=0){
    const top=crest.getPoint(t),foot=base.getPoint(t)
    const p=foot.lerp(top,h)
    const a=t*1.76-1.54,rad=sin(PI*h),fan=sin(t*PI)
    const hollow=rad*(fan*(female?8:12)+3)
    p.x+=cos(a)*(depth-hollow)+sin(t*PI*3)*rad*3
    p.z+=sin(a)*(depth-hollow)+rad*(4+fan*7)
    p.x*=s
    return p.toArray()
  }
  put('bone',sculpt(52,27,(u,t)=>{
    const a=2*PI*u,h=.5-.5*cos(a)
    const d=5.6+13*(1-h)**3+4*h**5+5*(1-t)**2
    return blade(t,h,Math.sign(sin(a))*Math.abs(sin(a))**.59*d)
  }))
  tube('ridge',sample(29,t=>blade(t,.988,0)),4.6,40,10)
  tube('bone',sample(18,t=>blade(.15+t*.73,.20+t*.04,-10)),3.3,22,8)
  tube('bone',sample(15,t=>blade(.064+.85*t,.46+t*.21,6.6)),2.25,19,7)
  ball('bone',s*45,76,-67,19,32,20,[.29,0,-s*.24])
  ball('ridge',...blade(1,.965),8.4,7,8)
  ball('bone',s*102,42,24,10,14,9)
  // The ischial and pubic rami surround an open obturator foramen.
  const ramus=(seq,n)=>sweep(put,'bone',seq.map(([x,...r])=>[x*s,...r]),n,14)
  if(female){
    ramus([[80,30,-9,17],[71,9,-17,20],[69,-11,-17,17],[67,-35,-16,12],
      [68,-56,-9,15],[60,-67,9,15],[39,-53,38,9],[17,-34,59,10],[8,-23,65,9]],35)
    ramus([[77,11,8,16],[70,3,27,14],[55,-3,48,10],[33,-10,64,10],[12,-13,70,12],[6,-23,69,9]],21)
    ball('bone',s*9,-23,68,8,16,10,[.1,0,-s*.11])
    ball('ridge',s*62,-61,1,15,14,15)
  }else{
    ramus([[80,30,-9,18],[70,9,-17,21],[62,-11,-16,19],[55,-38,-17,12],
      [53,-60,-13,16],[46,-77,2,16],[29,-67,34,10],[12,-42,55,11],[8,-25,64,9]],35)
    ramus([[77,11,8,17],[72,2,24,15],[54,-3,43,11],[32,-12,58,11],[13,-16,67,13],[5,-26,67,10]],21)
    ball('bone',s*9,-27,65,8,20,10,[.1,0,-s*.07])
    ball('ridge',s*49,-71,-4,15,14,15)
  }
  ball('bone',s*70,20,0,23,23,24)
  // Cup facing the femoral head. Hollow centre is left open laterally.
  const axis=v(.88*s,-.34,.31).normalize(),u=v(0,1,0).cross(axis).normalize()
  const w=axis.clone().cross(u)
  const shell=(name,r,h0,h1)=>{
    put(name,sculpt(32,15,(i,t)=>{
      const a=2*PI*i,b=h0+(h1-h0)*t
      const l=(r+1.6*cos(a*3.0))*sin(b)
      return v(95*s,0,0).addScaledVector(axis,-r*cos(b))
        .addScaledVector(u,l*cos(a)).addScaledVector(w,l*sin(a)).toArray()
    }))
  }
  shell('bone',30,.12,1.36)
  shell('joint',25,.16,1.37)
  const rim=sample(36,i=>{
    const a=2*PI*i
    return v(95*s,0,0).addScaledVector(axis,-6)
      .addScaledVector(u,27*cos(a)).addScaledVector(w,27*sin(a)).toArray()
  })
  tube('ridge',rim,3.4,44,8)
}

export function pelvis(make,female=false){
  return make(p=>{
    const {loft,ball,tube,put}=p
    // Curved, tapering sacrum and coccyx.
    const sacralY=y=>female?94+(y-94)*.89:y
    const breadth=female?1.1:1
    const sacrum=[[-34,9,7,-68],[-11,21,11,-79],[15,34,13,-83],
      [43,41,16,-75],[64,49,19,-65],[85,47,22,-47],[94,28,19,-43]]
    loft('bone',sacrum.map(([y,w,d,z])=>[sacralY(y),w*breadth,d,z]),.81,30)
    for(const s of [-1,1]){
      wing(p,s,female)
      for(let i=0;i<4;i++){
        const x=s*(24-i*4.2)*breadth,y=sacralY(59-i*20),z=[-48,-59,-69,-68][i]
        ball('recess',x,y,z,4.4-i*.32,4.8-i*.35,2)
        ball('joint',x,y,[-80,-91,-96,-91][i],3.8,4.1,2)
        tube('ridge',[[x,y+5,z],[0,y+2,z+3],[-x*.15,y+3,z+2]],1.63,10,6)
      }
    }
    for(let j=0;j<5;j++)ball('ridge',0,sacralY(72-j*20),[-78,-89,-98,-100,-91][j],6,8,7)
    const coccyx=[[-29,-68,8],[-43,-59,7],[-58,-47,4.8],[-63,-43,2]]
    sweep(put,'joint',coccyx.map(([y,z,r])=>[0,sacralY(y),z,r]),12)
    ball('cartilage',0,female?-23:-27,female?69:66,3.9,female?14:17,10)
  })
}

// A centrum, posterior arch, transverse processes and spinous process.
// Intervertebral pads bridge the intervals between the load-bearing bodies.
function vertebra({loft,put,ball},y,z,spacing,width,region,index){
  const lumbar=region==='L', cervical=region==='C'
  const h=spacing*.39,r=width,d=r*.76
  const back=cervical?20:lumbar?32:30
  const span=cervical?26:lumbar?43:35
  const body=(name,rows)=>loft(name,rows.map(([a,b,c,e])=>[y+a*h,b*r,c*d,z+e*d]),.83,16,2)
  if(region==='C'&&index===0){
    const loop=sample(24,t=>[22*cos(2*PI*t),y+1.2*sin(4*PI*t),z-10+15*sin(2*PI*t),5])
    sweep(put,'bone',loop,28,9)
    for(const s of [-1,1])ball('joint',s*15,y+4,z-4,9.4,8,11,[0,0,-s*.15],12)
    ball('bone',0,y-5,z,7,11,6,undefined,10)
  }else{
    body('bone',[[-1,.89,.9,0],[-.85,1,1,0],[.04,.9,.9,0],[.84,1.01,1,0],[1,.91,.95,0]])
    body('cartilage',[[lumbar?-1.52:-1.4,.82,.87,0],[-1.26,.87,.91,0],[-.96,.86,.89,0]])
  }
  for(const s of [-1,1]){
    const path=rows=>rows.map(([x,dy,dz,w])=>[x*s,y+dy,z-dz,w])
    const b=cervical?3.3:lumbar?6.4:4.6
    sweep(put,'bone',path([[r*.57,0,d*.54,b*1.3],[r,-1,d*1.28,b],
      [r*.79,1,back*.92,b*1.1],[0,0,back,b*.91]]),9,7)
    sweep(put,'bone',path([[r*.78,0,d+4,b],[span*.74,1,back*.81,b*.85],
      [span,-.6,back*.75,b*1.14]]),7,7)
    ball('joint',s*r*.92,y+h*.83,z-back*.76,b,b*1.17,b,[.24,s*.15,0],8)
    ball('bone',s*span,y-.6,z-back*.75,b*1.13,b*1.13,b*1.13,undefined,9)
  }
  const drop=lumbar?6:cervical?8:13
  sweep(put,'bone',[[0,y,z-back+4,5.1],[0,y-drop*.36,z-back-7,4.5],
    [0,y-drop,z-back-(cervical?13:lumbar?18:21),lumbar?5:3.6]],8,8)
}

export function spine(make,hip,torso,head){
  // The torso, hip and spine use different local origins. Give the transitional
  // vertebrae two influences each, shared with the exported glTF weights.
  const waist=make(()=>{}),collar=make(()=>{})
  const bones=[hip,waist,torso,collar,head]
  const origin=[0,0,.44,.535,.681]
  const segments=[]
  function segment(i,j,weight,fn){
    const part=make(fn)
    bones[i].add(part)
    if(!weight)return
    part.matrixAutoUpdate=false
    for(const mesh of part.children)mesh.userData.follow=[j,weight]
    segments.push({part,i,j,weight,offset:new T.Matrix4().makeTranslation(0,origin[i]-origin[j],0)})
  }
  for(let j=0;j<5;j++){
    const t=j/4
    segment(1,j<3?2:0,[.89,.54,.13,.48,.85][j],part=>{
      vertebra(part,216-j*27,-44+18*sin(PI*t)-4*t,27,21+3*t,'L',j)
    })
  }
  segment(2,2,0,part=>{
    for(let j=0;j<12;j++)vertebra(part,5-j*18.5,-51-29*sin(PI*j/11),18.5,14+j*.53,'T',j)
  })
  // Atlas and axis sit above the mobile neck, close to the occipital base.
  for(let j=0;j<7;j++){
    const y=186-j*26
    const z=[-31,-27,-24,-22,-26,-34,-44][j]
    const parent=y>95?3:2
    const other=j<2?4:5-parent
    segment(parent,other,[.7,.26,.09,.34,.37,.12,0][j],part=>{
      vertebra(part,y-(parent===3?95:0),z,26,11.5+.24*j,'C',j)
    })
  }
  const inv=bones.map(()=>new T.Matrix4()),identity=new T.Matrix4().elements
  function articulate(){
    for(let i=0;i<bones.length;i++){
      bones[i].updateMatrix()
      inv[i].copy(bones[i].matrix).invert()
    }
    for(const {part,i,j,offset,weight} of segments){
      const values=part.matrix.copy(inv[i]).multiply(bones[j].matrix).multiply(offset).elements
      for(let k=0;k<16;k++)values[k]=identity[k]+(values[k]-identity[k])*weight
      part.matrixWorldNeedsUpdate=true
    }
  }
  return {waist,collar,articulate}
}
