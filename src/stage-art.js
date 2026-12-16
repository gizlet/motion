// The web workspace extends the handheld's renderer. Preview and edit share
// one camera and the same projected points, including during pointer drags.
import {Stage as PlayerStage} from './stage.js'
import {rig,solve} from './motion.js'
import {isCharacter} from './avatar.js'
import {paper} from './gallery/landscape.js'
import {paintInk} from './gallery/ink.js'
import {drawSquare as inkSquare,projected} from './gallery/illustration.js'

const turn=Math.PI*2
const degrees=Math.PI/180
function cameraBounds(poses,yaw,tilt){
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,scarf=0
  const sign=-Math.sin(yaw*degrees)<-.05?-1:1
  const frames=poses.map(p=>projected(p,yaw,tilt))
  for(const pts of frames){
    for(const [x,y] of pts){
      l=Math.min(l,x);r=Math.max(r,x)
      b=Math.min(b,y);t=Math.max(t,y)
    }
  }
  // Keep travel anchored to the origin. A low or asymmetric still can use
  // the full screen by centring on its silhouette instead.
  const still=frames.length===1
  const x=still||l>0||r<0?(l+r)/2:0
  const y=still?(t+b)/2:Math.max(.81,(t+b)/2)
  for(const pts of frames)scarf=Math.max(scarf,Math.abs(pts[4][0]-sign*1.22-x))
  return {x,y,scarf,halfW:Math.max(.54,x-l,r-x)+.14,halfH:Math.max(still?.38:.85,t-y,y-b)+.15}
}

export class Stage extends PlayerStage{
  constructor(canvas){
    super(canvas)
    this.studio=true
    this.grid.visible=false
  }

  fit(clip,source=rig){
    if(!this.studio)return super.fit(clip)
    this.axis=clip.id==='run'?-67:clip.id==='walk'?-62:clip.id.startsWith('fight/')?-43:
      clip.id==='P072'?-16:clip.id==='P075'?-7:-24
    this.tilt=0
    this.zoom=1
    this.slide=0
    // Sample both endpoints and bound the work per orbit on long imports.
    const n=Math.min(120,clip.frames.length)
    this.frames=Array.from({length:n},(_,i)=>{
      const k=Math.round(i*(clip.frames.length-1)/Math.max(1,n-1))
      return solve(clip.frames[k],source)
    })
    this.span=.64
    for(const pose of this.frames)for(const [x,,z] of pose)this.span=Math.max(this.span,Math.hypot(x,z)+.135)
    this.bounds=null
  }

  configureCamera(p){
    if(!this.studio||this.target(p))return super.configureCamera(p)
    const {axis,tilt,viewWidth:w,h,camera:cam}=this
    if(!this.bounds||axis!==this.lastAxis||tilt!==this.lastTilt){
      this.bounds=cameraBounds(this.frames??[p],axis,tilt)
      this.lastAxis=axis;this.lastTilt=tilt
    }
    const {x,y,halfW,halfH,scarf}=this.bounds
    const narrow=w<h*1.15&&!this.print&&!this.divided
    // Reserve space for the inspector before it opens. This prevents a
    // change of screen coordinates under the user's finger on the first drag.
    const desktop=w>1080&&!this.print&&!this.divided
    const sideRoom=desktop?Math.min(.395*w,.475*w-285):w*(narrow?.344:.395)
    const ribbon=this.skin==='ink'?(desktop&&-Math.sin(axis*degrees)<-.05?sideRoom:w*.446):Infinity
    const unit=this.zoom*Math.min(
      h*(narrow?.313:this.divided?.345:.39)/halfH,sideRoom/halfW,
      ribbon/Math.max(scarf,.01)
    )
    // Orthographic projection is in metres. Shift the projection plane so
    // picking, the brushed silhouette and the 3D models agree to the pixel.
    const cx=this.print||this.divided?.5:.525,cy=this.print?.5:this.divided?.51:narrow?.61:.54
    cam.left=x-cx*w/unit;cam.right=cam.left+w/unit
    cam.top=y+cy*h/unit;cam.bottom=cam.top-h/unit
    const a=axis*degrees,b=tilt*degrees
    cam.position.set(5.3*Math.sin(a)*Math.cos(b),5.3*Math.sin(b),5.3*Math.cos(a)*Math.cos(b))
    cam.lookAt(0,0,0);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }

  resize(p){
    if(!this.print)return super.resize(p)
    this.w=this.h=this.viewWidth=this.canvas.width
    this.configureCamera(p)
  }

  draw(p,ghosts=[],selected=-1,moved=0,phase=0,pace=0){
    if(!this.studio)return super.draw(p,ghosts,selected,moved,phase,pace)
    this.selection=selected
    if(this.skin==='ink'){
      this.resize(p)
      if(!this.w||!this.h)return
      this.drawInk(p,ghosts,moved,phase)
    }else{
      // Avoid drawing the player's own cursor underneath the edit handles.
      super.draw(p,ghosts,-1,moved,phase,pace)
    }
    // The shared renderer already invokes drawControls per anatomy pane.
    if(this.skin!=='anatomy'&&this.showJoints)this.drawControls(p,selected)
    if(!this.print)this.lastFrame=[p,ghosts,selected,moved,phase,pace]
  }

  drawInk(p,ghosts,moved,phase){
    const {ctx,w,h,ratio,camera:cam}=this
    if(!this.paper){
      this.paper=document.createElement('canvas')
      paper(this.paper,w,h,ratio)
    }
    const unit=h/(cam.top-cam.bottom)
    ctx.save()
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.drawImage(this.paper,0,0,w,h)
    if(this.grid.visible){
      ctx.strokeStyle='#263d3630';ctx.lineWidth=.75
      ctx.beginPath()
      const spacing=unit*.25
      const [ox,oy]=this.screen([0,0,moved%.25])
      for(let x=ox%spacing;x<w;x+=spacing){ctx.moveTo(x,0);ctx.lineTo(x,h)}
      for(let y=oy%spacing;y<h;y+=spacing){ctx.moveTo(0,y);ctx.lineTo(w,y)}
      ctx.stroke()
    }
    const [x,y]=this.screen([p[0][0],0,p[0][2]])
    ctx.save();ctx.translate(x,y);ctx.scale(unit,.047*unit)
    const shadow=ctx.createRadialGradient(0,0,0,0,0,.68)
    shadow.addColorStop(0,'#101c1866');shadow.addColorStop(1,'#19362b00')
    ctx.fillStyle=shadow;ctx.fillRect(-.68,-.68,1.36,1.36);ctx.restore()
    const ink=(q,z)=>{
      const pts=q.map(([x,y,d])=>{
        const [a,b,depth]=this.screen([x,y,d+z])
        return [a,b,-depth]
      })
      paintInk(ctx,pts,unit,0,phase/turn,{facing:-Math.sin(this.axis*degrees)})
    }
    for(let i=ghosts.length-1;i>=0;i--){ctx.globalAlpha=i?.09:.17;ink(...ghosts[i])}
    ctx.globalAlpha=1;ink(p,0)
    ctx.restore()
  }

  drawControls(p,selected){
    if(!this.studio)return super.drawControls(p,selected)
    const {ctx,ratio,viewWidth:w,h}=this
    const pts=p.map(q=>this.screen(q))
    const hot=this.selection
    const r=Math.min(4.25,Math.max(3.1,h*.008))
    ctx.save()
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.beginPath();ctx.rect(this.divided?this.viewX:0,0,w,h);ctx.clip()
    ctx.beginPath()
    for(let i=1;i<pts.length;i++){
      const [a,b]=pts[rig.parents[i]]
      ctx.moveTo(a,b);ctx.lineTo(pts[i][0],pts[i][1])
    }
    ctx.strokeStyle='#1e28265c';ctx.lineWidth=2;ctx.stroke()
    ctx.strokeStyle='#fffdf1a2';ctx.lineWidth=.92;ctx.stroke()
    function handle(i){
      const [x,y]=pts[i],active=i===hot
      if(active){
        ctx.beginPath();ctx.arc(x,y,r+7,0,turn)
        ctx.fillStyle='#e442223c';ctx.fill()
        ctx.lineWidth=1.2;ctx.strokeStyle='#d84126';ctx.stroke()
      }
      ctx.beginPath();ctx.arc(x,y,active?r+2.1:r,0,turn)
      ctx.fillStyle=active?'#e64020':'#fffdf5';ctx.fill()
      ctx.lineWidth=active?1.9:1.25;ctx.strokeStyle=active?'#fffef6':'#172624';ctx.stroke()
    }
    for(let i=0;i<pts.length;i++)if(i!==hot)handle(i)
    if(hot>=0)handle(hot)
    ctx.restore()
  }

  drawSquare(canvas,p,phase=0,pace=0){
    const size=canvas.width
    if(this.skin==='ink')return inkSquare(canvas,p,{size,yaw:this.axis,tilt:this.tilt,phase:phase/turn})
    // Draw the active profile into a temporary render view. Never resize
    // the interactive projection or let hidden DOM measurements change it.
    const gl=isCharacter(this.skin)?this.renderer:null
    const output=document.createElement('canvas')
    output.width=output.height=size
    const shot=Object.assign(Object.create(this),{
      print:true,canvas:output,ctx:output.getContext('2d'),ratio:1,showJoints:false,
      region:'all',divided:false,zoom:1,frames:[p],bounds:null,camera:this.camera.clone()
    })
    const guide=this.grid.visible
    try{
      this.grid.visible=false
      gl?.setSize(size/this.ratio,size/this.ratio,false)
      shot.draw(p,[],-1,0,phase,pace)
      canvas.height=size
      const c=canvas.getContext('2d')
      const bg=c.createRadialGradient(size*.5,size*.55,0,size*.5,size*.55,size*.72)
      const colors=this.skin==='neon'?['#202653','#0d1023']:this.skin==='chalk'?['#4f524d','#1b1e20']:['#364d5b','#0d171f']
      bg.addColorStop(0,colors[0]);bg.addColorStop(1,colors[1])
      c.fillStyle=bg;c.fillRect(0,0,size,size)
      c.drawImage(gl?.domElement??output,0,0,size,size)
      return canvas
    }finally{
      this.grid.visible=guide
      if(gl){
        gl.setSize(this.w,this.h,false)
        if(this.lastFrame)this.draw(...this.lastFrame)
      }
    }
  }
}
