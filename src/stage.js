import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {Runner,Skeleton,isCharacter} from './avatar.js'
import {radiance} from './radiance.js'
import {clamp,solve,rig} from './motion.js'
import {isAnatomy,femaleModel,retargetArms} from './proportions.js'
import {drawFlat} from './skins.js'

const point=a=>new T.Vector3(...a)
function gridMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{offset:{value:0}},
    vertexShader:`varying vec3 wp;
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;uniform float offset;
      void main(){
        vec2 coord=(wp.xz+vec2(0.,offset))*2.;
        vec2 line=abs(fract(coord-.5)-.5)/max(fwidth(coord),vec2(.001));
        float fade=exp(-dot(wp.xz,wp.xz)*.076);
        float intensity=(1.-smoothstep(.05,.75,min(line.x,line.y)))*fade*.34;
        gl_FragColor=vec4(.35,.54,.61,intensity);
      }`
  })
}
function softShadow(){
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{shade:{value:1}},
    vertexShader:`varying vec2 xy;void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 xy;uniform float shade;
    void main(){gl_FragColor=vec4(.012,.028,.06,shade*pow(max(0.,1.-dot(xy,xy)),2.));}`
  })
  const obj=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  obj.rotation.x=-Math.PI/2
  return obj
}
function floor(group){
  const ring=(radius,w,col,opacity,span=Math.PI*2,theta=0)=>{
    const m=new T.Mesh(new T.RingGeometry(radius-w,radius,144,1,theta,span),
      new T.MeshBasicMaterial({color:col,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}))
    m.rotation.x=-Math.PI/2;m.position.y=.001;group.add(m)
  }
  ring(.83,.004,0x729cc1,.36)
  ring(.85,.017,0x487097,.18)
  for(let i=0;i<12;i++)ring(.865,.005,0x59cbff,.56,.15,i*Math.PI/6)
  ring(1.29,.005,0x88afca,.34)
  ring(1.22,.003,0x72959e,.4)
  ring(1.228,.014,0x60dafa,.72,.55,2.14)
  ring(1.228,.014,0x60dafa,.72,.55,5.28)
  const places=[]
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48,s=Math.sin(a),c=Math.cos(a)
    const r=1.288+(i%8===0?.045:.018)
    places.push(1.254*s,0,1.254*c,r*s,0,r*c)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(places,3))
  group.add(new T.LineSegments(geometry,new T.LineBasicMaterial({color:0x7695a5,transparent:true,opacity:.56})))
}
export class Stage{
  constructor(canvas){
    this.canvas=canvas
    this.ctx=canvas.getContext('2d')
    this.ratio=Math.min(devicePixelRatio||1,2)
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,40)
    this.axis=-56;this.tilt=9;this.zoom=1;this.lift=.88
    this.grid=new T.Group()
    this.skin='ink'
    this.region='all';this.showJoints=false;this.divided=false
  }
  // Start WebGL lazily. The drawing styles also work on browsers without WebGL.
  initRobot(){
    this.scene=new T.Scene()
    const canvas=document.createElement('canvas')
    canvas.className='shaded';canvas.setAttribute('aria-hidden','true')
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.renderer.setPixelRatio(this.ratio)
    this.canvas.before(canvas)
    if(this.w)this.renderer.setSize(this.w,this.h,false)
    const pmrem=new T.PMREMGenerator(this.renderer)
    const env=new RoomEnvironment()
    this.scene.environment=pmrem.fromScene(env,.04).texture
    this.scene.environmentIntensity=.60
    env.dispose();pmrem.dispose()
    this.lights=[]
    const light=(p,c,i)=>{
      const l=new T.DirectionalLight(c,i)
      l.position.set(...p);this.scene.add(l);this.lights.push([l,c,i])
    }
    light([3,5,5],0xfff1dc,2.12)
    light([-3,3,-5],0x7fcaff,3.65)
    light([4,1,-3],0xff9e78,1.84)
    light([-4,.6,.8],0x91daff,.64)
    this.fill=new T.HemisphereLight(0xf1f9ff,0x738bba,.51)
    this.scene.add(this.fill)
    this.scene.add(this.grid)
    this.plane=new T.Mesh(new T.PlaneGeometry(40,40),gridMaterial())
    this.plane.rotation.x=-Math.PI/2;this.grid.add(this.plane)
    floor(this.grid)
    this.actors=new Map()
    this.ghosts=[.26,.105].map(a=>new Skeleton(this.scene,a))
    this.cursor=new T.Mesh(new T.TorusGeometry(.084,.004,8,56),new T.MeshBasicMaterial({color:0xf0ff88,depthTest:false,transparent:true}))
    this.cursor.renderOrder=10;this.scene.add(this.cursor)
    this.shadows=[0,1,2].map(()=>{const m=softShadow();this.scene.add(m);return m})
  }
  actor(key){
    if(!this.actors.has(key)){
      const actor=new Runner(this.scene,key)
      if(key==='robot')this.lightRig=radiance(actor)
      this.actors.set(key,actor)
    }
    return this.actors.get(key)
  }
  setModel(key,finish=0,compare=false){
    const split=compare&&isAnatomy(key)
    if(isCharacter(key)){
      if(!this.actors)this.initRobot()
      this.primary=this.actor(key)
      this.secondary=split?this.actor(key===femaleModel?'anatomy':femaleModel):null
      for(const [id,actor] of this.actors)actor.root.visible=id===key
      if(key==='robot')this.primary.finish(finish)
      const study=isAnatomy(key)
      const studio=[[0xfff6ea,1.83],[0xcbdfff,1.09],[0xffefdf,.53],[0xc3daff,.32]]
      this.lights.forEach(([l,c,i],k)=>{
        const [tint,power]=study?studio[k]:[c,i]
        l.color.setHex(tint);l.intensity=power
      })
      this.fill.intensity=study?.33:.51
      this.scene.environmentIntensity=study?.33:.60
    }
    this.divided=split
    this.skin=isAnatomy(key)?'anatomy':key
    if(this.renderer)this.renderer.domElement.hidden=!isCharacter(key)
    this.canvas.parentElement.dataset.skin=this.skin
  }
  fit(c){
    const id=c.id.split('/').pop()
    this.slide=0
    // Frame both panels to the same size for an entire motion, including
    // poses which extend a foot or a hand well outside the standing width.
    this.span=.64
    for(const frame of c.frames){
      for(const [x,,z] of solve(frame))this.span=Math.max(this.span,Math.hypot(x,z)+.135)
    }
    if(c.frames.length===1&&/^(atlas|study)\//.test(c.id)){
      const pose=solve(c.frames[0])
      this.axis=-12;this.tilt=6
      const a=this.axis*Math.PI/180,t=this.tilt*Math.PI/180
      const xs=pose.map(([x,,z])=>x*Math.cos(a)-z*Math.sin(a))
      const ys=pose.map(([x,y,z])=>y*Math.cos(t)-Math.sin(t)*(x*Math.sin(a)+z*Math.cos(a)))
      const [l,r]=[Math.min(...xs),Math.max(...xs)]
      const [b,h]=[Math.min(...ys),Math.max(...ys)]
      this.lift=((b+h)/2+.045)/Math.cos(t)
      this.slide=(l+r)/2
      const w=this.canvas.clientWidth||700,aspect=(this.canvas.clientHeight||620)/w
      const half=Math.max(1.22,(w<490?1.39:1.17)*aspect)
      this.zoom=clamp(half/Math.max((h-b+.39)*.60,(r-l+.37)*.635*aspect),.68,1.58)
      return
    }
    this.axis=c.speed?-66:id==='P026'?-21:c.id.startsWith('fight/')?-53:-18
    this.lift=({P074:.56,P075:.42,P026:.56,P038:.48,P072:.49,jump:1.13,ko:.68})[id]??.88
    this.zoom=({P026:1.32,P038:1.34,P072:1.18,jump:.83,P011:.91,P008:.92,P012:.94,routine:.89})[id]??1
    this.tilt=id==='P075'?14:9
  }
  // Frame a region around the actual joints. Orbit and zoom share the
  // same orthographic projection used for drawing and picking the controls.
  target(p){
    if(this.skin!=='anatomy'||this.region==='all')return null
    const limits={
      skull:[4,4,0,.173],chest:[2,1,.45,.25],pelvis:[0,1,.13,.24],
      hand:[11,12,.69,.142],foot:[19,20,.36,.184]
    }
    const [a,b,t,half]=limits[this.region]
    const pivot=point(p[a]).lerp(point(p[b]),t)
    return {pivot,half}
  }
  resize(p){
    const {clientWidth:w,clientHeight:h}=this.canvas
    if(!w||!h)return
    if(w!==this.w||h!==this.h){
      this.renderer?.setSize(w,h,false)
      this.canvas.width=Math.round(w*this.ratio)
      this.canvas.height=Math.round(h*this.ratio)
      this.paper=null
      this.w=w;this.h=h
    }
    this.viewWidth=this.divided?w/2:w
    this.configureCamera(p)
  }
  configureCamera(p){
    const {viewWidth:w,h}=this
    const detail=this.target(p)
    // In split view leave room for the camera strip and both labels.
    // Apply the offset in projection space so tilting can't shift a model
    // back into the toolbar. The two subjects always get the same scale.
    const top=this.divided?(this.w>=750?77:this.w>=510?115:104):0
    const bottom=this.divided?(this.w>=610?60:48):0
    const available=Math.max(.45,(h-top-bottom)/h)
    const heightLimit=this.divided?1.12/available:1.22
    const fullWidth=this.divided?(this.span||.65):w<490?1.39:1.17
    const half=detail
      ?detail.half*Math.max(1/available,1.14*h/w)/this.zoom
      :Math.max(heightLimit,fullWidth*h/w)/this.zoom
    const pivot=detail?.pivot??new T.Vector3(0,this.lift,0)
    const slide=detail?0:(this.slide||0)
    const y=(top-bottom)*half/h
    const cam=this.camera
    cam.top=y+half;cam.bottom=y-half;cam.right=slide+half*w/h;cam.left=slide-half*w/h
    const a=this.axis*Math.PI/180,b=this.tilt*Math.PI/180
    cam.position.set(5.3*Math.sin(a)*Math.cos(b),5.3*Math.sin(b),5.3*Math.cos(a)*Math.cos(b)).add(pivot)
    cam.lookAt(pivot);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
  draw(p,ghosts,selected,moved=0,phase=0,pace=0){
    this.resize(p)
    if(!this.w)return
    if(!isCharacter(this.skin)){
      const along=(a,b)=>point(p[b]).sub(point(p[a])).normalize()
      const front=new T.Vector3().crossVectors(along(9,5),along(0,2))
        .lerp(new T.Vector3().crossVectors(along(17,13),along(0,1)),.34).normalize()
      const a=this.axis*Math.PI/180
      this.heading=[Math.cos(a)*front.x-Math.sin(a)*front.z,Math.cos(a)*front.z+Math.sin(a)*front.x]
      drawFlat(this,p,ghosts,selected,moved,phase,pace)
      return
    }
    this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height)
    if(!this.divided){
      this.viewX=0
      this.renderCharacter(this.primary,p,ghosts,selected,moved,phase,pace)
      return
    }
    // Render both profiles with one renderer. Leave the active pane's
    // matrices in place for picking and projecting the next pointer event.
    const active=this.primary,peer=this.secondary
    const other=q=>retargetArms(q,active.key,peer.key)
    const secondPose=other(p)
    this.renderer.setScissorTest(true)
    try{
      this.configureCamera(secondPose)
      this.renderPanel(peer,active,secondPose,ghosts.map(([q,d])=>[other(q),d]),selected,moved)
      this.configureCamera(p)
      this.renderPanel(active,peer,p,ghosts,selected,moved)
    }finally{
      active.root.visible=true;peer.root.visible=false
      this.renderer.setScissorTest(false)
      this.renderer.setViewport(0,0,this.w,this.h)
    }
  }
  renderPanel(actor,hidden,p,ghosts,selected,moved){
    actor.root.visible=true;hidden.root.visible=false
    this.viewX=actor.key===femaleModel?this.viewWidth:0
    this.renderer.setViewport(this.viewX,0,this.viewWidth,this.h)
    this.renderer.setScissor(this.viewX,0,this.viewWidth,this.h)
    this.renderCharacter(actor,p,ghosts,selected,moved)
  }
  renderCharacter(actor,p,ghosts,selected,moved,phase,pace){
    actor.update(p)
    if(this.skin==='robot')this.lightRig(p,phase,pace)
    this.plane.material.uniforms.offset.value=moved%.5
    this.ghosts.forEach((body,i)=>{
      body.root.visible=!!ghosts[i]
      if(ghosts[i])body.update(...ghosts[i])
    })
    this.shadows.forEach((disk,i)=>{
      const a=point(p[i?19:15]),b=point(p[i?20:16]),mid=a.lerp(b,.5)
      const all=i===2
      disk.position.set(all?p[0][0]:mid.x,.006,all?p[0][2]:mid.z)
      disk.scale.set(all?.84:.204,all?.94:.25,1)
      disk.material.uniforms.shade.value=all?.54:.94*clamp(1.17-mid.y*3.6,.07,1)
    })
    this.cursor.visible=selected>=0
    if(selected>=0){
      this.cursor.position.fromArray(p[selected])
      this.cursor.quaternion.copy(this.camera.quaternion)
      this.cursor.scale.setScalar(selected===4?2.3:1)
    }
    this.renderer.render(this.scene,this.camera)
    if(this.skin==='anatomy'&&this.showJoints)this.drawControls(p,selected)
  }
  drawControls(p,selected){
    const ctx=this.ctx,projected=p.map(q=>this.screen(q))
    ctx.save()
    ctx.setTransform(this.ratio,0,0,this.ratio,0,0)
    ctx.beginPath();ctx.rect(this.viewX||0,0,this.viewWidth,this.h);ctx.clip()
    ctx.lineCap='round'
    for(const [i,j] of rig.parents.entries()){
      if(j<0)continue
      const [x,y]=projected[i],[u,v]=projected[j]
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v)
      ctx.lineWidth=3.75;ctx.strokeStyle='#1220318c';ctx.stroke()
      ctx.lineWidth=1.65;ctx.strokeStyle='#82efd9da';ctx.stroke()
    }
    for(const [i,[x,y]] of projected.entries()){
      const r=i===selected?6:4.25
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
      ctx.fillStyle=i===selected?'#fff37a':i<5?'#f9ffff':rig.names[i].endsWith('L')?'#4ff5ca':'#ff895a'
      ctx.fill()
      ctx.strokeStyle='#1b2c3a';ctx.lineWidth=1.5;ctx.stroke()
    }
    ctx.restore()
  }
  screen(p){
    const n=point(p).project(this.camera)
    return [(this.divided?this.viewX:0)+(n.x+1)*this.viewWidth/2,(1-n.y)*this.h/2,n.z]
  }
  pick(p,x,y){
    let best=-1,dist=Infinity
    p.forEach((a,i)=>{
      const [u,w,z]=this.screen(a),d=Math.hypot(u-x,w-y)
      const score=d+z*45
      if(d<(i===4?32:21)&&score<dist){dist=score;best=i}
    })
    return best
  }
  unproject(p,x,y){
    return point([(x-(this.divided?this.viewX:0))/this.viewWidth*2-1,1-y/this.h*2,this.screen(p)[2]]).unproject(this.camera).toArray()
  }
}
