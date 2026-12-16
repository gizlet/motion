import {paintInk} from './ink.js'
import {paper} from './landscape.js'

// Project a 21-joint pose into an orthographic view with a stable ground line.
// The ink renderer also works on an offscreen canvas with no DOM or WebGL.
export function projected(pose,yaw,tilt=0){
 const a=yaw*Math.PI/180,b=tilt*Math.PI/180
 return pose.map(([x,y,z])=>{
   const side=x*Math.cos(a)-z*Math.sin(a),forward=x*Math.sin(a)+z*Math.cos(a)
   return [side,y*Math.cos(b)-forward*Math.sin(b),forward*Math.cos(b)+y*Math.sin(b)]
 })
}
export function view(pose,w,h,yaw,tilt,zoom,still,small=false,jump=false){
 const pts=projected(pose,yaw,tilt)
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
 const spanX=Math.max(...xs)-Math.min(...xs)+.38,spanY=Math.max(...ys)-Math.min(...ys)+.32
 let unit=zoom*Math.min(h*(small?.88:.78)/(still?Math.max(spanY,1.02):jump?2.66:2.0),w*(small?.77:.78)/Math.max(spanX,1.38))
 const cx=(Math.max(...xs)+Math.min(...xs))*.5
 const cy=(Math.max(...ys)+Math.min(...ys))*.5
 const center=small||still
 // Leave room for the long ribbon as well as the skeleton, especially
 // when a side kick carries the head toward an edge of a square print.
 if(!small&&still){
   const facing=-Math.sin(yaw*Math.PI/180)<-.05?-1:1
   const endX=pts[4][0]-facing*1.2-cx
   unit=Math.min(unit,w*.453/Math.max(.1,Math.abs(endX)))
 }
 const x=w*(small?.51:.525)-(center?cx*unit:0)
 const y=h*(small?.52:w<h*1.16?.57:.54)+(center?cy:jump?1.15:.81)*unit
 return {unit,pts:pts.map(([u,v,d])=>[x+u*unit,y-v*unit,d]),x,y}
}
export function drawInkPose(ctx,pose,{width: w=ctx.canvas.width,height:h=ctx.canvas.height,yaw=-67,tilt=0,zoom=1,time=0,phase=0,still=false,small=false,jump=false}={}){
 const {pts,unit,x,y}=view(pose,w,h,yaw,tilt,zoom,still,small,jump)
 ctx.save()
 if(!small){
   const radius=.68*unit
   ctx.translate(x,y);ctx.scale(1,.047)
   const g=ctx.createRadialGradient(0,0,0,0,0,radius)
   g.addColorStop(0,'#101c1866');g.addColorStop(1,'#19362b00')
   ctx.fillStyle=g;ctx.fillRect(-radius,-radius,2*radius,2*radius)
   ctx.restore();ctx.save()
 }
 paintInk(ctx,pts,unit,time,phase,{facing:-Math.sin(yaw*Math.PI/180),small})
 ctx.restore()
}
export function drawSquare(canvas,pose,options={}){
 const side=options.size??1080
 paper(canvas,side,side,1)
 // Frame a still independently of the live viewport and its display zoom.
 drawInkPose(canvas.getContext('2d'),pose,{...options,still:true,width:side,height:side})
 return canvas
}
