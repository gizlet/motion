// An ink wash built once per display size. Layers are seeded so the paper
// stays still while the actor moves and the camera orbits.
export function paper(canvas,w,h,scale){
 const W=canvas.width=Math.round(w*scale),H=canvas.height=Math.round(h*scale),c=canvas.getContext('2d',{willReadFrequently:true})
 c.scale(scale,scale)
 let n=43921
 const rand=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
 const {sin,cos,PI,pow,max,min,abs}=Math
 const fill=(x,y,a,b,col,angle=0)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,angle,0,PI*2);c.fill()}
 const path=(pts,ink)=>{c.fillStyle=ink;c.beginPath();for(const p of pts)c.lineTo(...p);c.closePath();c.fill()}
 const g=c.createLinearGradient(0,0,0,h)
 g.addColorStop(0,'#f2eee3');g.addColorStop(.7,'#faf8f0');g.addColorStop(1,'#f5f1e7')
 c.fillStyle=g;c.fillRect(0,0,w,h)
 const r=min(w*.228,h*.295),sun=[w*.595,h*.438]
 c.save();c.translate(...sun)
 const color=c.createLinearGradient(0,-r,0,r)
 color.addColorStop(0,'#c93c27');color.addColorStop(.58,'#e75134');color.addColorStop(1,'#ec7c52')
 const edge=Array.from({length:650},(_,i)=>{
   const a=PI*2*i/650,d=r*(1+rand()*.006+.0018*cos(4*a)+.001*sin(a*19))
   return [d*cos(a),d*sin(a)]
 })
 path(edge,color);c.clip()
 for(let i=0;i<5300;i++){
   const x=(rand()-.5)*r*2,y=(rand()-.5)*r*2
   fill(x,y,rand()*1.6+.1,rand()*.7+.05,rand()>.5?'#85270e18':'#fff1cd20')
 }
 for(let i=0;i<26;i++){
   const y=r*(.23+rand()*.77)
   const l=r*(.41+.51*rand())
   fill((rand()>.53?1:-1)*r*(.81+rand()*.52),y,l,r*.008*rand()+.1,'#fff9e5a3',-.032)
 }
 c.restore()
 const noise=(a,b,amount,pts)=>{
   if((b[0]-a[0])<1.22){pts.push(a);return}
   const m=[(a[0]+b[0])*.5,(a[1]+b[1])*.5+amount*(rand()-.5)]
   noise(a,m,amount*.567,pts);noise(m,b,amount*.567,pts)
 }
 function pine(x,y,l,col){
   const skew=rand()*.13-.065
   path([[x-l*.014,y+2],[x+skew*l,y-l],[x+l*.013,y+2]],col)
   for(let i=1;i<=9;i++){
     const z=1-i*.085,yy=y-l*z,xx=x+skew*l*z,r=(.025+.008*i)*l
     for(const s of [-1,1]){
       const e=xx+s*(.39+rand()*.9)*r
       path([[xx,yy-l*.079],[e,yy+l*(.023+rand()*.07)],[xx,yy+l*.043]],col)
     }
   }
 }
 function ridge(nodes,opacity,col,fog,trees){
   const pts=[],roots=nodes.map(([a,b])=>[a*w,b*h])
   for(let i=1;i<roots.length;i++)noise(roots[i-1],roots[i],h*.069,pts)
   pts.push(roots.at(-1))
   const low=min(...pts.map(p=>p[1]))
   const grad=c.createLinearGradient(0,low,0,fog*h)
   grad.addColorStop(0,col);grad.addColorStop(.51,col+'ae');grad.addColorStop(1,col+'00')
   c.save();c.globalAlpha=opacity
   path([...pts,[w,h],[0,h]],grad)
   for(const [x,y] of pts){
     if(rand()<.36)continue
     const s=x>w*.5?-1:1,l=(.005+rand()*.127)*h
     c.globalAlpha=.05+rand()*.15
     fill(x+s*l*.25,y+l*.46,rand()*2.2+.1,l*.45,grad,-s*.48)
     if(trees&&rand()<.32&&y<h*fog*.947){
       c.globalAlpha=opacity*(.13+rand()*.36)
       pine(x,y+2,h*(.009+pow(rand(),3)*trees),col)
     }
   }
   c.restore()
 }
 ridge([[0,.52],[.062,.54],[.11,.475],[.19,.563],[.24,.51],[.4,.74],[.49,.69],[.55,.724],[.7,.62],[.75,.528],[.82,.58],[.88,.456],[.96,.38],[1,.43]],.27,'#748984',.772,0)
 ridge([[0,.49],[.065,.568],[.19,.655],[.235,.622],[.32,.75],[.465,.81],[.56,.758],[.67,.71],[.73,.66],[.805,.49],[.845,.538],[.93,.501],[1,.398]],.35,'#506562',.824,.035)
 ridge([[0,.54],[.062,.62],[.14,.675],[.23,.77],[.315,.798],[.42,.87],[.65,.883],[.78,.73],[.82,.694],[.904,.557],[.96,.62],[1,.536]],.55,'#425852',.866,.052)
 ridge([[0,.625],[.039,.699],[.109,.743],[.207,.847],[.314,.89],[.68,.91],[.82,.827],[.896,.761],[.992,.601],[1,.619]],.77,'#203936',.908,.101)
 ridge([[0,.735],[.049,.763],[.12,.843],[.27,.943],[.72,.965],[.958,.78],[1,.727]],.98,'#192d2a',.953,.132)
 for(let i=0;i<570;i++){
   const x=rand()*w,y=h*(.81+rand()*.18)
   fill(x,y,.2+rand()**6*w*.077,.04+rand()*.49,rand()>.56?'#31413b23':'#ffffff8c')
 }
 for(const [ax,ay,s] of [[.745,.281,1],[.769,.237,.65],[.798,.273,.45],[.827,.201,.52],[.279,.435,.51],[.308,.412,.7]]){
   const x=w*ax,y=ay*h,r=s*min(w,h)*.021
   c.save();c.translate(x,y);c.rotate(-.23+rand()*.48)
   c.fillStyle='#283530';c.beginPath();c.moveTo(-r,-r*.45)
   c.quadraticCurveTo(-r*.24,-r*.45,0,0);c.quadraticCurveTo(r*.29,-r*.56,r,-r*.38)
   c.quadraticCurveTo(r*.49,-r*.38,0,r*.22);c.quadraticCurveTo(-r*.42,-r*.31,-r,-r*.45);c.fill();c.restore()
 }
 const buf=c.getImageData(0,0,W,H),d=buf.data
 for(let i=0;i<d.length;i+=4){
   const grit=(rand()+rand()-1)*13
   d[i]+=grit;d[i+1]+=grit;d[i+2]+=grit
 }
 c.putImageData(buf,0,0)
 for(let i=0;i<w*h*.005;i++)fill(rand()*w,rand()*h,rand()*1.7,.1+rand()*.26,'#53432b19',rand()*3)
}
