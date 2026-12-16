// Original one-frame studies. Directions are authored in a pelvis-local frame:
// +X points to the performer's left, +Y is up, +Z faces the audience.
import {rig,add,sub,mul,unit,cross,reach,fromPoints} from './motion.js'
import {ground} from './catalog.js'

const radians=degrees=>degrees*Math.PI/180
function turn([x,y,z],degrees){
  const a=radians(degrees),c=Math.cos(a),s=Math.sin(a)
  return [x*c+z*s,y,z*c-x*s]
}
const axis=([x,z])=>unit([x,1,z])
const step=(p,i,d)=>{p[i]=add(p[rig.parents[i]],mul(unit(d),rig.lengths[i]))}

// Ankle tracks are [x, z, toe heading, knee pole x, knee pole z,
// ankle height, toe height]. Raised feet may also use an explicit toe vector.
function foot(x,z,angle=0,kneeX,kneeZ,y=.069,toe=.024){
  const facing=turn([0,0,1],angle)
  const pole=[kneeX??facing[0],.55,kneeZ??facing[2]]
  return {target:[x,y,z],pole,angle,toe}
}
function knee(angle,back,height=.051,ankle=.069,toe=.024){
  return {angle,back,height,ankle,toe}
}
function feet(p,tracks){
  const pins={}
  for(const [j,leg] of tracks.entries()){
    const i=13+4*j
    if(leg.target){
      // Reach acts on a complete four-point chain, including the toe.
      step(p,i+1,[0,-1,1]);step(p,i+2,[0,-1,-1]);step(p,i+3,[0,0,1])
      reach(p,i,leg.target,rig,leg.pole)
    }else{
      // A kneeling leg rests its knee and ankle at the respective clearances.
      for(const [n,y,angle] of [[i+1,leg.height,leg.angle],[i+2,leg.ankle,leg.back]]){
        const dy=y-p[n-1][1]
        p[n]=add(p[n-1],turn([0,dy,Math.sqrt(rig.lengths[n]**2-dy**2)],angle))
      }
    }
    const toe=leg.toe??.024
    if(Array.isArray(toe))step(p,i+3,toe)
    else{
      const dy=toe-p[i+2][1]
      step(p,i+3,turn([0,dy,Math.sqrt(Math.max(0,rig.lengths[i+3]**2-dy**2))],leg.back??leg.angle))
    }
    if(p[i+3][1]<.025 || p[i+2][1]<.074)pins[j?'R':'L']=p[i+2].slice()
  }
  return pins
}

function study(id,name,{height,legs,arms,spine,head=[0,.05],yaw=0,twist=0,roll=0,brace}){
  const p=[]
  const lateral=unit([1,roll,0])
  // Lower the pelvis to accommodate the longest supporting leg. Never stretch a bone.
  for(const [j,leg] of legs.entries()){
    if(!leg.target)continue
    const hip=mul(lateral,(j?-.095:.095)),[x,y,z]=sub(leg.target,hip)
    const max=rig.lengths[14]+rig.lengths[15]-.001
    height=Math.min(height,y+Math.sqrt(Math.max(0,max*max-x*x-z*z)))
  }
  p[0]=[0,height,0]
  step(p,13,lateral);step(p,17,mul(lateral,-1))
  const pins=feet(p,legs)
  const lower=axis(spine[0]),upper=axis(spine[1])
  step(p,1,lower);step(p,2,upper)
  step(p,3,unit(add(upper,axis(head))))
  step(p,4,axis(head))
  const shoulder=unit(cross(upper,turn([0,0,1],twist)))
  for(const [j,[humerus,forearm,hand=forearm]] of arms.entries()){
    const index=j?9:5
    step(p,index,mul(shoulder,j?-1:1))
    for(const [k,direction] of [humerus,forearm,hand].entries()){
      step(p,index+1+k,turn(direction,twist))
    }
    if(j===0 && brace){
      // The weight-bearing palm needs an exact height, including after a lean.
      const [x,,z]=p[index]
      const [dx,dz]=brace
      reach(p,index,[x+dx,.053,z+dz],rig,[.26,-.1,-1])
      step(p,index+3,[1,-.16,.12])
    }
  }
  for(const side of Object.keys(pins))pins[side]=turn(pins[side],yaw)
  const frame=ground(fromPoints(p.map(v=>turn(v,yaw)),0,pins))
  return {id:'study/'+id,name,duration:1,loop:false,frames:[frame]}
}

// Each arm is a three-part gesture: upper arm, forearm, then the hand.
// A shared direction at the wrist gives a long smooth line when reaching.
export function studies(){
  const poses=[]
  const addStudy=(id,name,data)=>poses.push(study(id,name,data))
  const relaxed=s=>[[s*.14,-1,-.12],[s*.03,-1,.23],[-s*.08,-1,.08]]
  addStudy('stand/lookout','搭手远望',{
    height:.927,legs:[foot(.13,-.04,16),foot(-.33,.19,-24)],
    spine:[[.08,0],[.1,.14]],head:[-.11,-.09],yaw:-2,twist:6,
    arms:[relaxed(1),[[-.53,.04,.63],[.49,.63,-.19],[1,.01,-.15]]]
  })
  addStudy('stand/fold','抱臂凝思',{
    height:.917,legs:[foot(.34,.16,21),foot(-.11,-.04,-9)],
    spine:[[-.11,-.06],[.04,.03]],head:[.14,.29],yaw:9,twist:-17,
    arms:[[[.08,-.80,.55],[-1,.38,-.03],[-1,.35,-.35]],
          [[-.06,-.78,.68],[1,.13,.03],[1,.28,-.35]]]
  })
  addStudy('stand/welcome','张臂迎接',{
    height:.906,legs:[foot(.285,-.01,24),foot(-.27,.02,-22)],
    spine:[[0,.03],[0,-.11]],head:[.03,-.28],yaw:-8,
    arms:[[[1,-.33,.57],[1,.22,.86],[.86,.5,.31]],
          [[-1,-.33,.57],[-1,.22,.86],[-.86,.5,.31]]]
  })
  addStudy('stand/palms','双手合十',{
    height:.932,legs:[foot(.073,.007,14),foot(-.073,.007,-14)],
    spine:[[0,.015],[0,.056]],head:[0,.34],yaw:-3,
    arms:[[[.24,-.87,.39],[-1,.42,.31],[-.16,1,.12]],
          [[-.24,-.87,.39],[1,.42,.31],[.16,1,.12]]]
  })
  addStudy('stand/guide','侧身指路',{
    height:.895,legs:[foot(.35,.13,38),foot(-.16,-.085,-9)],
    spine:[[-.12,.09],[.11,.01]],head:[.28,.03],yaw:3,twist:-9,
    arms:[[[1,-.12,.05],[1,.22,.06],[1,.17,0]],
          [[-.13,-1,.05],[.61,.35,.78],[.94,.27,.10]]]
  })
  addStudy('stand/bow','俯身致意',{
    height:.913,legs:[foot(.118,.097,13),foot(-.115,.095,-13)],
    spine:[[0,.73],[0,1.56]],head:[0,2.1],yaw:43,
    arms:[[[.1,-1,-.25],[-.69,-1,.14],[-.94,-.53,.24]],
          [[-.1,-1,-.25],[.69,-1,.04],[.94,-.53,-.02]]]
  })

  addStudy('dance/swan','燕式平衡',{
    height:.924,legs:[foot(.021,.105,10),foot(-.166,-.858,190,0,1,.945,[0,.08,-1])],
    spine:[[.12,1.3],[.19,2.63]],head:[.22,.45],yaw:38,twist:-5,
    arms:[[[.74,.08,.89],[.41,.33,1],[.16,.2,1]],
          [[-1,.30,-.37],[-1,.36,-.22],[-1,-.08,.14]]]
  })
  addStudy('dance/crown','圆臂立踵',{
    height:.986,legs:[foot(.071,-.083,34,.51,.86,.14),foot(-.071,-.108,-34,-.51,.86,.14)],
    spine:[[.04,0],[-.02,-.11]],head:[-.22,-.21],yaw:-9,
    arms:[[[.41,.86,.34],[-.81,.77,.12],[-1,.04,.03]],
          [[-.41,.86,.34],[.81,.77,.12],[1,.04,.03]]]
  })
  addStudy('dance/ribbon','斜身舒展',{
    height:.864,legs:[foot(.135,.015,18),foot(-.503,.146,-43,-.46,.5,.161,.024)],
    spine:[[.4,.07],[.92,-.08]],head:[.5,-.21],yaw:-8,
    arms:[[[.81,-.58,.21],[1,-.18,.19],[1,.25,.15]],
          [[.23,1,.22],[.91,.48,.17],[1,-.07,.09]]]
  })
  addStudy('dance/passe','提膝转身',{
    height:.928,legs:[foot(-.02,-.018,8),foot(-.142,.106,-8,-1,.51,.514,[.2,-1,.04])],
    spine:[[.22,0],[.12,-.07]],head:[-.06,-.21],yaw:-8,twist:-21,
    arms:[[[.53,.86,.24],[-.4,1,.03],[-1,.27,.13]],
          [[-1,-.08,.3],[-1,.06,.28],[-.9,-.32,.06]]]
  })
  addStudy('dance/plie','二位半蹲',{
    height:.672,legs:[foot(.4,0,62,1,.25),foot(-.4,0,-62,-1,.25)],
    spine:[[0,-.05],[0,.06]],head:[.2,-.08],yaw:-11,
    arms:[[[.73,-1,.41],[-.72,-.38,1],[-1,.1,.35]],
          [[-.73,-1,.41],[.72,-.38,1],[1,.1,.35]]]
  })
  addStudy('dance/cross','交叉拧身',{
    height:.886,legs:[foot(-.139,.265,6,.54,1),foot(.071,-.205,9,-.41,1)],
    spine:[[-.18,.03],[-.43,-.06]],head:[.15,.07],yaw:-16,twist:24,
    arms:[[[.83,.51,.25],[.61,.9,.04],[.86,.39,.21]],
          [[-.73,-.64,.11],[-.59,-.9,-.16],[-1,.04,.12]]]
  })

  addStudy('sport/start','起跑预备',{
    height:.675,legs:[foot(.15,.302,8,.08,1),foot(-.159,-.646,-8,-.12,1,.142,.024)],
    spine:[[0,1.21],[0,1.9]],head:[0,.41],yaw:55,twist:19,
    arms:[[[.06,.29,-1],[.16,-.72,-.84],[.03,-.71,-.55]],
          [[-.35,-1,.13],[-.1,.22,.98],[.16,.55,.95]]]
  })
  addStudy('sport/serve','抛球发球',{
    height:.863,legs:[foot(.23,.27,17),foot(-.26,-.28,-19)],
    spine:[[.1,-.18],[-.28,-.41]],head:[.14,-.65],yaw:19,twist:-22,
    arms:[[[.32,1,.38],[.14,1,.25],[.03,1,.17]],
          [[-.76,.19,-.59],[.52,.83,.12],[.4,.64,.35]]]
  })
  addStudy('sport/glide','速滑压弯',{
    height:.672,legs:[foot(.11,.105,16,.42,1),foot(-.53,-.505,-35,-.34,1,.20,[-.39,-.42,.81])],
    spine:[[.65,1.05],[1.36,1.14]],head:[.18,.26],yaw:2,twist:-27,
    arms:[[[.52,-.56,.84],[.41,.27,1],[.48,.31,.81]],
          [[-.82,.16,-.24],[-.87,-.13,-.31],[-1,-.12,-.39]]]
  })
  addStudy('sport/defend','横移防守',{
    height:.632,legs:[foot(.563,-.06,39,.73,1),foot(-.44,.13,-25,-.42,1)],
    spine:[[-.2,.37],[-.33,.58]],head:[-.1,.04],yaw:-12,
    arms:[[[1,-.24,.18],[.65,.57,.54],[.34,.88,.16]],
          [[-1,-.46,.25],[-.84,-.18,.59],[-.92,.22,.24]]]
  })
  addStudy('sport/stretch','弓步上举',{
    height:.624,legs:[foot(.19,.432,5,.19,1),foot(-.27,-.592,-35,.02,1)],
    spine:[[0,-.03],[0,-.19]],head:[0,-.28],yaw:26,
    arms:[[[.57,1,.07],[.08,1,.03],[.09,1,.12]],
          [[-.57,1,.07],[-.08,1,.03],[-.09,1,.12]]]
  })
  addStudy('sport/throw','投掷蓄力',{
    height:.813,legs:[foot(.27,.34,19),foot(-.255,-.352,-26)],
    spine:[[-.21,-.17],[-.18,-.24]],head:[.25,.04],yaw:20,twist:-46,
    arms:[[[.9,-.09,.37],[.93,.36,.25],[.91,.15,.23]],
          [[-.91,.1,-.12],[.07,.92,-.37],[.17,.9,-.5]]]
  })

  addStudy('low/hug','抱膝小憩',{
    height:.112,legs:[foot(.129,.47,12,.08,1),foot(-.14,.52,-11,-.08,1)],
    spine:[[0,-.08],[0,.36]],head:[.15,.62],yaw:27,
    arms:[[[.31,-.35,.9],[-.95,.2,.15],[-1,0,-.22]],
          [[-.31,-.4,.89],[.9,.08,.2],[1,0,-.19]]]
  })
  addStudy('low/side','侧坐回首',{
    height:.105,legs:[knee(-8,-85,.16),knee(-53,-151,.114)],brace:[.232,-.091],
    spine:[[.38,-.18],[.26,-.05]],head:[-.24,.06],yaw:-7,twist:22,
    arms:[[[.22,-1,-.16],[.12,-1,-.34],[.66,-.11,-.72]],
          [[-.58,-.72,.38],[-.03,-.67,.79],[.08,-.21,1]]]
  })
  addStudy('low/kneel','单膝礼',{
    height:.466,legs:[foot(.205,.422,12,.12,1),knee(-17,-167)],
    spine:[[0,.034],[.04,.1]],head:[-.19,.36],yaw:23,
    arms:[[[.24,-1,.13],[-.17,-.67,.74],[-.32,-.15,.94]],
          [[-.46,-1,.08],[.73,.38,.52],[.86,.14,.11]]]
  })
  addStudy('low/fold','坐姿前屈',{
    height:.106,legs:[foot(.165,.858,0,.05,1,.069,[.12,.96,.19]),foot(-.17,.854,0,-.06,1,.069,[-.16,.98,.21])],
    spine:[[0,1.41],[0,2.38]],head:[0,2.6],yaw:51,
    arms:[[[.19,-.32,.92],[-.12,-.24,.9],[.07,-.07,1]],
          [[-.19,-.32,.92],[.12,-.24,.9],[-.07,-.07,1]]]
  })
  addStudy('low/lotus','盘腿静坐',{
    height:.12,legs:[knee(35,-76,.167,.151,[-1,-.17,.08]),knee(-35,84,.17)],
    spine:[[0,.04],[0,-.07]],head:[0,.13],yaw:-8,
    arms:[[[.48,-1,.08],[-.06,-.49,1],[.16,.38,.99]],
          [[-.48,-1,.08],[.06,-.49,1],[-.16,.38,.99]]]
  })
  addStudy('low/arc','跪姿侧伸',{
    height:.432,legs:[knee(12,170),foot(-.862,.008,-79,-.09,.9)],brace:[.16,.061],
    spine:[[.74,.05],[1.55,.02]],head:[1.17,-.11],yaw:-14,
    arms:[[[.26,-1,.1],[.05,-1,.03],[.55,-.71,.08]],
          [[.37,.94,.03],[.96,.22,.1],[1,-.17,.04]]]
  })
  return poses
}
