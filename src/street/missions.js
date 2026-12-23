// The two jobs in Street Play. Only rules live here: no drawing, no controls, so free roam and flight never see them.
/** Three kopi from the Merlion cart. Stand beside the customer, or pull up next to them. */
export const DELIVERY = {
  id: 'delivery', name: 'Kopi Run', brief: 'Three hot kopi, three customers, three minutes.', limit: 180, medals: [[65, 'Gold kopi pot'], [30, 'Silver kopi pot'], [0, 'Bronze kopi pot']],
  stops: [
    { name: 'the kopi cart', x: -466.5, z: -349.4, task: 'Collect three kopi from the cart', done: 'Three kopi, lids on. Go!' },
    { name: 'Clifford Pier', x: -608.9, z: -48, task: 'Deliver to Clifford Pier', done: 'One down. Next: Raffles Place.' },
    { name: 'Raffles Place station', x: -796.4, z: -17, task: 'Deliver to Raffles Place station', done: 'Two down. Last one: the Fullerton.' },
    { name: 'the Fullerton Hotel', x: -549.4, z: -290, task: 'Deliver to the Fullerton Hotel', done: 'Still steaming. That was the last one!' },
  ],
};
/** One lap of the quarter by car. Every checkpoint buys more time. */
export const LAP = {
  id: 'lap', name: 'Bay Lap', brief: 'Fourteen checkpoints, one lap, by car. Each checkpoint adds time.', limit: 32, bonus: 10, medals: [[95, 'Gold wheel'], [125, 'Silver wheel'], [1e9, 'Bronze wheel']],
  gates: [[-541, -228], [-598, -97], [-640, 15], [-702, 90], [-776, 95], [-806, 40], [-858, -28.5], [-904, -92], [-855, -169], [-745, -178], [-640, -202], [-572, -205], [-545, -278], [-519, -292]],
};
export const MISSIONS = { delivery: DELIVERY, lap: LAP };

/** best: remembered results by mission id, saved through store. */
export function createMissions(store) {
  let run = null;
  const best = { delivery: store.get('street.delivery', 0), lap: store.get('street.lap', 0) };
  const finish = () => {
    const d = MISSIONS[run.id], score = run.id === 'lap' ? run.clock : run.left, better = run.id === 'lap' ? !best.lap || score < best.lap : score > best.delivery, had = best[run.id];
    run.state = 'won'; run.medal = d.medals.find(([v]) => (run.id === 'lap' ? score <= v : score >= v))[1]; run.record = better && !!had; if (better) { best[run.id] = score; store.set(`street.${run.id}`, score); } return 'won';
  };
  return {
    best, get run() { return run; }, get active() { return run?.state === 'run'; },
    get total() { return run ? (run.id === 'lap' ? LAP.gates.length : DELIVERY.stops.length) : 0; },
    /** Where to go now, and after that. */
    get target() { if (run?.state !== 'run') return null; const l = run.id === 'lap' ? LAP.gates.map(([x, z]) => ({ x, z })) : DELIVERY.stops; return { now: l[run.step], next: l[run.step + 1] || null }; },
    start(id) { const d = MISSIONS[id]; run = { id, state: 'run', step: 0, left: d.limit, clock: 0, started: false }; return d; },
    stop() { run = null; },
    /** who: { x, z, speed, driving }. Returns null, 'step', 'won' or 'lost'. */
    update(dt, who) {
      if (run?.state !== 'run') return null;
      if (run.id === 'lap' && !run.started) { if (!who.driving || who.speed < 0.8) return null; run.started = true; } // the lap clock waits for you to pull away
      if (run.id === 'delivery' && !run.started && run.step > 0) run.started = true; // and the kopi clock for the cups
      if (run.started) { run.clock += dt; run.left -= dt; }
      const { now } = this.target, d = Math.hypot(now.x - who.x, now.z - who.z);
      const there = run.id === 'lap' ? who.driving && d < (now.r || 8.5) : who.driving ? d < 10 && who.speed < 2.5 && run.step > 0 : d < 3.4;
      if (there) { run.step++; if (run.step >= this.total) return finish(); if (run.id === 'lap') run.left += LAP.bonus; return 'step'; }
      if (run.left <= 0) { run.left = 0; run.state = 'lost'; return 'lost'; } return null;
    },
  };
}
