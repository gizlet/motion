// IDs distinguish hand-authored poses from locally inferred figures. The latter
// never require the original images to travel with the exported motion pack.
const groups=[
  ['hand','手工校对'],['stand','站姿'],['dance','舞步'],['sport','运动'],['low','坐跪'],
  ['figure','全身造型'],['single','单人动作'],['upper','上半身'],['pair','双人拆分'],['other','其他']
]
function groupOf(id){
  if(/^P\d{3}$/.test(id))return 'hand'
  const [source,group]=id.split('/')
  if((source==='study'||source==='atlas')&&groups.some(([key])=>key===group))return group
  return 'other'
}
export function poseFilter(select,resetList){
  let signature=''
  select.onchange=resetList
  return (clips,show)=>{
    select.parentElement.hidden=!show
    if(!show)return ()=>true
    const counts=new Map()
    for(const c of clips)if(c.frames.length===1){
      const k=groupOf(c.id)
      counts.set(k,(counts.get(k)||0)+1)
    }
    const options=groups.filter(([k])=>counts.has(k))
    const next=JSON.stringify([...counts])
    if(next!==signature){
      const prev=select.value,total=[...counts.values()].reduce((a,b)=>a+b,0)
      select.replaceChildren(new Option('全部定姿 · '+total,''))
      for(const [k,name] of options)select.add(new Option(name+' · '+counts.get(k),k))
      select.value=counts.has(prev)?prev:''
      signature=next
    }
    const key=select.value
    return c=>!key||groupOf(c.id)===key
  }
}
