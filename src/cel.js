import * as T from 'three'

// The key light lives in camera space. Band boundaries are slightly feathered
// so the painted highlights stay legible as the actor and camera rotate.
function celLight(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float keyLight = dot(normal, normalize(vec3(-0.52,0.72,0.56)));
    float sun = smoothstep(0.02,0.10,keyLight);
    float haze = smoothstep(-0.42,-0.30,keyLight);
    vec3 shade = mix(vec3(.37,.33,.57),vec3(.67,.62,.85),haze);
    vec3 tint = mix(shade,vec3(1.03,1.0,1.03),sun);
    float gleam = smoothstep(.94,.974,dot(normal,normalize(vec3(-.4,.59,.8))));
    float rim = smoothstep(.66,.98,1.-abs(normal.z));
    float gold = smoothstep(.22,.33,metalness);
    vec3 light = diffuseColor.rgb * tint + totalEmissiveRadiance*.11;
    light += diffuseColor.rgb * (.13 + .53*gold) * gleam;
    light += rim * (.045+.14*sun)*vec3(.63,.85,1.0);
    outgoingLight = mix(light,outgoingLight,.10 + .26*gold);
    #include <opaque_fragment>
  `)
}
function bodyLight(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float v = dot(normal,normalize(vec3(.76,.56,.42)));
    float wrap = smoothstep(-.55,.78,v);
    float key = smoothstep(-.08,.005,v);
    float rim = smoothstep(.57,.992,1.-abs(normal.z));
    vec3 shadow = mix(vec3(.58,.34,.36),vec3(.94,.74,.74),wrap);
    vec3 lit = mix(shadow,vec3(1.1,1.03,.99),key*.69);
    outgoingLight = diffuseColor.rgb * lit + rim*vec3(.23,.21,.25);
    #include <opaque_fragment>
  `)
}
function faceLight(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float v = dot(normal, normalize(vec3(-.3,.44,.85)));
    vec3 warm = mix(vec3(.84,.62,.66),vec3(.995,.969,.96),smoothstep(-.18,.34,v));
    outgoingLight = diffuseColor.rgb * warm + totalEmissiveRadiance*.026;
    #include <opaque_fragment>
  `)
}

// A narrow back shell outlines only major masses. Interior detailing such as
// eyelashes, embroidery and the mouth is already part of the model.
export function illustrate(actor){
  for(const [name,m] of Object.entries(actor.mat)){
    m.onBeforeCompile=name==='body'?bodyLight:name==='skin'||/^head(Ink|Line|Nose|Lip|Rose|Blush|Iris|Azure|Blue|White|Flash|Mouth|Shadow)$/.test(name)?faceLight:celLight
  }
  const ink=new T.MeshBasicMaterial({color:0x251d43,side:T.BackSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2})
  ink.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = position + normal * 0.00125;
    `)
  }
  const outlined=new Set(['skin','body','ice','velvet','night','headViolet','headDeep','headIndigo','silk','sole'])
  const meshes=[]
  actor.root.traverse(m=>{if(m.isMesh)meshes.push(m)})
  const keys=new Map(Object.entries(actor.mat).map(([name,m])=>[m,name]))
  for(const mesh of meshes)if(outlined.has(keys.get(mesh.material))){
    mesh.add(new T.Mesh(mesh.geometry,ink))
  }
}
