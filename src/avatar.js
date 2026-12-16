import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rig } from './motion.js'

const pi=Math.PI, tau=2*pi
const up=new T.Vector3(0,1,0), across=new T.Vector3(1,0,0), forward=new T.Vector3(0,0,1)
const difference=(a,b)=>new T.Vector3().subVectors(a,b)
const facing=(horizontal,vertical)=>{
  const z=new T.Vector3().crossVectors(horizontal,vertical)
  if(z.lengthSq()<1e-8)z.copy(forward)
  return z.normalize()
}
function orient(y,z){
  const x=new T.Vector3().crossVectors(y,z)
  if(x.lengthSq()<1e-7)x.crossVectors(y,Math.abs(y.x)<.9?across:forward)
  x.normalize()
  return new T.Matrix4().makeBasis(x,y,new T.Vector3().crossVectors(x,y).normalize())
}

// Each station defines vertical position, width, front-to-back radius and forward offset.
// Smooth lofts give the shell a fitted outline independently of the skeleton's dimensions.
function loft(profile,sections=32,power=.92){
  const positions=[],indices=[]
  const curve=new T.CatmullRomCurve3(profile.map(([h,w,d])=>new T.Vector3(h,w,d)),false,'catmullrom',.36)
  const offsets=new T.CatmullRomCurve3(profile.map(([h,,,z])=>new T.Vector3(h,0,z||0)),false,'catmullrom',.36)
  const signed=n=>Math.sign(n)*Math.pow(Math.abs(n),power)
  const count=(profile.length-1)*3
  for(let k=0;k<=count;k++){
    const {x:h,y:w,z:d}=curve.getPoint(k/count), shift=offsets.getPoint(k/count).z
    for(let j=0;j<sections;j++){
      const a=tau*j/sections
      positions.push(signed(Math.sin(a))*w,h,shift+signed(Math.cos(a))*d)
      if(k>0){
        const l=(k-1)*sections+j, r=(k-1)*sections+(j+1)%sections
        indices.push(l,r,r+sections,l,r+sections,l+sections)
      }
    }
  }
  for(let i=1;i<sections-1;i++){
    const last=count*sections
    indices.push(0,i+1,i,last,last+i,last+i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function glass(){
  const vertices=[],indices=[],nx=46,ny=16
  for(let j=0;j<=ny;j++){
    for(let i=0;i<=nx;i++){
      const x=i/nx*2-1,y=j/ny*2-1
      const theta=x*1.25*(1-.105*Math.abs(y)**4)
      const height=.068*y*(1-.32*Math.abs(x)**4)-.014+.007*x*x
      const radius=Math.sqrt(1-Math.pow(height/.174,2))
      vertices.push(.160*radius*Math.sin(theta),height,.172*radius*Math.cos(theta)+.004)
      if(i&&j){
        let p=j*(nx+1)+i
        indices.push(p-nx-2,p-nx-1,p,p-nx-2,p,p-1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}

// Bake the static pieces that always move together into a single mesh per material.
function assemble(group,make){
  const buffers=new Map()
  const put=(mat,geo,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{
    if(geo.index){const flat=geo.toNonIndexed();geo.dispose();geo=flat}
    geo.deleteAttribute('uv');geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z)
    if(!buffers.has(mat))buffers.set(mat,[])
    buffers.get(mat).push(geo)
  }
  const ball=(mat,x,y,z,a,b=a,c=a,ry=0,rz=0)=>put(mat,new T.SphereGeometry(1,24,16).scale(a,b,c),x,y,z,0,ry,rz)
  const collar=(mat,h,w,d,level,z=0)=>put(mat,new T.CylinderGeometry(w,w,h,32).scale(1,1,d/w),0,level,z)
  const line=(mat,r,pts)=>put(mat,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),16,r,8))
  const shell=(mat,profile,power=.9)=>put(mat,loft(profile,32,power))
  make({put,ball,collar,line,shell})
  for(const [m,gs] of buffers){
    const mesh=new T.Mesh(mergeGeometries(gs),m)
    group.add(mesh);gs.forEach(g=>g.dispose())
  }
}

export const finishes=[
  {name:'极地白',shell:0xc4cfdb,inner:0x162641,metal:0x60758d,accent:0x80f8d0,scarf:0xff5135},
  {name:'曜石黑',shell:0x2b354b,inner:0x0d1323,metal:0x71809f,accent:0xe0ff5c,scarf:0xcdf135},
  {name:'落日橙',shell:0xff6637,inner:0x171a32,metal:0x704054,accent:0xfff2b2,scarf:0x44d6f8}
]
function glossy(color,roughness,metalness=0){
  return new T.MeshStandardMaterial({color,roughness,metalness})
}

export class Runner {
  constructor(scene) {
    this.root=new T.Group()
    scene.add(this.root)
    const mat=this.mat={
      shell:glossy(0xeff3f4,.27,.17),inner:glossy(0x102033,.45,.22),
      metal:glossy(0x556677,.29,.61),visor:glossy(0x070f19,.16,.56),
      accent:glossy(0x69ffd8,.22),scarf:glossy(0xff503e,.66),
      toe:glossy(0xc2ced6,.29,.25),
      left:glossy(0x11bda4,.31,.22),right:glossy(0xfc5728,.30,.17)
    }
    const {shell:white,inner:dark,visor,metal,accent,scarf,toe}=mat
    mat.scarf.side=T.DoubleSide
    const make=fn=>{const g=new T.Group();this.root.add(g);assemble(g,fn);return g}
    this.hip=make(({shell,ball,collar})=>{
      shell(dark,[[-.072,.044,.037],[-.058,.082,.066],[-.01,.117,.083],[.045,.108,.08],[.067,.084,.064]])
      shell(white,[[-.045,.046,.043,.027],[.005,.117,.069,.022],[.037,.118,.073,.016],[.047,.102,.064,.008]])
      collar(metal,.013,.109,.082,.058)
      ball(visor,0,.047,.084,.035,.02,.012)
      ball(accent,0,.046,.095,.015,.005,.002)
    })
    this.waist=make(({shell,collar})=>{
      shell(dark,[[.0,.08,.06],[.05,.094,.071],[.111,.082,.058],[.165,.088,.066],[.223,.102,.08]])
      for(const y of [.082,.115,.148,.18])collar(metal,.005,.088,.066,y)
    })
    this.torso=make(({shell,ball,line})=>{
      shell(dark,[[-.277,.061,.047],[-.236,.091,.066],[-.164,.105,.073],[-.056,.155,.102],[.014,.155,.084],[.049,.077,.063]])
      shell(white,[[-.214,.066,.06,.012],[-.186,.098,.075,.008],[-.1,.137,.099,.012],[-.052,.155,.114,.008],[.016,.143,.095],[.054,.085,.069]])
      for(const sign of [-1,1]){
        line(metal,.0032,[[sign*.066,-.193,.071],[sign*.094,-.124,.091],[sign*.112,-.069,.091],[sign*.102,-.005,.084]])
        line(dark,.005,[[sign*.082,-.048,.11],[sign*.04,-.064,.121],[0,-.07,.125]])
      }
      ball(dark,0,-.08,.123,.031,.030,.012)
      ball(accent,0,-.08,.134,.016,.016,.005)
      ball(metal,0,-.046,-.101,.061,.066,.015)
      for(let j=0;j<3;j++)line(visor,.004,[[-.035,-.033-j*.016,-.117],[0,-.033-j*.016,-.119],[.035,-.033-j*.016,-.117]])
    })
    this.collar=make(({shell,ball})=>{
      shell(dark,[[-.044,.053,.053],[.026,.053,.05],[.077,.047,.051]])
      shell(scarf,[[-.058,.067,.069],[-.05,.092,.09],[-.026,.098,.094],[.008,.087,.087],[.018,.061,.067]],.82)
      ball(scarf,-.041,-.023,-.084,.034,.032,.034)
    })
    this.head=make(({ball,put,line})=>{
      ball(white,0,0,0,.157,.172,.165)
      ball(dark,0,-.056,.021,.150,.111,.141)
      put(visor,glass())
      for(const sign of [-1,1]){
        // Recessed light strips on the visor, visible even in profile.
        const phi=sign*.445
        ball(accent,.166*Math.sin(phi),-.012,.176*Math.cos(phi),.015,.034,.009,phi,sign*-.10)
        ball(metal,sign*.145,.001,-.02,.021,.066,.064)
        ball(white,sign*.161,.001,-.02,.015,.055,.052)
        ball(dark,sign*.174,.001,-.02,.006,.034,.034)
        ball(accent,sign*.179,.001,-.02,.004,.020,.020)
        const points=Array.from({length:16},(_,i)=>{
          const a=-1.+i*.10
          return [sign*.047,.165*Math.cos(a),.159*Math.sin(a)]
        })
        line(metal,.0022,points)
        line(dark,.003,[[.034*sign,-.125,.113],[.069*sign,-.108,.119],[.115*sign,-.074,.093]])
      }
      ball(metal,0,.007,-.163,.047,.023,.005)
      line(accent,.0044,[[-.031,.005,-.168],[0,.005,-.17],[.031,.005,-.168]])
    })
    this.limbs=[]
    for(const [start,left] of [[5,true],[9,false],[13,true],[17,false]]){
      const leg=start>=13, tint=left?mat.left:mat.right
      const top=make(({shell,ball,collar})=>{
        const r=leg?.072:.061
        ball(dark,0,0,0,r,leg?.158:.19,r)
        if(!leg)ball(white,0,.019,0,.068,.219,.072)
        collar(dark,.965,.043,.043,.5)
        shell(leg?white:dark,[[.115,.052,.052],[.188,r,r*1.03],[.34,r*.92,r*.97],[.685,r*.76,r*.83],[.77,.047,.051],[.80,.042,.045]],.82)
        collar(tint,.059,r*1.115,r*1.166,.237)
        collar(metal,.025,.050,.054,.77)
        ball(dark,0,1,0,.051,.116,.053)
      })
      const lower=make(({shell,ball,collar})=>{
        ball(metal,0,0,0,.043,.100,.043)
        collar(dark,.96,.039,.04,.5)
        const r=leg?.067:.062
        shell(leg?dark:white,[[.09,.046,.044],[.15,r*.94,r],[.27,r,r],[.67,.048,.051],[.82,.041,.043],[.86,.034,.037]],.86)
        shell(tint,[[.11,.048,.052],[.166,r*1.055,r*1.095],[.25,r*1.111,r*1.114],[.30,r*1.094,r*1.091]])
        if(leg)shell(white,[[.306,.069,.069,.004],[.38,.068,.069,.004],[.60,.059,.06,.004],[.77,.048,.051,.004],[.797,.047,.048,.003]],.78)
        collar(tint,.052,.043,.045,.81)
        collar(metal,.038,.041,.042,.895)
        ball(dark,0,1,0,.04,.101,.04)
      })
      const end=make(({ball,line,shell})=>{
        if(leg){
          shell(white,[[-.053,.058,.106,.049],[-.031,.064,.118,.049],[.003,.06,.109,.036],[.035,.052,.075,.014],[.060,.043,.052,-.004]],.68)
          shell(dark,[[-.069,.052,.102,.049],[-.063,.062,.119,.049],[-.049,.065,.122,.049],[-.042,.064,.12,.049]],.67)
          shell(tint,[[-.046,.065,.12,.049],[-.037,.065,.12,.049],[-.03,.064,.12,.049]],.67)
          for(const q of [-1,1])line(tint,.006,[[.051*q,.02,-.026],[.062*q,-.01,.025],[.058*q,-.017,.111]])
          ball(toe,0,-.012,.13,.055,.027,.04)
        }else{
          ball(dark,0,.057,0,.046,.067,.045)
          ball(white,0,.069,.009,.047,.052,.043)
          ball(dark,0,.048,-.038,.026,.039,.027)
          ball(tint,0,.013,0,.049,.02,.048)
          for(let i=-1;i<=1;i++)ball(dark,i*.021,.109,-.008,.013,.017,.028)
        }
      })
      this.limbs.push({top,lower,end,start,leg})
    }
    this.tails=[]
    for(const side of [-1,1]){
      const g=new T.PlaneGeometry(1,1,1,22)
      const tail=new T.Mesh(g,scarf)
      tail.frustumCulled=false;this.root.add(tail);this.tails.push({tail,side})
    }
    this.finish(0)
  }
  finish(i){
    const f=finishes[i]
    for(const k of ['shell','metal','inner','accent','scarf'])this.mat[k].color.setHex(f[k])
    this.mat.accent.emissive.setHex(f.accent).multiplyScalar(1.4)
  }
  update(points,time=0,pace=0){
    const p=points.map(a=>new T.Vector3(...a))
    const delta=(a,b)=>difference(p[b],p[a]).normalize()
    const chest=delta(1,2), lat=delta(9,5), axis=delta(0,1), neck=delta(3,4)
    const direction=facing(lat,chest), lower=facing(delta(17,13),axis)
    const headDir=direction.clone().lerp(lower,.38).normalize()
    const place=(m,base,y,z)=>{
      m.position.copy(base);m.quaternion.setFromRotationMatrix(orient(y,z))
    }
    place(this.hip,p[0],axis,lower)
    place(this.waist,p[0],axis,direction)
    place(this.torso,p[2],chest,direction)
    place(this.collar,p[3],neck,direction)
    place(this.head,p[4].clone().addScaledVector(neck,.016),neck,headDir)
    for(const {top,lower:bottom,end,start:i,leg} of this.limbs){
      const dir=leg?lower:direction
      for(const [mesh,j] of [[top,i],[bottom,i+1]]){
        place(mesh,p[j],delta(j,j+1),dir)
        mesh.scale.y=p[j].distanceTo(p[j+1])
      }
      const last=delta(i+2,i+3)
      if(leg){
        const x=new T.Vector3().crossVectors(up,last)
        if(x.lengthSq()<1e-6)x.copy(across)
        x.normalize()
        const z=last.applyAxisAngle(x,-.277)
        place(end,p[i+2],new T.Vector3().crossVectors(z,x).normalize(),z)
      }else{
        place(end,p[i+2],last,dir)
        end.scale.y=p[i+2].distanceTo(p[i+3])/.115
      }
    }
    const back=p[3].clone().addScaledVector(direction,-.079).addScaledVector(neck,-.022).addScaledVector(lat,-.04)
    for(const {tail,side} of this.tails){
      const attr=tail.geometry.attributes.position
      for(let j=0;j<=22;j++){
        const t=j/22
        const flutter=Math.sin(t*6-time*6.28+side*.62)*.027
        const reach=(.17+pace*.066)*(side===1?1.11:.83)
        const v=back.clone().addScaledVector(direction,-reach*t).addScaledVector(lat,t*side*.071)
          .addScaledVector(chest,t*(flutter-.10+side*.033+.025*pace))
        for(let k=0;k<=1;k++){
          const q=v.clone().addScaledVector(neck,(k-.5)*(.058-.033*t))
          attr.setXYZ(j*2+k,q.x,q.y,q.z)
        }
      }
      attr.needsUpdate=true
      tail.geometry.computeVertexNormals()
    }
  }
}

export class Skeleton{
  constructor(stage,alpha=1){
    this.root=new T.Group()
    stage.add(this.root)
    const bone=new T.CylinderGeometry(.014,.018,1,10)
    const point=new T.SphereGeometry(1,16,12)
    const mats=[0xe4faff,0x39edcc,0xff8753].map(color=>new T.MeshBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}))
    this.joints=rig.names.map((_,i)=>{
      const m=mats[i<5?0:rig.names[i].endsWith('L')?1:2]
      const joint=new T.Mesh(point,m)
      joint.scale.setScalar(i===4?.10:.032)
      const link=i?new T.Mesh(bone,m):null
      this.root.add(joint);if(link)this.root.add(link)
      return {joint,link}
    })
  }
  update(p,offset=0){
    this.root.position.z=offset
    this.joints.forEach(({joint,link},i)=>{
      joint.position.fromArray(p[i])
      if(!link)return
      const a=new T.Vector3(...p[rig.parents[i]]),d=difference(joint.position,a)
      link.position.copy(a).lerp(joint.position,.5)
      link.scale.y=d.length()
      link.quaternion.setFromUnitVectors(up,d.normalize())
    })
  }
}
