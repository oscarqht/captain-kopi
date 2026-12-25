// Read only the recorded data. Print one CSV to stdout, so the original stays intact.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [dir, table='comparison'] = process.argv.slice(2);
const sum = xs => xs.reduce((a,b)=>a+b,0);
const mean = xs => xs.length ? sum(xs)/xs.length : '';
const pct = (xs,q) => xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*q)-1];
const size = m => m.slice(0,2).join('×');
const rows = {
  comparison:['样本','窗口','场景','天气','秒','帧间隔数','rAF每秒','3D帧每秒','P50ms','P95ms','P99ms','最长ms','≥33ms数','≥33ms占比%','≥50ms数','长任务数','Chrome CPU%','渲染进程CPU%','GPU进程CPU%','主线程任务占比%','整机GPU均值%','平均绘制调用','平均三角形万','平均render次数','初始主目标','结束主目标','尺寸变化数','末scale','末ratio','MSAA请求','阴影图','反射图','V8已用MiB','后备存储MiB','纹理数','几何体数','程序数','就绪近区','累计地图请求','累计地图字节','地图任务队列峰值'],
  transitions:['样本','序号','交互','从','到','导航后ms','首次rAF回调ms','第二次rAF回调ms'],
  resizes:['样本','窗口','场景','间隔序号','导航后ms','调整前','调整后','本间隔ms','下一间隔ms','附近长任务ms','当帧累计地图请求','当帧剩余地图任务']
};
assert.ok(Object.hasOwn(rows,table));
const emit = (...line) => {
  assert.equal(line.length,rows[table].length);
  console.log(line.map(v=>typeof v==='number'?Math.round(v*100)/100:v).join(','));
};
emit(...rows[table]);
let hash;
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
  hash ??= d.sha256;
  assert.equal(d.sha256,hash);
  assert.deepEqual(d.errors,[]);
  assert.equal(d.map.failed,0);
  assert.equal(d.ready.coarse,d.touch);
  assert.equal(d.ready.dpr,d.dpr);
  assert.equal(d.windows.length,d.name==='soak'?27:d.touch || d.name==='slow'?14:9);
  // A touch HUD keydown can reach this observer after the screen has already switched.
  if (table==='transitions') d.transitions.forEach((e,i)=>{
    if (e.from!==e.to) emit(d.name,i+1,e.id,e.from,e.to,e.t,e.first,e.second);
  });
  d.windows.forEach((w,i)=>{
    const {before:a,after:b,dt,counts,changes}=w, n=dt.length, sec=(w.t1-w.t0)/1000;
    assert.ok(n && counts.length===n && Math.abs(sum(dt)/10-sec*1000)<1);
    assert.ok(changes.every(s=>s[3]===b.screen));
    const frames=counts.filter(c=>c[2]>0).length;
    assert.equal(frames,w.scene==='map'?0:n);
    if (w.scene==='storm') assert.equal(a.level,3);
    if (w.scene==='drive' || w.scene==='walk') assert.equal(w.inCar,w.scene==='drive');
    if (w.scene.startsWith('changi-') || w.scene==='fly-changi') assert.ok(b.pos[0]>10000);
    const slow=dt.filter(x=>x>=330).length;
    const avg=k=>mean(counts.map(c=>c[k]));
    if (table==='comparison') emit(d.name,i+1,w.scene,b.sky,sec,n,n/sec,frames/sec,
      pct(dt,.5)/10,pct(dt,.95)/10,pct(dt,.99)/10,Math.max(...dt)/10,slow,100*slow/n,
      dt.filter(x=>x>=500).length,w.long.length,w.chromePct,w.rendererPct,w.gpuProcessPct,w.mainPct,
      mean(w.gpuPct.filter(v=>v!==null)),avg(0),avg(1)/1e4,avg(2),size(a.main),size(b.main),changes.length-1,
      b.scale,b.ratio,b.main[2],size(b.shadow),size(b.mirror),w.b.heap.usedSize/2**20,w.b.heap.backingStorageSize/2**20,
      b.textures,b.geometries,b.programs,b.sectors,b.requests,b.bytes,Math.max(...counts.map(c=>c[3])));
    if (table==='resizes') changes.slice(1).forEach(([j,x,y],k)=>{
      const t=w.t0+sum(dt.slice(0,j))/10;
      const long=w.long.filter(([s])=>Math.abs(s-t)<=25).map(([,ms])=>ms);
      emit(d.name,i+1,w.scene,j,t,size(changes[k].slice(1)),size([x,y]),dt[j-1]/10,
        j<n?dt[j]/10:'',long.join('|'),counts[j-1][4],counts[j-1][3]);
    });
  });
}
