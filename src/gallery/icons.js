const paths={
 display:'M3 4h18v12H3zM8 20h8m-4 0v-4',
 mobile:'M6 2h12v20H6zM11 19h2',
 game:'M8 6h8c5 0 6 9 6 11 0 4-4 2-7-2H9c-3 4-7 6-7 2 0-2 1-11 6-11zM6 11h4m-2-2v4m7-1h.3M18 10h.3',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14m0 3h.01',
 square:'M3 3h18v18H3zM8 3v18M3 16h18',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 down:'M12 4v16m-6-6 6 6 6-6',up:'m5 15 7-7 7 7',
 left:'m14 5-7 7 7 7',right:'m10 5 7 7-7 7',
 prev:'M6 5v14M18 5 8 12l10 7Z',next:'M18 5v14M6 5l10 7-10 7Z',
 play:'M6 4 20 12 6 20Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
 loop:'M3 10V9a4 4 0 0 1 4-4h13m-4-3 4 3-4 3M21 14v1a4 4 0 0 1-4 4H4m4-3-4 3 4 3',
 star:'m12 2 3 6.6 7 .8-5.1 4.9 1.4 7L12 18l-6.3 3.3 1.4-7L2 9.4l7-.8Z',
 close:'M5 5l14 14M19 5 5 19',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 orbit:'M7 7C-1 9-1 15 8 17c14 3 20-7 9-10M12 3v12m-2 5 3-3-3-3',
 focus:'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 ghost:'M21 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M9 6a6.2 6.2 0 0 0 0 12M5 6a7 7 0 0 0 0 12',
 expand:'M3 9V3h6M15 3h6v6m0 6v6h-6m-6 0H3v-6',
 drag:'M3 12h18m-4-4 4 4-4 4M7 8l-4 4 4 4M12 4v16'
}
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
