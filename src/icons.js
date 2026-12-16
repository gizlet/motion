const paths={
  check:"M4 13l5 5L20 6",
  star:'m12 2 3 6.6 7 .8-5.1 4.9 1.4 7L12 18l-6.3 3.3 1.4-7L2 9.4l7-.8Z',
  close:'M5 5l14 14M19 5 5 19',up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',
  split:'M2 4h8v16H2zM14 4h8v16h-8z',
  square:'M3 3h18v18H3zM9 3v18M3 15h18',
  stack:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  surface:'M6 5h12l5 14H1L6 5ZM4 11h16M10 5 8 19m6-14 2 14',
  ghost:'M21 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M9 6a6.2 6.2 0 0 0 0 12M5 6a7 7 0 0 0 0 12',
  anchor:'M6 11V8a6 6 0 0 1 12 0v3M4 11h16v10H4zM12 15v2',
  redo:'M21 10H10a6 6 0 0 0 0 12h4M16 5l5 5-5 5',
  shuffle:'M3 6h2c6 0 6 12 13 12h3l-3-3m3 3-3 3M3 18h2c2 0 3-1 5-4m4-5c2-3 3-3 5-3h2l-3-3m3 3-3 3',
  palette:'M12 3a9 9 0 1 0 0 18c2 0 2-1.8 1.2-3.3-1.2-2.3-.1-3.7 2.3-3.7H18c2 0 3-1.6 3-3.5C21 6 16.8 3 12 3ZM8 9h.1M12 7h.1M16 9h.1M6.7 13h.1',
  cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.4 1-2 1.1-2 2.8m0 3h.01',
  upload:'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5',
  download:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  search:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0m-2 5 6 6',
  edit:'m16 3 5 5M4 20l5-1L21 7l-4-4L5 15z',
  copy:'M8 8h12v13H8zM4 16H3V3h13v1',
  focus:'M8 3H3v5m0 8v5h5m8 0h5v-5m0-8V3h-5M12 8a4 4 0 1 0 .01 0Z',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  collapse:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  play:'M7 4v16l13-8Z',pause:'M7 5h3v14H7ZM14 5h3v14h-3Z',
  start:'M6 5v14M18 5 8 12l10 7Z',back:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',step:'M18 5v14M6 5l10 7-10 7Z',
  loop:'M4 11V9a3 3 0 0 1 3-3h13m-3-3 3 3-3 3m3 4v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3',
  joint:'M11 6a4 4 0 1 1 8 1 4 4 0 1 1-8-1M5 14a4 4 0 1 1 4 7 4 4 0 1 1-4-7M10 14l3-4',
  skeleton:'M12 2a2 2 0 1 0 .01 0M4 8l8 2 8-2m-8 2v5m-5 7 5-7 5 7',
  helmet:'M4 16v-6a8 8 0 0 1 16 0v6l-4 5H8zM4 11h16m-16 5h16m-11-3v1m6-1v1',
  mirror:'M12 2v3m0 3v3m0 3v3m0 3v2M8 5 2 18h6ZM16 5l6 13h-6Z',
  undo:'M3 10h11a6 6 0 0 1 0 12h-4M8 5l-5 5 5 5',
  settings:'M3 7h8m6 0h4M3 17h4m6 0h8M17 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M13 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  key:'m12 3 9 9-9 9-9-9Z',addKey:'m12 2 10 10-10 10L2 12ZM9 12h6m-3-3v6',
  delete:'M3 6h18m-16 0 1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  restore:'M3 5v6h6m-6 0a9 9 0 1 1 1.7 6',
  github:'M9 21v-3a4 4 0 0 1 .6-2.3C5 15.2 3.5 13.2 3.5 10.2c0-1.6.6-3 1.5-4-.2-.6-.7-2 .2-4 0 0 1.2-.4 4.1 1.6a14 14 0 0 1 5.4 0c3-2 4.1-1.6 4.1-1.6.9 2 .4 3.4.2 4 .9 1 1.5 2.4 1.5 4 0 3-1.5 5-6.1 5.5A4 4 0 0 1 15 18v3M9 19c-4 1-4-2-6-2.5'
}
export function icon(id){
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['pause','play'].includes(id)?'currentColor':'none')+'"><path d="'+paths[id]+'"/></svg>'
}
export function icons(){
  for(const el of document.querySelectorAll('[data-icon]'))el.outerHTML=icon(el.dataset.icon)
}
