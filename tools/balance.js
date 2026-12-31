// Plays the game with a simple buyer and prints the pace. Run: node tools/balance.js [swing 0..1] [drops to play, default 0] [trials: play every trial that opens]
const C = require('../core.js');
const skill = +(process.argv[2] ?? 0.5);
const drops = +(process.argv[3] ?? 0);
const trials = !!process.argv[4];
const s = C.fresh();
const log = m => console.log(`${(s.played / 60).toFixed(1).padStart(7)} min  ${m}`);
function pick() { // put the most useful effects in use, bronze counted a little
  s.chosen = [];
  while (s.chosen.length < C.choices(s)) {
    let best = '', top = 0;
    for (const i of C.INTERVALS) if (s.found[i.id] && !s.chosen.includes(i.id) && C.sounding(s, i)) { const old = s.chosen; s.chosen = old.concat(i.id); const x = income(); if (x > top) { top = x; best = i.id; } s.chosen = old; }
    if (!best) break; s.chosen = s.chosen.concat(best);
  }
}
const income = () => C.perCycle(s) / C.cycle(s) * C.boost(s).run ** 0.3;
function settle() { pick(); climb(); pick(); climb(); }
function fit() { // of each pair, take the better one for income and bronze
  for (const f of C.FITTINGS) if (!s.fit[f.id] && C.fitCost(s, f.id) <= s.tone * 0.5) {
    let best = '', top = 0;
    for (const o in f.options) { const old = s.fit; s.fit = { ...old, [f.id]: o }; const x = income(); if (x > top) { top = x; best = o; } s.fit = old; }
    C.buyFit(s, f.id, best);
  }
}
let seeded = -999;
function retune() {
  settle();
  if (s.played - seeded < 600) return; // now and then, try building the belfry around each big chord
  seeded = s.played;
  let top = income(), best = [s.bells.map(b => b.k), s.chosen];
  for (const it of C.INTERVALS) {
    if (!s.found[it.id] || it.bass || it.parts.length < 3 || it.parts.length > s.bells.length || it.parts.at(-1) > C.reach(s)) continue;
    it.parts.forEach((k, i) => C.tune(s, i, k)); settle();
    if (income() > top) { top = income(); best = [s.bells.map(b => b.k), s.chosen]; }
  }
  s.bells.forEach((b, i) => { b.k = best[0][i]; }); s.chosen = best[1];
}
function climb() {
  let better = true;
  while (better) {
    better = false; let bi, bk, bg = 1e-9;
    s.bells.forEach((b, i) => { for (let k = 1; k <= C.reach(s); k++) { const g = C.tunePreview(s, i, k); if (g > bg) { bg = g; bi = i; bk = k; better = true; } } });
    if (better) C.tune(s, bi, bk);
  }
  s.basses.forEach((b, i) => { let g = 1e-9, n = 0; for (let k = 1; k <= C.bassReach(s); k++) { const x = C.bassPreview(s, i, k); if (x > g) { g = x; n = k; } } if (n) C.tuneBass(s, i, n); });
}
function hunt() { // hang a missing interval if the bells and reach allow it
  if (s.trial) return false;
  for (const it of C.INTERVALS) {
    if (s.found[it.id] || it.bass || it.parts.length > s.bells.length || it.parts.at(-1) > C.reach(s)) continue;
    it.parts.forEach((k, i) => C.tune(s, i, k)); 
    C.discover(s); return true;
  }
}
const strings = () => { while (C.buyBass(s)); s.basses.forEach((b, i) => { while (C.buyBassLevel(s, i)); }); };
const tried = {};
let lastMelt = 0, t = 0;
let lapStart = 0, lapMelts = 0;
while ((!s.won || s.drops < drops) && s.played < 40 * 3600) {
  const dt = s.played < 600 ? 1 : 3;
  s.swing = skill * C.swingCap(s);
  C.earn(s, C.perSecond(s) * dt); s.played += dt; t += dt;
  if (t % 30 < dt) { if (!hunt()) retune(); }
  // a patient player learns one open melody every five minutes
  if (t % 300 < dt) { const x = C.SONGS.find(x => !s.songs[x.id] && C.songOpen(s, x) && new Set(x.notes).size <= s.bells.length); if (x) s.songs[x.id] = 1; }
  C.automate(s); fit();
  for (let n = 0; n < 30; n++) {
    const base = C.perSecond(s); let best = null, score = 0;
    const tryIt = (name, cost, fn) => { if (cost > s.tone * 1) return; const c = structuredClone(s); fn(c); const r = (C.perSecond(c) / base - 1) / cost; if (r > score) { score = r; best = [name, fn]; } };
    s.bells.forEach((b, i) => tryIt('lvl', C.levelQuote(s, i, 1).cost, x => C.buyLevel(x, i, 1)));
    for (const id of ['harmony', 'tempo']) if (!C.shopMaxed(s, id)) tryIt(id, C.shopCost(s, id), x => C.buyShop(x, id));
    if (C.canHang(s) && C.bellCost(s) <= s.tone) { C.buyBell(s); if (s.melts < 1 && !s.drops) log(`bell ${s.bells.length}`); retune(); continue; }
    if (!C.shopMaxed(s, 'reach') && C.shopCost(s, 'reach') <= s.tone * .5) { C.buyShop(s, 'reach'); retune(); continue; }
    if (!best) break; best[1](s);
  }
  if (C.buyGreatBell(s)) { log('GREAT BELL'); if (!drops) break; }
  if (s.trial) {
    const id = s.trial, goal = C.trialGoal(s, id), min = (s.played - lapStart) / 60;
    if (C.finishTrial(s)) { log(`TRIAL ${id} won, ${goal.toExponential(0)} in ${min.toFixed(0)} min at ${s.drops} drops`); seeded = -999; retune(); }
    else if (min > 90) { log(`TRIAL ${id} given up at ${s.lap.toExponential(1)} of ${goal.toExponential(0)}, ${s.drops} drops`); C.leaveTrial(s); tried[id] = s.drops; }
  }
  const next = trials && !s.trial && C.dropGain(s) && C.TRIALS.find(x => C.trialOpen(s, x.id) && !(tried[x.id] > s.drops - 4) && (C.wins(s, x.id) === 0 || s.drops >= x.open + 6 * C.wins(s, x.id)));
  const hum = s.trial ? 0 : C.dropGain(s);
  if (next && hum >= Math.max(1, s.humEver * 0.2)) {
    C.startTrial(s, next.id); strings();
    log(`trial ${next.id} started, +${hum} hum, drop ${s.drops}`);
    lapStart = lastMelt = s.played; lapMelts = s.melts; seeded = -999; continue;
  }
  if (hum && (hum >= Math.max(1, s.humEver * 0.4) || s.played - lapStart > 5400)) {
    C.drop(s);
    strings();
    log(`DROP ${s.drops} +${hum} hum after ${((s.played - lapStart) / 60).toFixed(0)} min, ${s.melts - lapMelts} melts, basses ${s.basses.map(b => b.n + '/' + b.lvl)}`);
    lapStart = lastMelt = s.played; lapMelts = s.melts; continue;
  }
  const g = C.meltGain(s), since = s.played - lastMelt;
  if (g >= Math.max(3, s.bronzeEver * 0.6) && since > 240 || (since > 2400 && g > s.bronzeEver * .25)) {
    if (!s.drops) log(`melt #${s.melts + 1} +${g} bronze, run ${s.run.toExponential(1)}, ${(since / 60).toFixed(0)} min, bells ${s.bells.map(b => b.k)}, found ${C.foundCount(s)}`);
    C.melt(s); lastMelt = s.played;
    for (const id in C.PERKS) C.buyPerk(s, id); while (C.buyAlloy(s));
  }
}
log(`end: tone ${s.tone.toExponential(1)} run ${s.run.toExponential(1)} bronze ${s.bronzeEver} alloy ${s.alloy} found ${C.foundCount(s)} songs ${C.songCount(s)} sounding ${C.active(s).map(i => i.id)} ps ${C.perSecond(s).toExponential(1)} shop ${JSON.stringify(s.shop)} bells ${s.bells.map(b=>b.k+'/'+b.lvl)}`);
