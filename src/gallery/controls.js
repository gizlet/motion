// The host owns controller mapping, focus and storage in a sandboxed frame.
import {guest} from '/sdk/input/1.js'
const input=guest()
if(input.hosted)document.documentElement.classList.add('hosted')
else{
  const pad=document.querySelector('.padbar')
  pad.replaceChildren()
  for(const [key,title] of Object.entries({up:'▲',down:'▼',left:'◀',right:'▶',l1:'L',r1:'R',y:'Y',x:'X',b:'B',a:'A'})){
    const button=document.createElement('button')
    button.textContent=title
    button.dataset.action=key
    button.title=input.keysFor(key).join(' / ')
    button.onpointerdown=e=>{
      button.setPointerCapture(e.pointerId)
      input.press('pointer-'+e.pointerId,key)
    }
    button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>input.release('pointer-'+e.pointerId)
    pad.append(button)
  }
}
await input.ready
await import('./gallery.js')
