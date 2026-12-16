// Adult skull, in millimetres. The facial skeleton is sculpted as one field
// with negative volumes for cavities. Teeth and the mobile jaw are separate.
import * as T from 'three'

const {abs,sqrt,min,max,sin,cos,PI} = Math
const clamp=x=>min(1,max(0,x))
function smooth(a,b,r){
  const h=max(0,r-abs(a-b))
  return min(a,b)-h*h/(4*r)
}
function carve(a,b,r){return -smooth(-a,b,r)}
function ell(x,y,z,w,h,d){
  return (sqrt(x*x/(w*w)+y*y/(h*h)+z*z/(d*d))-1)*min(w,h,d)
}
// Rounded rectangular opening tapering to the orbital apex. The superior
// and inferior fissures follow separate, oblique paths at the back.
function orbit(x,y,z){
  const t=clamp((z-24)/46),r=.746+.254*t
  const a=(x-25-6.7*t)/(21.81*r),b=(y+3.6+3.8*t+.083*(x-33))/(18.39*r)
  const q=a*a+b*b
  const core=(sqrt(sqrt(.51*q*q+.49*(a**4+b**4)))-1)*18*r
  return -smooth(-core,z-24,10)
}
function piriform(x,y,z){
  const w=11.8-.235*(y+38)
  return ell(x,y+38.5,z-69,max(4,w),18.6,32)
}
function vault(x,y,z){
  const t=clamp((y+25)/70),front=clamp((z+22)/83)
  const w=71.5+5.5*t-8.5*front
  const h=75+3*front
  const a=x/w,b=(y-33)/h,c=(z+13)/(z> -13?92:91)
  // The frontal squama is steeper than the occiput. The sides of the
  // parietals carry a slight boss above the flatter temporal squama.
  const q=a*a+b*b+c*c
  let d=(sqrt(sqrt(.76*q*q+.24*(a**4+b**4+c**4)))-1)*74
  if(y<45 && z>10){
    d=carve(d,ell(x-69,y+9,z-40,19,43,40),5)
    d=carve(d,ell(x,y+32,z-69,71,43,46),6)
  }
  return d
}
function cranium(x,y,z){
  x=abs(x)
  let d=vault(x,y,z)
  if(y>45)return d
  if(z<15){
    d=smooth(d,ell(x,y+4,z+56,57,40,47),8)
    d=smooth(d,ell(x-54,y+9,z+28,12,29,22),7)
    d=smooth(d,ell(x-54,y+29,z+28,8,19,10),5)
    d=smooth(d,ell(x-17,y+42,z+39,9,11,16),4)
    d=carve(d,ell(x,y+51,z+34,13,43,19),2)
    d=carve(d,ell(x-69,y+20,z+15,17,6,5),2)
    d=carve(d,ell(x-54,y+29,z+1,11,6.5,12),3)
    if(z< -27)return d
  }
  // Temporal process joins the zygoma. A tunnel remains behind the arch.
  d=smooth(d,ell(x-64,y+16-.08*z,z-18,5.7,6.3,36),3.6)
  if(z<8)return d
  if(y> -53){
    d=smooth(d,ell(x-24,y-14+.062*x,z-67+.21*x,35,12.4,15.9),7)
    d=smooth(d,ell(x-54,y+2,z-46,7.7,22,14.5),4)
    d=smooth(d,ell(x-53,y+22,z-46,14.8,12.65,15.8),6)
    d=smooth(d,ell(x-39,y+30,z-55+.28*(x-40),22,10,12.9),5)
    // Ethmoid and lacrimal wall, nasal bridge and bilateral nasal bones.
    d=smooth(d,ell(x,y+6,z-62,14,23,20),4)
    d=smooth(d,ell(x,y+10,z-75+.51*(y+8),8.7,18.6,7.68),2.1)
    d=smooth(d,ell(x-12,y+24,z-61,7.8,23,12),2.8)
    d=smooth(d,ell(x-31,y+5,z-37,26,21,21),6)
  }
  if(y<1){
    // Maxillary sinus walls, palate and alveolar process.
    d=smooth(d,ell(x-20,y+45,z-49,20,20,22),6)
    d=smooth(d,ell(x,y+31,z-46,20,21,24),5)
    d=smooth(d,ell(x,y+45,z-63,24,21,16),4)
    d=smooth(d,ell(x,y+59,z-49,32,8.3,31),4)
    const r=sqrt((x/29)**2+(max(0,z-42)/37)**2)
    const arc=ell((r-1)*30,y+61.5-.067*(80-z),max(0,30-z),6.1,9.4,9)
    d=smooth(d,arc,3)
    d=smooth(d,ell(x-15.2,y+51,z-70,5.4,17,7.6),4)
    d=smooth(d,ell(x-23,y+55,z-65,5.8,14,8.8),3)
    d=smooth(d,ell(x-23,y+46,z-24,8.2,23,12),4)
    d=carve(d,ell(x-32,y+45,z-78,12,11.8,13),3)
  }
  d=carve(d,orbit(x,y,z),1.9)
  d=carve(d,ell(x-19,y-1,z-26,3.6,4,8),1.3)
  d=carve(d,ell(x-32,y-3-.29*(x-32),z-26,8,1.95,5.4),1.1)
  d=carve(d,ell(x-35,y+19+.19*(x-35),z-43,12,4.25,7),1.15)
  d=carve(d,piriform(x,y,z),1.55)
  d=smooth(d,ell(x,y+55,z-78,3,3.5,8.9),1.5)
  return d
}

function jaw(x,y,z){
  x=abs(x)
  const r=sqrt((x/29.4)**2+(max(0,z-38)/38)**2)
  const height=-96.5-.098*(z-40)
  let d=ell((r-1)*30,y-height,max(0,34-z),6.65,13.8,12)
  d=smooth(d,ell(x,y+105,z-74,19,9.8,9.6),4)
  d=smooth(d,ell(x-10,y+106,z-75,9.4,8.4,8.3),4)
  // Ascending ramus, angle, coronoid, notch and condylar neck.
  d=smooth(d,ell(x-43+.31*(z-11),y+87+.39*(z-11),z-11,7.4,13.6,32),6)
  d=smooth(d,ell(x-48+.07*(y+65),y+63,z-8+.071*(y+66),7.3,33.8,18.9),5)
  d=smooth(d,ell(x-45,y+44,z-21+.13*(y+54),5.7,24,7.2),6)
  d=smooth(d,ell(x-51,y+44,z+4,5.7,20,6.4),3)
  d=smooth(d,ell(x-51,y+24,z+4,10,6.65,6.3),3)
  d=carve(d,ell(x-47,y+31,z-7,17,10,10),3)
  return d
}

// Surface nets. One vertex per boundary cell, positioned at the mean of
// edge crossings. Non-uniform sampling reserves detail for the thin rims.
function shell(put,field,xs,ys,zs,material){
  const nx=xs.length,ny=ys.length,nz=zs.length,stride=nx*ny
  const samples=new Float32Array(stride*nz),index=new Int32Array(samples.length)
  const base=[1,nx,stride]
  for(let k=0,s=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    samples[s++]=field(xs[i],ys[j],zs[k])
  }
  // Diagonal saddle samples on a grid face could otherwise join four
  // quads on the same edge. Resolve each saddle on its nearest crossing.
  for(let pass=0;pass<3;pass++){
    let changes=0
    for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
      const a=i+j*nx+k*stride
      for(let axis=0;axis<3;axis++){
        const b=a+base[axis],c=a+base[(axis+1)%3],d=b+c-a
        if((samples[a]<0)===(samples[b]<0)||(samples[a]<0)===(samples[c]<0)||(samples[a]<0)!==(samples[d]<0))continue
        let index=abs(samples[a])<abs(samples[b])?a:b
        if(abs(samples[c])<abs(samples[index]))index=c
        if(abs(samples[d])<abs(samples[index]))index=d
        samples[index]=samples[index]<0?.27:-.27
        changes++
      }
    }
    if(!changes)break
  }
  const points=[],triangles=[],layers=[]
  const corners=[0,1,nx,nx+1,stride,stride+1,stride+nx,stride+nx+1]
  const edges=[]
  for(let c=0;c<8;c++)for(const bit of [1,2,4])if(!(c&bit))edges.push([c,c|bit])
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const start=i+j*nx+k*stride
    let mask=0
    for(let c=0;c<8;c++)if(samples[start+corners[c]]<0)mask|=1<<c
    if(mask===0||mask===255)continue
    let count=0,x=0,y=0,z=0
    for(const [a,b] of edges){
      if(((mask>>a)^(mask>>b))&1){
        const u=samples[start+corners[a]],v=samples[start+corners[b]],t=u/(u-v)
        x+=(a&1)+((b-a)===1?t:0)
        y+=((a>>1)&1)+((b-a)===2?t:0)
        z+=(a>>2)+((b-a)===4?t:0)
        count++
      }
    }
    index[start]=points.length/3
    layers.push(zs[k])
    points.push(xs[i]+x/count*(xs[i+1]-xs[i]),ys[j]+y/count*(ys[j+1]-ys[j]),zs[k]+z/count*(zs[k+1]-zs[k]))
    if(!i||!j||!k)continue
    for(let axis=0;axis<3;axis++){
      if((samples[start]<0)===(samples[start+base[axis]]<0))continue
      const u=base[(axis+1)%3],v=base[(axis+2)%3]
      const a=index[start],b=index[start-u],c=index[start-u-v],d=index[start-v]
      if(mask&1)triangles.push(a,b,c,a,c,d)
      else triangles.push(a,d,c,a,c,b)
    }
  }
  // A few local averaging passes remove voxel stair steps without
  // blurring the narrow, undercut boundaries of the facial openings.
  const next=new Float32Array(points.length)
  const count=new Uint16Array(points.length/3)
  for(let pass=0;pass<3;pass++){
    next.fill(0);count.fill(0)
    for(let i=0;i<triangles.length;i+=3)for(let j=0;j<3;j++){
      const a=triangles[i+j],b=triangles[i+(j+1)%3]
      count[a]++
      for(let k=0;k<3;k++)next[3*a+k]+=points[3*b+k]
    }
    for(let i=0;i<count.length;i++)if(count[i])for(let k=3*i;k<3*i+3;k++)points[k]+=0.43*(next[k]/count[i]-points[k])
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  if(!material){put('bone',g);return}
  const normal=g.attributes.normal
  const sets=new Map()
  for(let j=0;j<triangles.length;j+=3){
    const a=triangles[j]*3,b=triangles[j+1]*3,c=triangles[j+2]*3
    const at=i=>(points[a+i]+points[b+i]+points[c+i])/3
    const m=material(abs(at(0)),at(1),at(2),max(layers[a/3],layers[b/3],layers[c/3]))
    if(!sets.has(m))sets.set(m,[])
    sets.get(m).push(a/3,b/3,c/3)
  }
  for(const [m,ids] of sets){
    const remap=new Map(),co=[],normals=[]
    const faces=ids.map(a=>{
      if(!remap.has(a)){
        remap.set(a,co.length/3)
        co.push(points[3*a],points[3*a+1],points[3*a+2])
        normals.push(normal.getX(a),normal.getY(a),normal.getZ(a))
      }
      return remap.get(a)
    })
    const part=new T.BufferGeometry()
    part.setAttribute('position',new T.Float32BufferAttribute(co,3))
    part.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    part.setIndex(faces)
    put(m,part)
  }
  g.dispose()
}
function range(a,b,n){
  return Array.from({length:n},(_,i)=>a+i*(b-a)/n)
}
function shade(x,y,z,depth){
  const fissure=x>15&&x<48&&y>-25&&y<9&&z>18&&z<49
  const cavity=fissure||orbit(x,y,z)<4.9||piriform(x,y,z)<3.7
  if(cavity&&z>16&&depth<61)return depth<51?'recess':'joint'
  if(x>51&&z< -7&&z> -23&&y< -11&&y> -27&&x<61)return 'recess'
  return 'bone'
}

// Each quadrant follows a half-ellipse and a distal straight section.
// The upper incisors sit just outside the lower arch. A shallow occlusal
// curve rises toward the molars. All 32 crowns have independent profiles.
function dentition(put){
  for(const upper of [true,false])for(const side of [-1,1]){
    const w=upper?28.6:27.9,d=upper?37.55:36.7
    const z0=upper?42:40
    const at=t=>[w*sin(min(PI/2,t)),z0+d*cos(min(PI/2,t))-w*max(0,t-PI/2)]
    let angle=0
    for(const [i,width] of (upper?[8.3,6.7,7.4,7.1,6.95,10.3,9.6,8.1]:[5.6,6.1,6.8,6.95,7.2,10.9,10.6,9.1]).entries()){
      const delta=t=>(width+.13)/Math.hypot(w*cos(min(t,PI/2)),d*sin(min(t,PI/2)))
      const dt=delta(angle+delta(angle)/2),a=angle+dt/2
      angle+=dt
      const [x,z]=at(a),incisor=i<2,canine=i===2
      const tangent=Math.atan2(d*sin(min(a,PI/2)),w*cos(min(a,PI/2)))
      const depth=incisor?5.2:canine?7.6:i<5?8.5:10.1
      const level=-80.2+.072*(80-z)+(upper?0:.49)
      const height=upper?16.4:14.65
      const v=[],f=[],n=12
      // Start at the occlusal surface. Raise distinct cusps on the posterior teeth.
      const rows=[[0,.12,.16],[.04,.76,incisor?.49:.77],[.155,.99,incisor?.72:1],[.42,1,1],[.71,.91,.92],[1,.72,.77]]
      for(const [j,[h,span,thick]] of rows.entries()){
        for(let k=0;k<n;k++){
          const t=2*PI*k/n
          const rounded=q=>Math.sign(q)*Math.pow(abs(q),incisor?.5:.64)
          const u=width*.492*span*rounded(sin(t))
          const b=depth*.494*thick*rounded(cos(t))+(incisor?(.5-h)*1.62:0)
          const cusp=incisor?.25*abs(sin(t)):canine?1.55*abs(sin(t)):.61+.61*cos((i<5?2:4)*t)
          const y=level+(upper?1:-1)*(height*h+cusp*max(0,1-h*5))
          v.push(side*x+cos(tangent)*u+side*sin(tangent)*b,y,z+cos(tangent)*b-side*sin(tangent)*u)
          if(j){
            const l=(j-1)*n+k,r=(j-1)*n+(k+1)%n
            f.push(l,r,r+n,l,r+n,l+n)
          }
        }
      }
      const last=(rows.length-1)*n
      for(let k=1;k<n-1;k++)f.push(0,k+1,k,last,last+k,last+k+1)
      if(!upper)f.reverse()
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(v,3))
      g.setIndex(f);g.computeVertexNormals()
      put('enamel',g)
    }
  }
}

function detail({put,ball,tube,loft}){
  // The perpendicular plate and vomer divide the two nasal passages.
  loft('joint',[[-61,.6,9,64],[-55,1.28,13,62],[-44,.95,12,60],[-33,.84,11,57],[-17,.91,14,58]],.82,10,2)
  for(const sign of [-1,1]){
    const path=p=>p.map(([x,y,z])=>[sign*x,y,z])
    function ledge(points,r,mat='ridge',n=12){tube(mat,path(points),r,n,5)}
    ledge([[11,-37,56],[8,-38,64],[6,-44,65],[8,-48,65],[11,-48,63]],1.63,'joint')
    ball('joint',sign*8.5,-44,63,2.4,4.3,1.7,[0,0,.19*sign],10)
    ledge([[8,-28,57],[5,-32,61],[4,-38,60],[5,-41,55]],1.44,'joint')

    ledge([[49,-26,-26],[47,-34,-24],[45,-43,-21],[43,-49,-19]],1.72,'bone',9)
  }
  dentition(put)
}

// Project a meandering path onto the field, rather than drawing seams in
// camera space. Small interdigitations follow the same path around the vault.
function landmarks({tube,ball}){
  const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1)
  function project(p,field=cranium,offset=0){
    for(let i=0;i<5;i++){
      const {x,y,z}=p,d=field(x,y,z),h=.13
      const n=new T.Vector3(field(x+h,y,z)-field(x-h,y,z),field(x,y+h,z)-field(x,y-h,z),field(x,y,z+h)-field(x,y,z-h))
      const energy=n.lengthSq()
      if(energy<1e-6)break
      p.addScaledVector(n,(offset-d)*2*h/energy)
      if(abs(offset-d)<.025)break
    }
    return p
  }
  function seam(rows,count,side,width=.41,wave=1,mat='joint',field=cranium){
    const curve=new T.CatmullRomCurve3(rows.map(p=>new T.Vector3(...p)))
    const points=[]
    for(let i=0;i<=count;i++){
      const sway=(.57*sin(2.52*i)+.38*sin(4.25*i)+.29*cos(i*.82))*wave
      const p=curve.getPoint(i/count).addScaledVector(side,sway)
      points.push(project(p,field,.03).toArray())
    }
    tube(mat,points,width,count,5)
  }
  seam([[0,107,8],[0,107,-32],[0,94,-72],[0,65,-98]],64,X,.52,1.44)
  for(const s of [-1,1]){
    const path=p=>p.map(([x,y,z])=>[s*x,y,z])
    const line=(pts,n,axis,w=1)=>seam(path(pts),n,axis,.43,w)
    line([[0,107,8],[24,105,10],[49,91,13],[66,66,22],[67,36,26],[59,15,27]],66,Z,1.32)
    line([[0,66,-97],[13,51,-101],[30,33,-99],[41,8,-87],[49,-6,-70],[54,-22,-48]],59,Y,1.57)
    line([[58,13,25],[67,17,9],[71,23,-14],[69,20,-39],[63,3,-48],[56,-10,-43],[54,-21,-45]],49,Y,.65)
    line([[58,13,25],[57,4,23],[55,-6,28],[52,-9,35]],16,Z,.35)
    line([[53,3,51],[54,3,44],[56,5,39],[57,6,34]],13,Y,.36)
    line([[42,-28,64],[43,-33,60],[40,-36,56],[37,-38,51]],12,X,.32)
    line([[69,-16,13],[69,-14,12],[69,-10,13]],5,Z,.22)
    line([[7,8,80],[7,-3,81],[8,-11,83],[8,-20,86]],19,X,.24)
    // The small paired foramina and the shadows in the auditory canals.
    for(const [x,y,z,rx,ry,rz,field] of [
      [25,12,80,1.39,1.25,1.26,cranium],
      [26,-35,65,1.55,1.29,1.15,cranium],
      [24,-96,70,1.4,1.34,1.41,jaw],
    ]){
      const p=project(new T.Vector3(s*x,y,z),field,-.57)
      ball('recess',p.x,p.y,p.z,rx,ry,rz,[0,0,0],10)
    }
    // Superior and inferolateral orbital margins. Their low profile
    // retains the visible receding lateral wall at the outside corner.
    for(const guide of [
      [[11,12,80],[18,14,78],[28,15,76],[39,14,70],[48,10,65],[54,5,56]],
      [[15,-23,66],[22,-27,68],[33,-29,67],[44,-27,62],[52,-22,60],[54,-14,58]],
    ]){
      const c=new T.CatmullRomCurve3(path(guide).map(q=>new T.Vector3(...q)))
      const pts=Array.from({length:23},(_,j)=>project(c.getPoint(j/22),cranium,-.81).toArray())
      tube('ridge',pts,1.17,23,7)
    }
    // Eminences over the upper dental roots and mental protuberance.
    for(const [x0,y0,z0,x1,y1,z1] of [
      [5,-58,79,5,-70,82],[12,-55,75,13,-68,79],[18,-51,71,19,-69,75],
      [24,-53,66,25,-68,70],[28,-57,60,29,-67,61]
    ]){
      const row=[]
      for(let i=0;i<=6;i++){
        const t=i/6
        row.push(project(new T.Vector3(s*(x0+(x1-x0)*t),y0+(y1-y0)*t,z0+(z1-z0)*t),cranium,-.75).toArray())
      }
      tube('bone',row,1.17,7,6)
    }
  }
  seam([[0,5,82],[0,-6,84],[0,-16,87]],13,X,.27,.24)
}

// A second drawing reference. These proportions describe one individual.
// Keep the attachment patch around the occipital condyles in the same place.
function step(t){
  const u=clamp(t)
  return u*u*(3-2*u)
}
function bell(t){
  const q=max(0,1-t*t)
  return q*q
}
function contour(out,x,y,z){
  const a=abs(x)
  const fit=step((x*x+(y+55)**2+(z+32)**2-30**2)/(63**2-30**2))
  const scale=1-.045*fit
  let dx=0,dy=0,dz=0
  if(z>18&&y> -57){
    const front=step((z-18)/43)
    const brow=bell((y-13)/20)*bell(x/64)
    const forehead=bell((y-56)/45)*bell(x/66)
    dz+=front*(1.85*forehead-2.95*brow)
    // Round the upper and lower orbital margins without moving the bridge.
    const rim=front*bell((a-31)/28)*bell((y+7)/36)
    dy+=.104*(y+7)*rim
    dx-=.046*(a-31)*rim
  }
  // Bring the zygomatic arches inward, lift the cheek plane slightly.
  const arch=bell((a-65)/26)*bell((y+18)/31)*bell((z-28)/57)
  dx-=2.65*arch
  dy+=1.45*arch
  // Taper the rami and soften the chin below the dental arcades.
  const angle=bell((y+81)/52)*max(0,1-((a-49)/20)**2-((z-5)/34)**2)**2
  dx-=4.3*angle
  dy+=4.6*angle
  dz+=2.75*angle
  const chin=step((-y-95)/16)*step((z-39)/27)
  dx-=.124*a*chin
  dy+=chin*(.63+1.74*step((a-5)/17))
  dz-=1.68*chin
  return out.set(scale*x+Math.sign(x)*dx,scale*y+dy,scale*z+dz)
}

// Warp the merged batches together, including teeth, seams and socket walls.
// Applying the inverse transpose preserves the original shared normals at
// material boundaries even though those vertices belong to separate meshes.
function shapeVariant(group){
  const point=new T.Vector3(),normal=new T.Vector3(),derivative=new T.Vector3()
  const jacobian=new T.Matrix3()
  // Use a 1 µm forward difference. The common h factor drops out when
  // applyNormalMatrix normalizes the transformed direction.
  const h=.001
  for(const {geometry:g} of group.children){
    const {position,normal:n}=g.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)*1000,y=position.getY(i)*1000,z=position.getZ(i)*1000
      contour(point,x,y,z)
      position.setXYZ(i,point.x*.001,point.y*.001,point.z*.001)
      contour(derivative,x+h,y,z).sub(point).toArray(jacobian.elements,0)
      contour(derivative,x,y+h,z).sub(point).toArray(jacobian.elements,3)
      contour(derivative,x,y,z+h).sub(point).toArray(jacobian.elements,6)
      normal.fromBufferAttribute(n,i).applyNormalMatrix(jacobian.invert().transpose())
      n.setXYZ(i,normal.x,normal.y,normal.z)
    }
  }
}

export function skull(make,female=false){
  const group=make(({put,ball,loft,tube,rod})=>{
    const xs=range(-82,85.28,51)
    const ys=[...range(-59,-34,8),...range(-34,18,21),...range(18,115,21),115]
    const zs=[...range(-109,18,30),...range(18,98,28),98]
    shell(put,cranium,xs,[...range(-79,-59,7),...ys],zs,shade)
    shell(put,jaw,range(-66,69,45),range(-122,-7,38),range(-25,95,40))
    detail({put,ball,loft,tube,rod})
    landmarks({ball,tube})
  })
  if(female)shapeVariant(group)
  return group
}
