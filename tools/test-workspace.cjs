'use strict'
// Run after npm run build, with Playwright and Chromium installed.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {resolve} = require('node:path')

async function test(browser, file, viewport) {
  const {width} = viewport
  const p = await browser.newPage({offline:true, acceptDownloads:true, viewport, hasTouch:width<500})
  const errors = []
  p.setDefaultTimeout(8500)
  p.on('pageerror', e => errors.push(e.message.slice(0,300)))
  p.on('request', r => { if (/^(?:https?|wss?):/.test(r.url())) errors.push('external request ' + r.url().slice(0,100)) })
  p.on('popup', () => errors.push('unexpected new tab'))
  const loc = s => p.locator(s).first()
  const click = s => width < 500 ? loc(s).tap() : loc(s).click()
  const settle = () => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const put = async (s, v) => {
    await loc(s).evaluate((input,value) => {
      input.value = String(value)
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
    }, v)
    await settle()
  }
  const active = () => loc('#edit').getAttribute('aria-pressed')
  const state = () => p.evaluate(() => {
    const $ = id => document.getElementById(id)
    return {
      clip: $('clipcode').textContent.trim(), title: $('title').textContent.trim(),
      skin: $('scene').dataset.skin, skinLabel: $('skinLabel').textContent.trim(),
      angle: $('campos').textContent.trim(), zoom: $('zoom').textContent,
      speed: $('rate').value, track: $('track').value, time: $('counter').textContent,
      joint: $('joint').value, xyz: Array.from($('coords').querySelectorAll('output'), v => v.textContent),
      dirty: !$('dirty').hidden, keys: $('keys').textContent,
      category: $('categories').querySelector('[aria-pressed=true]')?.dataset.tab,
    }
  })
  const sameCanvas = async () => {
    assert.equal(p.url(),file, 'navigated away from the original workspace')
    assert.equal(await p.evaluate(() => window.__originalCanvas===document.getElementById('canvas') &&
      window.__originalScene===document.getElementById('scene') && window.__originalCanvas.isConnected), true,
      'canvas or viewport was replaced')
    assert.equal(await p.locator('#canvas:visible').count(),1)
    assert.deepEqual(errors,[])
  }
  const toggle = async open => {
    const before = await state()
    await click('#edit')
    await settle()
    assert.equal(await active(),String(open))
    assert.equal(await loc('#inspector').isVisible(),open)
    await sameCanvas()
    assert.deepEqual(await state(),before, 'edit toggle changed the clip, pose, camera, playback, or selection')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'page overflows horizontally')
  }
  const json = async action => {
    if (!await loc('#exports').isVisible()) await click('#export')
    const [d] = await Promise.all([p.waitForEvent('download'),click(action)])
    const stream = await d.createReadStream()
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    const pack = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    assert.equal(pack.version,1)
    assert.equal(pack.rig.names.length,21)
    return pack.clips
  }
  try {
    await p.goto(file,{timeout:30000})
    await loc('#items [data-clip="run"]').waitFor({state:'attached'})
    await settle()
    await p.evaluate(() => {
      window.__originalCanvas=document.getElementById('canvas')
      window.__originalScene=document.getElementById('scene')
    })
    p.on('framenavigated', f => { if (f===p.mainFrame()) errors.push('workspace navigated to ' + f.url()) })
    const initial = await state()
    assert.match(initial.clip,/^(base\/)?run$/)
    assert.equal(initial.title,'奔跑')
    const original = await p.evaluate(() => {
      const data = JSON.parse(document.getElementById('data').textContent)
      return data.pack.clips.find(c => c.id==='fight/kick')
    })
    assert(original)
    if (await active()==='true') await toggle(false)
    await click('#categories [data-tab=fight]')
    await click('#items [data-clip="fight/kick"]')
    await click('#skinToggle')
    await click('#quickSkins [data-skin=neon]')
    const half = await loc('#rate').evaluate(select => [...select.options].find(o => Number(o.value)===.5).value)
    await loc('#rate').selectOption(half)
    const max = +(await loc('#track').getAttribute('max'))
    const tick = Math.round(.18*max/original.duration)
    await put('#track',tick)
    const before = await state()
    assert.equal(before.clip,'fight/kick')
    assert.equal(before.skin,'neon')
    assert.equal(+before.speed,.5)
    assert.equal(+before.track,tick)
    // Deliberately exercise a non-default orbit and zoom before opening the inspector.
    const rect = await loc('#canvas').boundingBox()
    const x = rect.x+rect.width*.52, y = rect.y+rect.height*.46
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+46,y+29,{steps:5})
    await p.mouse.up()
    await loc('#canvas').dispatchEvent('wheel',{deltaY:-73,bubbles:true,cancelable:true})
    await settle()
    const moved = await state()
    assert.notEqual(moved.angle,before.angle,'orbit did not change the camera')
    assert.notEqual(moved.zoom,before.zoom,'wheel did not change zoom')
    await toggle(true)
    await loc('#joint').selectOption('7')
    const start = await state()
    assert.equal(start.joint,'7')
    assert.equal(start.xyz.length,3)
    const first = +start.xyz[0]
    await put('#coords input',first+.125)
    const changed = await state()
    assert.notDeepEqual(changed.xyz,start.xyz,'left wrist did not move')
    assert.equal(changed.dirty,true)
    await toggle(false)
    await toggle(true)
    await click('#record')
    const recorded = await state()
    assert.equal(recorded.dirty,false)
    assert.notEqual(recorded.keys,start.keys)
    await toggle(false)
    const single = await json('#saveCurrent')
    assert.equal(single.length,1)
    const current = single[0]
    assert.equal(current.id,original.id)
    assert.equal(current.frames.length,original.frames.length+1)
    assert(current.frames.some(f => Math.abs(f.time-.18)<.00005 && f.dirs.length===20))
    const all = await json('#save')
    assert(all.length>=55)
    assert.deepEqual(all.find(c => c.id===original.id),current)
    await toggle(true)
    await click('#undo')
    assert.deepEqual((await state()).xyz,start.xyz,'undo did not restore wrist')
    assert.deepEqual((await json('#saveCurrent'))[0],original,'undo did not restore the original clip')
    await click('#redo')
    assert.deepEqual((await json('#saveCurrent'))[0],current,'redo did not recover frame')
    await toggle(false)
    await sameCanvas()
    console.log('PASS',width,'unchanged canvas, orbit, zoom, speed, skin, draft, recorded frame, JSON, undo/redo',all.length,'clips')
  } catch (e) {
    console.error('FAIL',width,errors,await state().catch(()=>'No workspace state yet'))
    throw e
  } finally { await p.close() }
}

;(async()=>{
  const file = pathToFileURL(resolve(process.argv[2]||'docs/index.html')).href
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL||undefined,args:['--enable-unsafe-swiftshader','--hide-scrollbars','--disable-background-networking']})
  try {
    for (const viewport of [{width:1440,height:900},{width:390,height:844}]) await test(browser,file,viewport)
  } finally {await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1700));process.exitCode=1})
