import * as T from 'three'

// Keep the pass inexpensive: the mesh casts a rim highlight in the existing
// material pass. Depth-tested additive sprites provide local light spill.
function haloMap(){
  const n=64,rgba=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const r=Math.hypot(2*(i+.5)/n-1,2*(j+.5)/n-1)
    const a=Math.max(0,Math.exp(-4*r)-.018)
    rgba.set([255,255,255,Math.round(a*255)],(j*n+i)*4)
  }
  const map=new T.DataTexture(rgba,n,n)
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

function lightEdges(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
    float rim = pow(1.0 - abs(normal.z), 3.5);
    vec3 sideLight = mix(vec3(0.05, 0.29, 0.62), vec3(0.33, 0.14, 0.21),
      smoothstep(-0.40, 0.75, normal.x));
    outgoingLight += rim * sideLight * max(0.0, 0.56 + normal.y * 0.4);
    #include <opaque_fragment>
  `)
}

// Two crossed strips taper out from the rear vents. Phase and extension come
// only from the current frame, so scrubbing backwards always gives the same pose.
function plume(group,side,material){
  const n=18,positions=new T.BufferAttribute(new Float32Array((n+1)*12),3)
  const geo=new T.BufferGeometry(),indices=[],colors=[]
  for(let j=0;j<=n;j++){
    const f=j/n,light=(1-f)**1.45
    for(let a=0;a<4;a++)colors.push(1,1,1,light)
    const k=j*4
    if(j)for(const i of [k,k+2])indices.push(i-4,i-3,i,i-3,i+1,i)
  }
  geo.setAttribute('position',positions)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.setIndex(indices)
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  group.add(mesh)
  return (phase,intensity)=>{
    mesh.visible=intensity>.04
    if(!mesh.visible)return
    for(let j=0;j<=n;j++){
      const f=j/n, k=j*4, t=phase*2-6*f+.5*side
      const radius=.025*(1-f**.65)*(.9+.1*Math.sin(t*2))
      const x=side*(.082+f*.14*intensity+.013*f*Math.sin(t))
      const y=-.022+f*intensity*(.18+.044*Math.sin(t))
      const z=-.158-f*(.11+.5*intensity)
      positions.setXYZ(k,x-radius,y,z);positions.setXYZ(k+1,x+radius,y,z)
      positions.setXYZ(k+2,x,y-radius,z);positions.setXYZ(k+3,x,y+radius,z)
    }
    positions.needsUpdate=true
  }
}

export function radiance(avatar){
  const {head,torso,mat}=avatar
  for(const m of [mat.shell,mat.metal,mat.inner,mat.edge])m.onBeforeCompile=lightEdges
  const map=haloMap(),sprites=[]
  function light(parent,x,y,z,width,height,alpha){
    const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,blending:T.AdditiveBlending}))
    sprite.position.set(x,y,z);sprite.scale.set(width,height,1)
    sprite.renderOrder=3
    sprites.push([sprite,alpha])
    parent.add(sprite)
  }
  const exhaust=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    depthWrite:false,blending:T.AdditiveBlending,transparent:true})
  const plumes=[]
  for(const s of [-1,1]){
    light(head,.043*s,-.012,.122,.15,.082,.84)
    light(head,.115*s,-.009,-.007,.091,.091,.69)
    light(torso,.094*s,-.048,.132,.14,.135,.62)
    light(torso,.082*s,-.023,-.176,.26,.23,.9)
    plumes.push(plume(torso,s,exhaust))
  }
  light(head,0,-.014,.13,.42,.04,.71)
  light(torso,0,-.073,.154,.30,.30,.93)
  light(torso,0,-.073,.155,.51,.019,.56)
  for(const {lower,leg} of avatar.limbs)if(leg)light(lower,.004,.18,.111,.13,.26,.55)
  return (p,phase,pace)=>{
    const airborne=Math.max(0,Math.min(p[16][1],p[20][1])-.06)
    const intensity=Math.min(1,pace/3+airborne*3)
    const brightness=.94+.06*Math.sin(phase*2)
    for(const [sprite,alpha] of sprites){
      sprite.material.color.copy(mat.accent.color)
      sprite.material.opacity=alpha*brightness
    }
    exhaust.color.copy(mat.accent.color)
    exhaust.opacity=intensity*.82
    for(const set of plumes)set(phase,intensity)
  }
}
