// Run from the repository root. Playwright lives outside the game dependencies.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profiles = {
  desktop: [1280, 720, 1, 1], fullhd: [1920, 1080, 1, 1],
  slow: [1280, 720, 1, 4], touch: [390, 844, 3, 1],
  soak: [1280, 720, 1, 1], repeat: [1280, 720, 1, 1]
};
const name = process.argv[2], dest = process.argv[3];
const [width, height, dpr, cpu] = profiles[name], touch = name === 'touch';
const out = path.join(dest, name + '.json');
const html = fs.readFileSync('dist/index.html');
const data = {
  name, width, height, dpr, cpu, touch, start: new Date().toISOString(),
  git: execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim(),
  htmlBytes: html.length, sha256: createHash('sha256').update(html).digest('hex'),
  node: process.version, playwright: require('playwright/package.json').version,
  host: [process.platform, require('node:os').release(), process.arch, require('node:os').cpus()[0].model, require('node:os').totalmem()],
  windows: [], transitions: [], errors: []
};
const round = n => Math.round(n * 1000) / 1000;
function gpu() {
  if (process.platform !== 'darwin') return null;
  const s = execFileSync('/usr/sbin/ioreg', ['-r','-c','IOAccelerator','-l'], {encoding:'utf8', maxBuffer:8388608});
  const m = s.match(/"Device Utilization %"\s*=\s*(\d+)/);
  return m ? Number(m[1]) : null;
}
async function background() {
  const a = [];
  for (let i = 0; i < 5; i++) { a.push(gpu()); await sleep(1000); }
  return a;
}

// This callback never writes to the engine. It runs after the game's own rAF.
function samplePage(ms) {
  const k = window.__kopi, island = k.island, r = k.renderer.info;
  const state = () => ({
    screen: document.body.dataset.screen, sky: k.weather.name, level: k.weather.level,
    hour: k.env.time, pos: k.S.mode === 'street' ? [k.street.you.x,k.street.you.z] : k.fly.pos.toArray(),
    main: [k.post.main.width,k.post.main.height,k.post.main.samples], scale:k.scale, ratio:k.post.ratio,
    mirror: [k.refl.rt.width,k.refl.rt.height,k.refl.on.value],
    shadow: [k.env.sun.shadow.map.width,k.env.sun.shadow.map.height],
    ...r.memory, programs:r.programs.length, teaser:!document.querySelector('#watch video').paused,
    island:island.state, requests:island.log.requests, bytes:island.log.bytes,
    failed:island.log.failed, dropped:island.log.dropped, jobs:island.log.ms.length,
    sectors:island.sectors.filter(o=>o.state==='ready').length,
    airports:island.airports.filter(o=>o.state==='ready').map(o=>o.name)
  });
  return new Promise(resolve => {
    const w = {dt:[], counts:[], changes:[], long:[]};
    const collect = entries => entries.forEach(t=>w.long.push([Math.round(t.startTime), t.duration]));
    const obs = new PerformanceObserver(list=>collect(list.getEntries()));
    obs.observe({type:'longtask'});
    let prev, last, sig;
    function tick(t) {
      const f = r.render.frame;
      if (prev === undefined) { w.t0=t; w.before=state(); }
      else {
        w.dt.push(Math.round((t-prev)*10));
        // r.render.calls is stale when the atlas suppresses 3D rendering.
        const fresh = f !== last;
        const vals = [fresh?r.render.calls:0, fresh?r.render.triangles:0, f-last, island.chores, island.log.requests];
        w.counts.push(vals);
      }
      const s = [k.post.main.width,k.post.main.height,document.body.dataset.screen];
      if (s.join()!==sig) { w.changes.push([w.dt.length,...s]); sig=s.join(); }
      prev=t; last=f;
      if (t-w.t0<ms) requestAnimationFrame(tick);
      else {
        w.t1=t; w.after=state(); collect(obs.takeRecords()); obs.disconnect(); resolve(w);
      }
    }
    requestAnimationFrame(tick);
  });
}

async function run(browser) {
  const sys = await browser.newBrowserCDPSession();
  data.browser = browser.version();
  data.adapter = (await sys.send('SystemInfo.getInfo')).gpu.devices[0].deviceString;
  const ctx = await browser.newContext({viewport:{width,height},screen:{width,height},deviceScaleFactor:dpr,isMobile:touch,hasTouch:touch});
  // Supply the actual dist files to page and worker requests without starting a service.
  const origin = 'https://kopi.test';
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin!==origin || !/^\/(?:index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(u.pathname)) return route.abort();
    return route.fulfill({path:'dist'+u.pathname});
  });
  const page = await ctx.newPage(), cd = await ctx.newCDPSession(page);
  page.on('pageerror', e=>data.errors.push(e.message));
  page.on('console', m=>{if (m.type()==='error') data.errors.push(m.text().slice(0,200));});
  await cd.send('Performance.enable');
  await cd.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  async function metrics() {
    const {processInfo} = await sys.send('SystemInfo.getProcessInfo');
    const {metrics} = await cd.send('Performance.getMetrics');
    const heap = await cd.send('Runtime.getHeapUsage');
    const m = Object.fromEntries(metrics.map(x=>[x.name,x.value]));
    return {time:m.Timestamp, tasks:m.TaskDuration, script:m.ScriptDuration, heap,
      processes:processInfo.map(p=>[p.type,p.id,p.cpuTime])};
  }
  await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded', timeout:120000});
  await page.waitForFunction(()=>window.__kopi && document.body.dataset.screen==='title',null,{timeout:150000});
  data.ready = await page.evaluate(()=>{
    const g = window.__kopi.renderer.getContext();
    return {ms:performance.now(),renderer:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      coarse:matchMedia('(pointer: coarse)').matches,screen:[screen.width,screen.height],dpr:devicePixelRatio};
  });
  console.log(name, data.ready);
  async function sample(scene, seconds) {
    const a=await metrics(), gpuPct=[];
    const timer=setInterval(()=>gpuPct.push(gpu()),1000);
    let w;
    try { w=await page.evaluate(samplePage,seconds*1000); } finally { clearInterval(timer); }
    const b=await metrics();
    const delta = type => b.processes.reduce((sum,[kind,pid,t])=>{
      const start = a.processes.find(p=>p[1]===pid);
      return sum + (start && (!type || type===kind) ? t-start[2] : 0);
    },0);
    const dur=b.time-a.time;
    Object.assign(w,{scene,a,b,gpuPct,chromePct:round(100*delta()/dur),rendererPct:round(100*delta('renderer')/dur),
      gpuProcessPct:round(100*delta('GPU')/dur),mainPct:round(100*(b.tasks-a.tasks)/dur)});
    data.windows.push(w);
    console.log(scene, w.after.screen,w.after.sky,w.after.main, round(w.dt.length*1000/(w.t1-w.t0)),w.chromePct,gpuPct,w.after.requests,w.after.failed);
    if (w.changes.some(s=>s[3]!==w.after.screen)) throw Error('screen changed during '+scene);
  }
  async function action(id, screen, key) {
    await sleep(520);
    // Touch HUD controls issue a keydown on pointerdown and suppress click.
    const hudTap = touch && ['menuBtn','sMenu'].includes(id);
    await page.evaluate(key=>{
      window.auditTransition = new Promise(resolve=>{
        window.addEventListener(key?'keydown':'click', e=>{
          const t=performance.now(), from=document.body.dataset.screen;
          requestAnimationFrame(()=>{
            const first=performance.now()-t;
            requestAnimationFrame(()=>resolve({t,from,first,second:performance.now()-t,to:document.body.dataset.screen}));
          });
        },{capture:true,once:true});
      });
    },key || hudTap);
    if (key) await page.keyboard.press(key);
    else if (hudTap) {
      const {x,y,width,height}=await page.locator('#'+id).boundingBox();
      await page.touchscreen.tap(x+width/2,y+height/2);
    }
    else if (touch) await page.locator('#'+id).tap({timeout:8000});
    else await page.locator('#'+id).click({timeout:8000});
    const timing=await page.evaluate(()=>Promise.race([window.auditTransition,new Promise(resolve=>setTimeout(()=>resolve(null),5000))]));
    if (!timing) throw Error('No input timing for '+id);
    data.transitions.push({id,...timing});
    if(timing.to!==screen) throw Error(id+' '+JSON.stringify(timing));
  }
  const pause = street=>action(street?'sMenu':'menuBtn',street?'street-pause':'pause',touch?null:'p');
  const weather = async (parent,v)=>{
    await page.locator('#'+parent+' [data-set=sky]').selectOption(v);
    await page.waitForFunction(v=>window.__kopi.weather.level===v,v==='storm'?3:0,{timeout:45000});
    await sleep(600);
  };
  async function shot(id) {
    if (!process.argv[4]) return;
    const file=path.join(process.argv[4], name+'-'+id+'.jpg');
    if(fs.existsSync(file)) throw Error('existing screenshot '+file);
    await page.screenshot({path:file,scale:'css',type:'jpeg',quality:84});
  }
  await sleep(3000);
  await sample('home',10);
  await action('goFlight','flight-pick');
  await sample('preload',4);
  await page.waitForFunction(()=>window.__kopi.island.state==='open',{},{timeout:15000});
  const fly=async (scene,seconds)=>{
    await action('goFree','play'); await sleep(1200); await sample(scene,seconds); await pause(false);
  };
  if (name==='soak') {
    for (let i=0;i<10;i++) {
      const place=i%2?'changi':'bay';
      await page.selectOption('#fpStart',place);
      await sample('load-'+place,3);
      await fly('fly-'+place,24);
      if (i<9) await action('change','flight-pick');
    }
    // Hold the same camera and vary only the browser viewport. Keep dynamic scaling.
    for (const [label,w,h] of [['720a',1280,720],['1080',1920,1080],['720b',1280,720]]) {
      await page.setViewportSize({width:w,height:h});
      await sleep(3200);
      await sample('pause-'+label,8);
    }
    await action('quit','title');
    await action('goStreet','street-pick');
    await action('spFree','street');
    for (const mode of ['walk','drive']) {
      if (mode==='drive') { await pause(true); await action('stLap','street'); }
      await sleep(1600);
      await page.keyboard.down('w');
      await sample(mode,6);
      await page.keyboard.up('w');
      data.windows.at(-1).inCar=await page.evaluate(()=>!!window.__kopi.street.you.car);
    }
  } else {
    await fly('flight',12);
    await sample('pause',8);
    await action('setTarget','map');
    await sample('map',6);
    await action('atBack','pause');
    await action('change','flight-pick');
    await weather('flightPick','storm');
    await action('goFree','play'); await sleep(1200); await sample('storm',12);
    await shot('storm');
    await pause(false); await action('quit','title');
    await action('goStreet','street-pick');
    await weather('streetPick','clear');
    await action('spFree','street'); await sleep(1600);
    await sample('street',10);
    await shot('street');
    await pause(true);
    await sample('streetPause',8);
    await action('stHome','title');
    await sample('return',5);
    if (name==='slow' || touch) {
      await action('goFlight','flight-pick');
      await page.selectOption('#fpStart','changi');
      await sample('load-changi',3);
      await action('goFree','play');
      await sleep(1200);
      for (let i=0;i<4;i++) await sample('changi-'+(i+1),12);
    }
  }
  data.map = await page.evaluate(()=>window.__kopi.island.log);
  await ctx.close();
}
(async()=>{
  if (fs.existsSync(out)) throw Error('Choose a fresh output directory');
  fs.mkdirSync(dest,{recursive:true});
  data.gpuBefore=await background();
  const b=await chromium.launch({channel:'chrome',headless:true});
  try { await run(b); }
  catch(e) { data.errors.push(String(e)); console.error(e); process.exitCode=1; }
  finally {
    await b.close();
    data.gpuAfter=await background();
    data.end=new Date().toISOString();
    fs.writeFileSync(out,JSON.stringify(data)+'\n',{flag:'wx'});
  }
})();
