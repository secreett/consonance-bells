{
'use strict';
const C = window.Core, KEY = 'consonance-save', PREF = 'consonance-prefs';
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
const encode = s => btoa(JSON.stringify(s));
const decode = t => { try { return C.clean(JSON.parse(atob(String(t).trim()))); } catch (e) { return null; } };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const pref = Object.assign({ vol: 0.35, amount: 1, scene: 'night', askMelt: true, sound: 'melody' }, parse(store.get(PREF)) || {});
const T = window.TEXT;
if (!SCENES[pref.scene]) pref.scene = 'night';
if (!T.sounding[pref.sound]) pref.sound = 'melody';
let P = SCENES[pref.scene];
document.documentElement.dataset.scene = pref.scene;
const savePref = () => store.set(PREF, JSON.stringify(pref));

let S = decode(store.get(KEY) || '') || C.fresh();
let list = [], income = 0, tab = 'bells', armed = '', armedTimer = 0, cloudWaiting = null;
let page = 'list', bassPage = 'drop', played = [], quiet = 0; // notes rung by hand, and until when the tower keeps silent for them
const seen = {};

// --- numbers
function fmt(x) {
  if (x < 1000) return x < 100 && x % 1 > 0.05 ? x.toFixed(1) : String(Math.floor(x + 1e-9));
  if (x >= 1e15) return x.toExponential(2).replace('e+', 'e');
  const e = Math.min(4, Math.floor(Math.log10(x) / 3)), v = x / 1000 ** e;
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)) + ['', 'K', 'M', 'B', 'T'][e];
}
function span(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  return h ? `${h} ${T.h} ${m} ${T.m}` : m ? `${m} ${T.m}` : `${Math.floor(sec)} ${T.s}`;
}
function toast(text) {
  const d = document.createElement('div'); d.textContent = text; $('toasts').append(d);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => d.remove(), 5000);
}

// --- sound: rung by hand, beats are pitches too, so the ratios you hang are the intervals you hear
let ac = null, out = null, soft = null, voices = 0;
function wake() {
  if (!ac) try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); out = ac.createGain();
    out.gain.value = pref.vol; out.connect(comp); comp.connect(ac.destination);
    // The belfry's own playing goes through a warm filter and a short echo made of fading noise.
    soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3200; soft.connect(out);
    const n = Math.floor(ac.sampleRate * 2.2), room = ac.createBuffer(2, n, ac.sampleRate), echo = ac.createConvolver(), wet = ac.createGain();
    for (const c of [0, 1]) { const d = room.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    echo.buffer = room; wet.gain.value = 0.3; soft.connect(echo); echo.connect(wet); wet.connect(out);
  } catch (e) { ac = null; }
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}
function chime(k, delay = 0, most = 36) {
  if (!ac || ac.state !== 'running' || !pref.vol || document.hidden || voices > most) return;
  const t = ac.currentTime + delay, f = 98 * k, long = 2.6 / Math.sqrt(k) + 0.25;
  [[1, 0.22], [2.4, 0.07], [0.5, 0.06]].forEach(([r, v], n) => {
    const o = ac.createOscillator(), g = ac.createGain(), len = n === 1 ? long * 0.4 : long;
    o.frequency.value = f * r;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + k * 0.09), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); voices++; o.onended = () => voices--; o.start(t); o.stop(t + len);
  });
}

// --- the belfry as a band. Bells take notes of the current chord, low beats low, and the chord moves on every cycle.
// The cycle is cut into short slots: the fullest strike of a slot carries the tune, the others stay in the background.
const CHORDS = [[0, 2, 4, 7], [9, 0, 4, 7], [5, 7, 9, 0], [7, 9, 11, 2], [0, 2, 4, 7], [4, 7, 11, 2], [5, 7, 9, 0], [7, 9, 11, 2]]; // notes above C, root first
const TURNS = [0, 0, 1, 0, 2, 1, 0, 1]; // with few bells, lone strikes wander over the chord to make a tune
let chordAt = 0, sung = 0, notes = [], tones = [], streak = 0;
function tuneUp() { // a note for every bell, all different, in the order of their beats
  const pcs = CHORDS[chordAt]; tones = [];
  for (let m = 45; m <= 86; m++) if (pcs.includes(m % 12)) tones.push(m);
  const ks = [...new Set(S.bells.map(b => b.k))].sort((a, b) => a - b), at = [];
  ks.forEach((k, i) => {
    const want = 48 + 7 * Math.log2(k); let best = 0;
    tones.forEach((m, j) => { if (Math.abs(m - want) < Math.abs(tones[best] - want)) best = j; });
    at.push(i ? Math.max(best, at[i - 1] + 1) : best);
  });
  const over = Math.max(0, at[at.length - 1] - (tones.length - 3));
  notes = S.bells.map(b => Math.max(0, at[ks.indexOf(b.k)] - over));
}
function arrange() {
  const calmly = pref.sound === 'calm', slots = Math.max(3, Math.round(C.cycle(S) / (calmly ? 0.8 : 0.32))), best = [];
  for (const e of list) { const i = Math.floor(e.at * slots + 1e-6), b = best[i]; e.slot = i; if (!b || e.who.length > b.who.length) best[i] = e; }
  for (const e of list) e.vol = best[e.slot] === e ? (e.who.length > 1 ? 1 : 0.7) : calmly ? 0 : 0.1;
}
function voice(m, vol, delay = 0) {
  if (!ac || ac.state !== 'running' || !pref.vol || document.hidden || vol <= 0 || voices > 80) return;
  const t = ac.currentTime + delay, f = 440 * Math.pow(2, (m - 69) / 12), len = 2.4 * Math.pow(2, (60 - m) / 24);
  [[1, 0.2, 1], [0.5, 0.05, 1], [2, 0.05, 0.6], [3, 0.018, 0.35], [5.4, 0.008, 0.12]].forEach(([r, v, l]) => {
    const o = ac.createOscillator(), a = ac.createGain();
    o.frequency.value = f * r;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * vol, t + 0.01); a.gain.exponentialRampToValueAtTime(0.0001, t + len * l);
    o.connect(a); a.connect(soft); voices++; o.onended = () => voices--; o.start(t); o.stop(t + len * l);
  });
}
function pad(m, vol) { // a slow low note under the whole cycle
  if (!ac || ac.state !== 'running' || !pref.vol || document.hidden) return;
  const t = ac.currentTime, len = Math.min(8, C.cycle(S) * 1.25);
  [[1, 1], [2, 0.35], [3, 0.1]].forEach(([h, v]) => {
    const o = ac.createOscillator(), a = ac.createGain();
    o.frequency.value = 440 * Math.pow(2, (m - 69) / 12) * h;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol * v, t + Math.min(0.5, len * 0.2)); a.gain.linearRampToValueAtTime(0, t + len);
    o.connect(a); a.connect(soft); o.start(t); o.stop(t + len);
  });
}
function sing(e) {
  if (e.at === 0) { // a new cycle: the next chord, two cycles each when they are short
    if (++sung % (C.cycle(S) < 2.4 ? 2 : 1) === 0) { chordAt = (chordAt + 1) % CHORDS.length; tuneUp(); }
    if (performance.now() >= quiet) { const root = CHORDS[chordAt][0], low = root > 7 ? 24 + root : 36 + root; pad(low, 0.09); S.basses.forEach((b, i) => pad(low + [12, 7, 19, 16 - (chordAt % 4 === 1 || chordAt === 5 ? 1 : 0)][i], 0.035)); }
  }
  if (performance.now() < quiet) return;
  const n = e.who.length;
  if (n === 1) {
    const turn = S.bells.length < 4 && e.vol > 0.1 ? TURNS[Math.floor(e.at * 8 + sung * 3) % 8] : 0;
    return voice(tones[Math.min(tones.length - 1, notes[e.who[0]] + turn)], e.vol);
  }
  // chords are strummed from low to high
  [...new Set(e.who.map(i => notes[i]))].sort((a, b) => a - b).forEach((j, i) => voice(tones[j], e.vol * 1.15 / Math.sqrt(n), i * (e.at === 0 ? 0.045 : 0.02)));
}

// Basses hum at the start of every cycle, three octaves below a bell with the same number.
function drone(n, i) {
  if (S.score.on || performance.now() < quiet || !ac || ac.state !== 'running' || !pref.vol || document.hidden) return;
  const t = ac.currentTime, len = Math.min(5, C.cycle(S) * 1.1), f = 98 * n / 8;
  [1, 2, 3, 4, 6].forEach((h, j) => {
    if (f * h < 30) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * h; o.detune.value = (i - 1.5) * 2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 / (j + 1), t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len);
  });
}

// --- time
const rebuild = () => { list = C.events(S); income = C.perCycle(S); arrange(); tuneUp(); };
const fx = { ring: [], text: [], flash: 0, glow: [], miss: 0 };
let hits = new Map(); // chord position -> cycle number already struck by hand
let turn = 0, hitThisTurn = false;

function strike(e) {
  C.earn(S, e.pay * C.swingMult(S));
  if (S.score.on) return; // the bells show and play the player's music, income goes on as usual
  const plain = pref.sound === 'plain', loud = performance.now() >= quiet;
  if (!plain) sing(e);
  for (const i of e.who) { if (plain && loud) chime(S.bells[i].k); fx.glow[i] = 1; }
  fx.ring.push({ who: e.who.slice(), age: 0 });
  if (e.who.length > 1) fx.text.push({ i: e.who[e.who.length - 1], s: '+' + fmt(e.pay * C.swingMult(S)), age: 0 });
  if (e.at === 0 && S.bells.length > 1) fx.flash = 1;
  if (plain && e.at === 0) S.basses.forEach((b, i) => drone(b.n, i));
}
function endTurn() {
  turn++;
  if (!hitThisTurn && S.swing > 0 && !C.boost(S).hold) S.swing = Math.max(0, S.swing - 1);
  hitThisTurn = false;
  const got = C.discover(S);
  if (got.length) { got.forEach(id => toast(T.foundToast(T.intervals[id], T.effects[id]))); rebuild(); paint(); }
}
function step(dt) {
  S.played += dt;
  const len = C.cycle(S);
  if (dt > 1) { // the tab was asleep: pay whole stretches at once
    C.earn(S, income * dt / len);
    const p = S.phase + dt / len;
    if (p >= 1) endTurn();
    S.phase = p % 1;
    return;
  }
  const from = S.phase, to = from + dt / len;
  for (const e of list) if (e.at > from && e.at <= to) strike(e);
  if (to >= 1) {
    endTurn();
    for (const e of list) if (e.at <= to - 1) strike(e);
  }
  S.phase = to % 1;
}

// Press in time: the nearest chord within the window counts, once per cycle.
function press() {
  wake();
  if (S.score.on) { pause(); return tick(); }
  const need = S.bells.length > 1 ? 2 : 1, len = C.cycle(S), win = C.hitWindow(S);
  let best = null, gap = Infinity;
  for (const e of list) if (e.who.length >= need) for (const lap of [-1, 0, 1]) {
    const d = (e.at + lap - S.phase) * len;
    if (Math.abs(d) < Math.abs(gap)) { gap = d; best = { e, lap: turn + lap }; }
  }
  if (!best || Math.abs(gap) > win) { S.swing = Math.floor(S.swing / 2); fx.miss = 1; streak = 0; return tick(); }
  if (hits.get(best.e.at) === best.lap) return;
  hits.set(best.e.at, best.lap); hitThisTurn = true;
  // a run of good hits climbs the chord and starts again
  if (pref.sound !== 'plain') voice(tones[Math.max(0, tones.length - 9) + streak++ % 8], 0.55);
  S.swing = Math.min(C.swingCap(S), S.swing + 1 + C.boost(S).swing);
  const pay = best.e.pay * C.swingMult(S) * C.hitMult(S);
  C.earn(S, pay);
  fx.text.push({ i: best.e.who[0], s: '+' + fmt(pay), age: 0, hot: true });
  for (const i of best.e.who) fx.glow[i] = 1.6;
  tick();
}

// --- melodies: ring one bell by hand, or hear how a melody goes
function ring(i) {
  const b = S.bells[i]; if (!b) return;
  wake(); hush(); quiet = performance.now() + 2500;
  chime(b.k); fx.glow[i] = 1.6; fx.ring.push({ who: [i], age: 0 });
  played = played.concat(b.k).slice(-32);
  const got = C.learnSongs(S, played);
  if (got.length) { got.forEach(id => toast(T.songToast(T.songs[id][0], C.SONG_MULT))); rebuild(); save(); }
}
let playing = '', timers = [];
function hush() { timers.forEach(clearTimeout); timers = []; if (playing) mark(playing, -1); playing = ''; quiet = 0; }
function mark(id, n) { const line = $('line-' + id); if (line) [...line.children].forEach((e, j) => e.classList.toggle('now', j === n)); }
function listen(id) {
  const again = playing === id; hush(); if (again) return;
  const song = C.SONGS.find(x => x.id === id); let at = 250; // a moment for the sound to wake up
  playing = id;
  song.notes.forEach((k, n) => { timers.push(setTimeout(() => { chime(k); mark(id, n); }, at)); at += song.long[n] * 150; });
  timers.push(setTimeout(() => { hush(); tick(); }, at)); quiet = performance.now() + at;
}

// --- music: the grid on the timeline. Time is counted in steps from the start of the loop.
let bar = 0, follow = true, recording = false, clip = null, undo = [], stroke = null;
let held = -1, begun = 0, next = 0, skip = null; // paused at this step (-1: playing), when step 0 was, next step to sound, a note just played by hand
const stepMs = () => 15000 / S.score.bpm;
const spot = () => (held >= 0 ? held : (performance.now() - begun) / stepMs());
const bars = () => S.score.steps.length / C.BAR;
const viewBar = () => (follow && held < 0 ? Math.floor(spot() / C.BAR) % bars() : Math.min(bar, bars() - 1));
function seek(at) { held = held >= 0 ? at : -1; begun = performance.now() - at * stepMs(); next = Math.ceil(at); skip = null; }
function pause() { if (held >= 0) { const at = held; held = -1; seek(at); } else { held = spot() % S.score.steps.length; recording = false; } if (tab === 'intervals' && page === 'music') paint(); }
function light(r) { // show a note on the bell with the same beat, or on the bell in that place
  const same = S.bells.findIndex(b => b.k === S.score.rows[r]), i = same >= 0 ? same : r % S.bells.length;
  fx.glow[i] = 1.4; fx.ring.push({ who: [i], age: 0 });
}
function sound(r, delay) { chime(S.score.rows[r] / S.score.oct, delay, 90); light(r); }
function runMusic() {
  if (!S.score.on || held >= 0) return;
  const now = performance.now(), ms = stepMs(), steps = S.score.steps;
  if ((now - begun) / ms > next + 8) next = Math.ceil((now - begun) / ms); // the tab was asleep
  for (; begun + next * ms < now + 80; next++) {
    if (now < quiet) continue;
    for (let r = 0; r < 8; r++) if (steps[next % steps.length] >> r & 1 && !(skip && skip.at === next && skip.r === r)) sound(r, Math.max(0, (begun + next * ms - now) / 1000));
  }
}
function remember() { const { on, ...x } = S.score; undo.push(JSON.stringify(x)); undo = undo.slice(-30); }
function setScore(x) { remember(); hush(); Object.assign(S.score, x); bar = 0; follow = true; seek(0); save(); }
function tap(r) { // a row played by hand, written down while recording
  wake(); hush(); sound(r, 0);
  if (!recording || held >= 0) return;
  const at = Math.round(spot()), n = at % S.score.steps.length;
  S.score.steps[n] |= 1 << r; if (at >= next) skip = { at, r };
}
const musicKeys = () => S.score.on && tab === 'intervals' && page === 'music';
const chord = (...rows) => rows.reduce((n, r) => n | 1 << r, 0);
function example() { // broken chords in a common progression
  const steps = [];
  for (const [a, b, c] of [[0, 2, 4], [2, 5, 7], [3, 5, 7], [1, 4, 6]]) [chord(a, b, c), 0, chord(b), chord(c), 0, chord(b), chord(a), 0, chord(a, c), 0, chord(b), 0, chord(c), chord(b), chord(a), 0].forEach(n => steps.push(n));
  return { rows: C.ROWS.major.slice(), bpm: 110, oct: 8, steps };
}

// --- panels
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const buyBtn = (act, id) => `<button class="buy" id="${act}-${id}" data-act="${act}" data-id="${id}"></button>`;
const pct = g => { const p = g * 100; return (p > 0 ? '+' : p < 0 ? '−' : '') + (Math.abs(p) >= 1000 ? fmt(Math.abs(p)) : Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0)) + '%'; };

const stepper = (kind, i, value, name, input, less, more) => `<div class="tune" role="group" aria-label="${name}">
      <button data-act="${kind}down" data-id="${i}" id="${kind}down-${i}" aria-label="${less}"></button><input id="${kind}beat-${i}" data-${kind}beat="${i}" data-typed type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="${value}" aria-label="${input}"><button data-act="${kind}up" data-id="${i}" id="${kind}up-${i}" aria-label="${more}"></button></div>`;
const goals = (list, have, name, need) => `<ol>${list.map(m => `<li class="${have >= m.need ? 'got' : ''}"><span>${name[m.id]}</span><b>${need(fmt(m.need), m.need)}</b><i style="width:${Math.min(100, have / m.need * 100)}%"></i></li>`).join('')}</ol>`;
const counters = o => `<dl>${Object.keys(o).map(k => `<div><dt>${o[k]}</dt><dd id="${k}"></dd></div>`).join('')}</dl>`;

function intervalsView() {
  const n = C.foundCount(S);
  return `<p>${T.intervalsTop(n, C.INTERVALS.length, Math.pow(C.INTERVAL_MULT, n).toFixed(2))}</p>${n ? `<p class="sounds">${S.trial === 'silent' ? T.trialSilent : T.slots(S.chosen.length, C.choices(S))}</p>` : ''}` + C.INTERVALS.map(i => {
    const on = S.chosen.includes(i.id), now = C.sounding(S, i) && S.trial !== 'silent';
    return S.found[i.id]
      ? `<div class="row done ${on && now ? 'live' : ''}"><div><h3>${T.intervals[i.id]} <span class="ratio">${i.parts.join(':')}</span></h3><p>${T.effects[i.id]}</p><p class="state">${on ? (now ? T.works : T.waits) : now ? T.idle : T.rests}</p></div><button class="plain" data-act="use" data-id="${i.id}" id="use-${i.id}" aria-label="${T.use}: ${T.intervals[i.id]}" aria-pressed="${on}">${on ? T.inUse : T.use}</button></div>`
      : `<div class="row"><div><h3>${T.unknown}</h3><p>${T.riddles[i.id]}</p>${now ? `<p><b>${T.ringing}</b></p>` : ''}</div><span class="ratio">?</span></div>`;
  }).join('');
}
const barsOf = (x, done) => { const lo = Math.min(...x.notes), hi = Math.max(...x.notes); return x.notes.map((k, j) => `<i class="${j < done ? 'hit' : ''}" style="height:${Math.round(25 + (hi > lo ? 75 * Math.log(k / lo) / Math.log(hi / lo) : 40))}%;flex-grow:${x.long[j]}"></i>`).join(''); };
function musicView() {
  const x = S.score, n = bars(), now = viewBar(), learned = C.SONGS.filter(s => S.songs[s.id]);
  const btn = (act, label, id = '', on = null, off = false) => `<button class="plain" data-act="${act}" data-id="${id}" id="${act}${id === '' ? '' : '-' + id}" ${on === null ? '' : `aria-pressed="${on}"`} ${off ? 'disabled' : ''}>${label}</button>`;
  if (!x.on) return `<p>${T.musicSub}</p><div class="hero"><button class="buy wide" data-act="music" id="musicstart">${T.musicOn}</button></div>`;
  return `<p>${T.musicSub}</p>
    <div class="hero mine"><div class="set">${btn('mplay', held >= 0 ? T.play : T.pause)}${btn('mrec', recording ? T.recordOn : T.record, '', recording)}${btn('mundo', T.undo, '', null, !undo.length)}</div>
      <h3>${T.pads}</h3><div class="keys">${x.rows.map((k, r) => `<button data-act="mtap" data-id="${r}" id="mtap-${r}" aria-label="${T.padLabel(r + 1, k)}"><b>${k}</b><small>${r + 1}</small></button>`).join('')}</div><p>${T.padsSub}</p></div>
    <div class="hero mine"><h3>${T.barsTitle(n)}</h3><div class="barset">${Array.from({ length: n }, (_, i) => btn('mbar', i + 1, i, !follow && i === now)).join('')}</div>
      <div class="set">${btn('mfollow', T.follow, '', follow)}${btn('mbars', T.barAdd, 1, null, n >= C.MAX_BARS)}${btn('mbars', T.barCut, -1, null, n < 2)}</div>
      <div class="set">${btn('mcopy', T.barCopy)}${btn('mpaste', T.barPaste, '', null, !clip)}${btn('mclear', T.barClear)}${btn('mclearall', T.clearAll)}</div></div>
    <div class="hero mine"><h3><label for="bpm" id="bpmnow"></label></h3><input type="range" id="bpm" min="40" max="240" step="1" value="${x.bpm}">
      <h3>${T.pitch}</h3><div class="set">${C.OCTAVES.map((o, i) => btn('moct', T.pitches[i], o, x.oct === o)).join('')}</div>
      <h3>${T.rowsTitle}</h3><p>${T.rowsSub(C.MAX_NOTE)}</p><div class="rows">${x.rows.map((k, r) => `<input data-row="${r}" data-typed id="row-${r}" type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="${k}" aria-label="${T.rowLabel(r + 1)}">`).join('')}</div>
      <div class="set">${btn('mrows', T.rowsMajor, 'major')}${btn('mrows', T.rowsFive, 'five')}${btn('mrows', T.rowsBells, 'bells')}</div></div>
    <div class="hero mine"><h3>${T.ready}</h3><p>${T.readySub}</p><div class="set">${btn('mexample', T.example)}${learned.map(s => btn('msong', T.songs[s.id][0], s.id)).join('')}</div>
      <h3><label for="musiccode">${T.musicCode}</label></h3><input id="musiccode" type="text" maxlength="700" autocomplete="off" spellcheck="false">
      <div class="set">${btn('mcode', T.copy)}${btn('mload', T.loadTune)}</div></div>`;
}
function songsView() {
  const n = C.songCount(S), open = C.SONGS.filter(x => C.songOpen(S, x)), rest = C.SONGS.length - open.length;
  return `<p>${T.songsTop(n, C.SONGS.length, Math.pow(C.SONG_MULT, n).toFixed(2))}</p>
    <div class="hero"><h2>${T.keys}</h2><p>${T.keysSub}</p><div class="keys ${S.bells.length > 8 ? 'nine' : ''}">${S.bells.map((b, i) => `<button data-act="ring" data-id="${i}" id="ring-${i}" aria-label="${T.keyLabel(i + 1, b.k)}"><b>${b.k}</b><small>${i + 1}</small></button>`).join('')}</div></div>` +
    open.map(x => {
      const own = S.songs[x.id], [name, by, clue] = T.songs[x.id], set = [...new Set(x.notes)], lo = Math.min(...set), hi = Math.max(...set), done = C.songProgress(played, x);
      const bars = barsOf(x, done);
      return `<div class="row song ${own ? 'done' : ''}"><div><h3>${own ? name : T.songUnknown}</h3><p>${own ? by : clue}</p><p>${own ? x.notes.join(' ') : T.songNeeds(set.length, lo, hi)}</p></div><button class="plain" data-act="listen" data-id="${x.id}" id="listen-${x.id}"></button><div class="line" id="line-${x.id}" role="img" aria-label="${T.songLine}">${bars}</div></div>`;
    }).join('') + (rest ? `<p>${T.songsLocked(rest)}</p>` : '');
}

const dropView = () => `<div class="hero"><h2>${T.drop}</h2><p>${T.dropSub}</p>${counters({ humNow: T.humNow, humAll: T.humAll, humDrops: T.humDrops, humBonus: T.humBonus })}<button class="buy wide" id="drop" data-act="drop"></button><p id="dropnext"></p></div>
    <h2>${T.basses}</h2><p>${S.drops ? T.bassesSub : T.bassesLocked}</p>` +
    S.basses.map((b, i) => `<div class="row bell">${stepper('b', i, b.n, T.bass(i + 1), T.bassInput(i + 1), T.bassLess, T.bassMore)}<div><h3>${T.bass(i + 1)}</h3><p>${T.level(b.lvl)}</p><p>${T.lifts(fmt(C.bassPower(b)), [...new Set(S.bells.map(x => x.k).filter(k => k % b.n === 0))].sort((x, y) => x - y).join(', '))}</p></div>${buyBtn('blevel', i)}</div>`).join('') +
    (C.canString(S) ? `<div class="row"><div><h3>${T.string}</h3><p>${T.stringSub}</p></div>${buyBtn('string', 0)}</div>` : S.drops ? `<p>${T.bassFull}</p>` : '') +
    `<div class="hero goals"><h2>${T.dropGoals}</h2><p>${T.dropGoalsSub}</p>${goals(C.DROP_GOALS, S.drops, T.deep, (x, n) => T.drops(n))}</div>`;
function trialsView() {
  return `<p>${S.drops ? T.trialsSub : T.trialsLocked}</p>` + C.TRIALS.map(t => {
    const n = C.wins(S, t.id), all = t.goals.length, [name, rule, reward] = T.trials[t.id], goal = C.trialGoal(S, t.id), open = S.drops >= t.open, now = S.trial === t.id;
    return `<div class="row ${n ? 'done' : ''} ${now ? 'live' : ''}"><div><h3>${name}</h3><p>${rule}</p><p>${n ? T.trialHave(reward) : T.trialReward(reward)}</p>${open ? `<p class="state">${T.trialWins(n, all)}${goal ? '. ' + T.trialGoal(fmt(goal)) : ''}</p>` : ''}</div>${
      !open ? `<span>${T.trialOpens(t.open)}</span>` : !goal ? `<span>${T.trialDone}</span>` : now ? '' : `<button class="buy" data-act="trial" data-id="${t.id}" id="trial-${t.id}" ${S.trial ? 'disabled' : ''}></button>`}</div>`;
  }).join('');
}
const trialBar = () => (S.trial ? `<div class="hero trial"><p>${T.trialNow(T.trials[S.trial][0], T.trials[S.trial][1])}</p><div class="bar"><i id="trialbar"></i></div><p id="trialnow"></p><button class="plain" data-act="leave" id="leave"></button></div>` : '');
const presetText = p => p.beats.join(', ') + (p.effects && p.effects.length ? '. ' + p.effects.map(id => T.intervals[id]).join(', ') : '');
const views = {
  bells: () => `<div class="set"><span>${T.amount}</span>${[1, 10, 'max'].map(a => `<button class="plain" data-act="amount" data-id="${a}" aria-pressed="${pref.amount === a}">${a === 'max' ? T.max : '×' + a}</button>`).join('')}<span id="best"></span></div>
    ${C.foundCount(S) ? `<p class="sounds">${(on => on.length ? T.sounds(on.map(i => T.intervals[i.id]).join(', ')) : T.soundsNone)(C.active(S))}</p>` : ''}
    <div class="slots" role="group" aria-label="${T.presets}"><h3>${T.presets}</h3>${S.presets.map((p, n) => `<div><button class="load" data-act="load" data-id="${n}" id="load-${n}" aria-label="${T.presetLoad(n + 1)}${p ? ': ' + presetText(p) : ''}" ${p ? `title="${presetText(p)}"` : 'disabled'}><b>${n + 1}</b><span>${p ? p.beats.join(' ') : T.presetEmpty}</span>${p && p.effects ? `<small>${T.presetEffects(p.effects.length)}</small>` : ''}</button><button class="keep" data-act="keep" data-id="${n}" id="keep-${n}" aria-label="${T.presetStore(n + 1)}"></button></div>`).join('')}</div>` +
    S.bells.map((b, i) => `<div class="row bell">${stepper('', i, b.k, T.beats + ', ' + T.bell(i + 1), T.beatInput(i + 1), T.less, T.more)}
      <div><h3>${T.bell(i + 1)}</h3><p id="lvl-${i}"></p><p id="worth-${i}"></p></div>${buyBtn('level', i)}</div>`).join('') +
    (S.bells.length < C.maxBells(S) ? `<div class="row"><div><h3>${T.hang}</h3><p id="hangsub"></p></div>${buyBtn('hang', 0)}</div>` : `<p>${T.full(C.maxBells(S))}</p>`),
  shop: () => Object.keys(C.SHOP).map(id => `<div class="row"><div><h3>${T.shop[id][0]}</h3><p id="shoptext-${id}"></p></div>${buyBtn('shop', id)}</div>`).join('') +
    `<h2>${T.fittings}</h2><p>${T.fittingsSub}</p>` + C.FITTINGS.map(f => `<div class="pair" role="group" aria-label="${T.pairs[f.id]}">${Object.keys(f.options).map(o => `<button class="${S.fit[f.id] === o ? 'fitted' : ''}" data-act="fit" data-id="${f.id}:${o}" id="fit-${o}" aria-pressed="${S.fit[f.id] === o}"><b>${T.fits[o][0]}</b><span>${T.fits[o][1]}</span><small id="fitcost-${o}"></small></button>`).join('')}</div>`).join(''),
  intervals: () => `<div class="set">${['list', 'songs', 'music'].map(p => `<button class="plain" data-act="page" data-id="${p}" id="page-${p}" aria-pressed="${page === p}">${T.pages[p]}</button>`).join('')}</div>` + (page === 'songs' ? songsView() : page === 'music' ? musicView() : intervalsView()),
  foundry: () => `<div class="hero"><h2>${T.foundry}</h2><p>${T.foundrySub}</p>${counters({ bronzeNow: T.bronzeNow, bronzeAll: T.bronzeAll, bronzeBest: T.bronzeBest, bronzeBonus: T.bronzeBonus })}<button class="buy wide" id="melt" data-act="melt"></button><p id="next"></p></div>
    <div class="hero goals"><h2>${T.milestones}</h2><p>${T.milestonesSub}</p>${goals(C.MILESTONES, S.bestMelt, T.goals, T.need)}</div>` +
    Object.keys(C.PERKS).map(id => { const own = S.perks[id]; return `<div class="row ${own ? 'done' : ''}"><div><h3>${T.perks[id][0]}</h3><p>${T.perks[id][1]}</p></div>${own ? (id in S.auto ? `<button class="plain" data-act="auto" data-id="${id}" aria-pressed="${S.auto[id]}">${S.auto[id] ? T.on : T.off}</button>` : `<span>${T.bought}</span>`) : buyBtn('perk', id)}</div>`; }).join('') +
    `<div class="row"><div><h3>${T.alloy(S.alloy + 1)}</h3><p>${T.alloySub}</p></div>${buyBtn('alloy', 0)}</div>` +
    (C.dropped(S, 'smelter') ? `<div class="row done"><div><h3>${T.smelter}</h3><p>${T.smelterSub}</p></div><button class="plain" data-act="auto" data-id="smelter" id="auto-smelter" aria-pressed="${S.auto.smelter}">${S.auto.smelter ? T.on : T.off}</button></div>` : '') +
    `<div class="hero"><h2>${T.great}</h2>${S.won ? `<p>${T.wonAt(span(S.wonAt))}</p>` : `<p>${T.greatSub}</p><button class="buy wide" id="great-0" data-act="great"></button>`}</div>`,
  bass: () => `<div class="set">${['drop', 'trials'].map(p => `<button class="plain" data-act="basspage" data-id="${p}" id="basspage-${p}" aria-pressed="${bassPage === p}">${T.bassPages[p]}</button>`).join('')}</div>` + (bassPage === 'trials' ? trialsView() : dropView()),
  settings: () => `<h2>${T.background}</h2><div class="scenes">${Object.keys(SCENES).map(n => `<button data-act="scene" data-id="${n}" id="scene-${n}" aria-pressed="${pref.scene === n}"><canvas data-thumb="${n}"></canvas>${T.scenes[n]}</button>`).join('')}</div>
    <h2>${T.asking}</h2><div class="row"><h3>${T.askMelt}</h3><button class="plain" data-act="askmelt" id="askmelt" aria-label="${T.askMelt}" aria-pressed="${pref.askMelt}">${pref.askMelt ? T.on : T.off}</button></div>
    <h2><label for="vol">${T.volume}</label></h2><input type="range" id="vol" min="0" max="1" step="0.01" value="${pref.vol}">
    <h2>${T.soundTitle}</h2><div class="set">${Object.keys(T.sounding).map(s => `<button class="plain" data-act="sound" data-id="${s}" id="sound-${s}" aria-pressed="${pref.sound === s}">${T.sounding[s][0]}</button>`).join('')}</div><p>${T.sounding[pref.sound][1]}</p>
    <h2>${T.saves}</h2><p>${T.saveSub}</p><p id="cloud"></p><div class="set"><button class="plain" data-act="file" id="file">${T.file}</button><button class="plain" data-act="open" id="open">${T.open}</button><input type="file" id="pick" accept=".txt,text/plain" hidden></div><textarea id="code" aria-label="${T.codeLabel}" spellcheck="false"></textarea>
    <div class="set"><button class="plain" data-act="export">${T.exp}</button><button class="plain" data-act="import">${T.imp}</button><button class="plain" data-act="wipe" id="wipe">${T.wipe}</button></div>
    <h2>${T.stats}</h2><p id="stats"></p>`,
};
function paint() {
  const focus = document.activeElement, id = focus && focus.id, kept = ['code', 'musiccode'].map(x => [x, $(x) && $(x).value]);
  const draft = focus && focus.dataset.typed !== undefined ? focus.value : null;
  const caret = draft !== null ? [focus.selectionStart, focus.selectionEnd] : null;
  const at = $('panel').scrollTop, page = scrollY;
  if (tab === 'bass' && !S.won) tab = 'bells';
  $('tabs').innerHTML = Object.keys(views).filter(v => v !== 'bass' || S.won).map(v => `<button role="tab" id="tab-${v}" data-act="tab" data-id="${v}" aria-selected="${v === tab}">${T.tabs[v]}</button>`).join('');
  $('panel').innerHTML = trialBar() + views[tab]();
  $('panel').setAttribute('aria-labelledby', 'tab-' + tab);
  $('tower').classList.toggle('music', S.score.on);
  $('music').textContent = S.score.on ? T.musicOff : T.musicOn; $('music').setAttribute('aria-pressed', S.score.on);
  kept.forEach(([x, v]) => { if (v && $(x)) $(x).value = v; });
  $('scene').setAttribute('aria-label', T.sceneLabel); $('roll').setAttribute('aria-label', S.score.on ? T.gridLabel : T.rollLabel);
  const effect = (id, sign, g) => {
    const el = $(id), flat = Math.abs(g) < 0.0005;
    el.innerHTML = `<i>${sign}</i>` + (g === null ? '' : `<span class="${flat ? '' : g > 0 ? 'up' : 'down'}">${pct(flat ? 0 : g)}</span>`);
    el.disabled = g === null;
  };
  if (tab === 'bells') S.bells.forEach((b, i) => { effect('down-' + i, '−', C.tunePreview(S, i, C.nextBeat(S, b.k, -1))); effect('up-' + i, '+', C.tunePreview(S, i, C.nextBeat(S, b.k, 1))); });
  if (tab === 'bass' && bassPage === 'drop') S.basses.forEach((b, i) => { effect('bdown-' + i, '−', C.bassPreview(S, i, b.n - 1)); effect('bup-' + i, '+', C.bassPreview(S, i, b.n + 1)); });
  document.querySelectorAll('[data-thumb]').forEach(c => { const x = c.getContext('2d'), [w, h] = fit(c, x); if (w) SCENES[c.dataset.thumb].draw(x, w, h, 0); });
  tick();
  // Restore focus and scroll only once every label is filled in: a half-empty list is shorter and would jump.
  if (id && $(id) && document.activeElement !== $(id)) { $(id).focus({ preventScroll: true }); if (draft !== null) { $(id).value = draft; $(id).setSelectionRange(...caret); } }
  $('panel').scrollTop = at;
  if (scrollY !== page) scrollTo(0, page);
}
const put = (id, html) => { const e = $(id); if (e && e._h !== html) e.innerHTML = e._h = html; };
const buy = (id, label, cost, ok) => { const e = $(id); if (!e) return; put(id, `${label}${cost ? `<small>${cost}</small>` : ''}`); if (e.disabled === ok) e.disabled = !ok; };

function tick() { // cheap text refresh, about 8 times a second
  put('tone', fmt(S.tone)); put('rate', T.perSec(fmt(C.swingMult(S) * income / C.cycle(S))));
  put('swing', T.swing(Math.floor(S.swing), C.swingCap(S), Math.round((C.swingMult(S) - 1) * 100)));
  put('hint', S.score.on ? T.musicHint : T.hints[S.bells.length < 2 ? 0 : S.bells.length < 3 ? (S.shop.reach ? 2 : 1) : C.foundCount(S) < 4 ? 3 : Math.floor(S.played / 30) % (S.basses.length ? 6 : 5)]);
  if (S.trial) {
    const goal = C.trialGoal(S, S.trial), part = Math.log10(1 + S.lap) / Math.log10(1 + goal);
    put('trialnow', T.trialProgress(fmt(S.lap), fmt(goal))); put('leave', armed === 'leave' ? T.trialLeaveSure : T.trialLeave);
    if ($('trialbar')) $('trialbar').style.width = Math.min(100, part * 100) + '%';
  }
  if (tab === 'bells') {
    put('best', T.best(C.reach(S)));
    const m = C.globalMult(S);
    S.bells.forEach((b, i) => {
      const q = C.levelQuote(S, i, pref.amount);
      put('lvl-' + i, T.level(b.lvl)); put('worth-' + i, T.worth(fmt(C.bellValue(i, b.lvl) * m * C.bassMult(S, b.k) * (i === S.bells.length - 1 ? C.boost(S).heavy : 1))) + (C.bassMult(S, b.k) > 1 ? '<br>' + T.lifted(fmt(C.bassMult(S, b.k))) : ''));
      buy('level-' + i, T.up(q.n), fmt(q.cost), q.ok);
    });
    S.presets.forEach((p, n) => put('keep-' + n, armed === 'keep' + n ? T.presetOver : T.presetSave));
    put('hangsub', C.canHang(S) ? T.hangSub : T.noBeat);
    buy('hang-0', T.bell(S.bells.length + 1), fmt(C.bellCost(S)), C.canHang(S) && S.tone >= C.bellCost(S));
  } else if (tab === 'shop') {
    const now = { reach: C.reach(S), harmony: C.harmony(S).toFixed(2), tempo: C.cycle(S).toFixed(2) };
    for (const id in C.SHOP) {
      put('shoptext-' + id, T.shop[id][1]({ now: now[id] }));
      if (C.shopMaxed(S, id)) buy('shop-' + id, S.shop[id] < C.SHOP[id].max ? T.closed : T.maxed, '', false);
      else buy('shop-' + id, fmt(C.shopCost(S, id)), '', S.tone >= C.shopCost(S, id));
    }
    for (const f of C.FITTINGS) for (const o in f.options) {
      const e = $('fit-' + o), taken = S.fit[f.id], ok = !taken && S.tone >= C.fitCost(S, f.id);
      put('fitcost-' + o, taken === o ? T.fitted : fmt(C.fitCost(S, f.id))); if (e.disabled === ok) e.disabled = !ok;
    }
  } else if (tab === 'intervals') {
    put('bpmnow', T.tempo(S.score.bpm));
    C.SONGS.forEach(x => put('listen-' + x.id, playing === x.id ? T.stop : T.listen));
  } else if (tab === 'foundry') {
    const g = C.meltGain(S);
    put('bronzeNow', fmt(S.bronze)); put('bronzeAll', fmt(S.bronzeEver)); put('bronzeBest', fmt(S.bestMelt)); put('bronzeBonus', `×${fmt(1 + S.bronzeEver * 0.05)}`);
    buy('melt', armed === 'melt' ? T.sure : g ? T.meltFor(fmt(g)) : S.trial === 'cold' ? T.trialCold : T.meltNo(fmt(C.nextBronzeAt(S))), '', g > 0);
    put('next', g ? T.nextAt(fmt(C.nextBronzeAt(S))) : '');
    for (const id in C.PERKS) buy('perk-' + id, fmt(C.PERKS[id].cost), T.bronzeUnit, S.bronze >= C.PERKS[id].cost);
    buy('alloy-0', fmt(C.alloyCost(S)), T.bronzeUnit, S.bronze >= C.alloyCost(S));
    buy('great-0', T.cast, fmt(C.GREAT_BELL_COST), S.tone >= C.GREAT_BELL_COST);
  } else if (tab === 'bass' && bassPage === 'trials') {
    C.TRIALS.forEach(t => buy('trial-' + t.id, armed === 'trial' + t.id ? T.trialSure : T.trialStart, '', !S.trial));
  } else if (tab === 'bass') {
    const g = C.dropGain(S);
    put('humNow', fmt(S.hum)); put('humAll', fmt(S.humEver)); put('humDrops', fmt(S.drops)); put('humBonus', `×${fmt(1 + S.humEver * 0.25)}`);
    buy('drop', armed === 'drop' ? T.dropSure : g ? T.dropFor(fmt(g)) : T.dropNo(fmt(C.DROP_FROM)), '', g > 0);
    put('dropnext', T.dropAt(fmt(C.nextHumAt(S)), fmt(S.lap)));
    S.basses.forEach((b, i) => buy('blevel-' + i, T.up(1), `${fmt(C.bassLevelCost(S, i))} ${T.humUnit}`, S.hum >= C.bassLevelCost(S, i)));
    if (C.canString(S)) buy('string-0', fmt(C.bassCost(S)), T.humUnit, S.hum >= C.bassCost(S));
  } else if (tab === 'settings') {
    put('cloud', { ok: T.cloudOk, off: T.cloudOff, bad: T.cloudBad, none: '' }[Galaxy.state]);
    put('wipe', armed === 'wipe' ? T.wipeSure : T.wipe);
    put('stats', `${T.played}: ${span(S.played)}<br>${T.ever}: ${fmt(S.ever)}<br>${T.melts}: ${S.melts}`);
  }
  const news = tab !== 'foundry' && !seen.foundry && C.meltGain(S) > 0;
  $('tab-foundry').classList.toggle('new', news);
  if ($('tab-bass')) $('tab-bass').classList.toggle('new', tab !== 'bass' && !seen.bass && C.dropGain(S) > 0);
}
const arm = id => { if (armed === id) { armed = ''; return true; } armed = id; clearTimeout(armedTimer); armedTimer = setTimeout(() => { armed = ''; tick(); }, 4000); tick(); return false; };

function fillBar(from) { const b = viewBar(); remember(); from.forEach((n, i) => { S.score.steps[b * C.BAR + i] = n; }); bar = b; follow = false; save(); }
function begin() { hits.clear(); swingNow.length = 0; seen.bass = seen.foundry = 0; fx.flash = 3; }
function dropToasts(g) { toast(T.dropped(fmt(g))); C.DROP_GOALS.filter(m => m.need === S.drops).forEach(m => toast(T.newGoal(T.deep[m.id]))); }
function adopt(s) { S = s; hush(); recording = false; undo = []; held = -1; seek(0); hits.clear(); swingNow.length = 0; rebuild(); paint(); save(); }
const acts = {
  use(id) { if (!C.choose(S, id)) toast(T.slotsFull(C.choices(S))); },
  fit(id) { const [pair, option] = id.split(':'); C.buyFit(S, pair, option); },
  basspage(id) { bassPage = id; $('panel').scrollTop = 0; },
  trial(id) {
    if (!arm('trial' + id)) return;
    const g = C.startTrial(S, id); if (g < 0) return;
    begin(); $('panel').scrollTop = 0; if (g) dropToasts(g); toast(T.trialBegun(T.trials[id][0])); save();
  },
  leave() { if (!arm('leave')) return; C.leaveTrial(S); toast(T.trialLeft); save(); },
  music() {
    S.score.on = !S.score.on; hush(); recording = false; held = -1; seek(0); swingNow.length = 0;
    if (S.score.on) { tab = 'intervals'; page = 'music'; $('panel').scrollTop = 0; } save();
  },
  mplay() { pause(); },
  mrec() { recording = !recording; if (recording) { remember(); follow = true; if (held >= 0) pause(); } else save(); },
  mtap(id) { tap(+id); },
  mundo() { const x = parse(undo.pop()); if (x) { const at = spot() % x.steps.length; Object.assign(S.score, x); seek(at); save(); } },
  mbar(id) { bar = +id; follow = false; }, mfollow() { bar = viewBar(); follow = !follow; },
  mbars(id) {
    const at = spot() % S.score.steps.length; remember();
    S.score.steps = +id > 0 ? S.score.steps.concat(Array(C.BAR).fill(0)).slice(0, C.BAR * C.MAX_BARS) : S.score.steps.slice(0, Math.max(C.BAR, S.score.steps.length - C.BAR));
    if (+id > 0) { bar = bars() - 1; follow = false; } seek(at % S.score.steps.length); save();
  },
  mcopy() { const b = viewBar(); clip = S.score.steps.slice(b * C.BAR, (b + 1) * C.BAR); bar = b; follow = false; toast(T.barCopied(b + 1)); },
  mpaste() { if (clip) fillBar(clip); }, mclear() { fillBar(Array(C.BAR).fill(0)); },
  mclearall() { remember(); S.score.steps.fill(0); save(); },
  moct(id) { remember(); S.score.oct = +id; save(); },
  mrows(id) { remember(); S.score.rows = id === 'bells' ? C.rowsFrom(S.bells.map(b => b.k)) : C.ROWS[id].slice(); save(); },
  mexample() { setScore(example()); }, msong(id) { setScore(C.songToScore(C.SONGS.find(x => x.id === id))); },
  mcode() {
    const e = $('musiccode'); e.value = C.scoreCode(S.score); e.select();
    const failed = () => toast(T.copyHand); // some sites do not let a game in a frame use the clipboard
    try { navigator.clipboard.writeText(e.value).then(() => toast(T.copied), failed); } catch (x) { failed(); }
  },
  mload() { const x = C.readScore($('musiccode').value); if (!x) return toast(T.badTune); $('musiccode').value = ''; setScore(x); toast(T.tuneLoaded); },
  page(id) { page = id; $('panel').scrollTop = 0; }, ring(id) { ring(+id); }, listen,
  tab(id) { tab = id; seen[id] = 1; $('panel').scrollTop = 0; },
  amount(id) { pref.amount = id === 'max' ? 'max' : +id; savePref(); },
  down(id) { C.tune(S, +id, C.nextBeat(S, S.bells[id].k, -1)); }, up(id) { C.tune(S, +id, C.nextBeat(S, S.bells[id].k, 1)); },
  bdown(id) { C.tuneBass(S, +id, S.basses[id].n - 1); }, bup(id) { C.tuneBass(S, +id, S.basses[id].n + 1); },
  blevel(id) { C.buyBassLevel(S, +id); }, string() { C.buyBass(S); },
  drop() { if (!C.dropGain(S) || !arm('drop')) return; const g = C.drop(S); begin(); dropToasts(g); save(); },
  level(id) { C.buyLevel(S, +id, pref.amount); }, hang() { C.buyBell(S); }, shop(id) { C.buyShop(S, id); },
  perk(id) { C.buyPerk(S, id); }, alloy() { C.buyAlloy(S); },
  auto(id) { S.auto[id] = !S.auto[id]; },
  great() { if (C.buyGreatBell(S)) { fx.flash = 3; [1, 2, 3, 4, 5, 6].forEach(chime); [2, 4].forEach(drone); toast(T.bassOpen); save(); } },
  melt() { if (!C.meltGain(S) || (pref.askMelt && !arm('melt'))) return; const old = S.bestMelt, g = C.melt(S); hits.clear(); swingNow.length = 0; seen.foundry = 0; toast(T.melted(fmt(g))); C.MILESTONES.filter(m => m.need > old && m.need <= S.bestMelt).forEach(m => toast(T.newGoal(T.goals[m.id]))); save(); },
  load(id) { if (!C.loadPreset(S, +id)) toast(T.presetPart); },
  keep(id) { const p = S.presets[id]; if (p && !C.matchesPreset(S, p) && !arm('keep' + id)) return; C.storePreset(S, +id); save(); },
  scene(id) { pref.scene = id; P = SCENES[id]; document.documentElement.dataset.scene = id; savePref(); },
  sound(id) { pref.sound = id; savePref(); },
  askmelt() { pref.askMelt = !pref.askMelt; savePref(); },
  file() {
    const d = new Date(), two = n => String(n).padStart(2, '0'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([encode(S)], { type: 'text/plain' }));
    a.download = `consonance-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast(T.fileSent);
  },
  open() { $('pick').click(); },
  export() { $('code').value = encode(S); $('code').select(); },
  import() { const s = decode($('code').value); if (!s) return toast(T.badCode); $('code').value = ''; adopt(s); toast(T.loaded); },
  wipe() { if (arm('wipe')) adopt(C.fresh()); },
  cloud() { const s = cloudWaiting; closeCloud(); if (s) { adopt(s); toast(T.loaded); } }, local() { closeCloud(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  wake(); acts[b.dataset.act](b.dataset.id); rebuild(); paint();
});
document.addEventListener('input', e => {
  if (e.target.id === 'bpm') { const at = spot(); S.score.bpm = +e.target.value; seek(at); put('bpmnow', T.tempo(S.score.bpm)); }
  if (e.target.id === 'vol') { pref.vol = +e.target.value; if (out) out.gain.value = pref.vol; savePref(); } });
// Beats can be typed: Enter or leaving the field applies, Escape cancels.
document.addEventListener('focusin', e => { if (e.target.dataset.typed !== undefined) e.target.select(); });
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'bpm') save();
  if (el.dataset.row !== undefined) {
    const k = parseInt(el.value, 10); if (k > 0) { remember(); S.score.rows[+el.dataset.row] = Math.min(k, C.MAX_NOTE); save(); }
    el.value = S.score.rows[+el.dataset.row]; setTimeout(paint);
  } else if (el.dataset.typed !== undefined) {
    const k = parseInt(el.value, 10), bass = el.dataset.bbeat, i = +(bass || el.dataset.beat);
    if (k > 0) { if (bass) C.tuneBass(S, i, Math.min(k, C.bassReach(S))); else C.tune(S, i, Math.min(k, C.reach(S))); }
    el.value = bass ? S.basses[i].n : S.bells[i].k; rebuild();
    setTimeout(paint); // let a click that caused the change land first
  }
  if (el.id === 'pick' && el.files[0]) {
    const s = el.files[0].size < 1e6 ? decode(await el.files[0].text()) : null;
    if (s) { adopt(s); toast(T.loaded); } else { el.value = ''; toast(T.badCode); }
  }
});
document.addEventListener('keydown', e => {
  if (e.target.dataset.typed === undefined) return;
  if (e.key === 'Escape') e.target.value = e.target.defaultValue;
  if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
});
$('scene').addEventListener('pointerdown', e => { if (e.button === 0) press(); });
// A clicked button keeps focus, so Space must still ring the bells instead of buying again.
// Space activates a button only for players who move between buttons with Tab.
let byTab = false, rang = false;
document.addEventListener('pointerdown', () => { byTab = false; }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') byTab = true;
  if (e.code !== 'Space' && !(e.key === 'Enter' && e.target === $('scene'))) return;
  if (e.target.closest('textarea,input:not([type=range])') || (byTab && e.target.closest('button'))) { rang = false; return; }
  e.preventDefault(); rang = e.code === 'Space'; if (!e.repeat) press();
});
// Number keys ring single bells.
document.addEventListener('keydown', e => {
  const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (!n || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest('textarea,input:not([type=range])')) return;
  if (musicKeys()) { if (n[1] < 9) tap(n[1] - 1); return; }
  if (!S.bells[n[1] - 1]) return;
  ring(n[1] - 1); paint();
});
// Firefox clicks a focused button when Space is released, so that is cancelled too.
document.addEventListener('keyup', e => { if (e.code === 'Space' && rang) { rang = false; e.preventDefault(); } });

// --- saving
function save() {
  S.time = Date.now(); store.set(KEY, encode(S));
}
const cloudSave = () => Galaxy.save(encode(S), `${fmt(S.ever)} tone, ${S.melts} melts`);
function closeCloud() { cloudWaiting = null; Galaxy.ready = true; $('notice').hidden = true; cloudSave(); }
Galaxy.onChange = () => tick();
Galaxy.onCloud = text => {
  const s = decode(text);
  if (!s || s.played <= S.played + 30) { Galaxy.ready = true; return; }
  cloudWaiting = s;
  $('notice').innerHTML = `${T.cloudAsk(span(s.played), span(S.played))}<br><button class="plain" data-act="cloud">${T.useCloud}</button><button class="plain" data-act="local">${T.keepLocal}</button>`;
  $('notice').hidden = false;
};

// --- drawing
const scene = $('scene'), roll = $('roll'), g = scene.getContext('2d'), r = roll.getContext('2d');
const swingNow = [];
const fit = (c, x) => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0); return [w, h]; };
function bellShape(R) {
  g.beginPath(); g.moveTo(-R * 0.28, 0);
  g.bezierCurveTo(-R * 0.75, R * 0.1, -R * 0.55, R * 1.05, -R, R * 1.5);
  g.quadraticCurveTo(0, R * 1.72, R, R * 1.5);
  g.bezierCurveTo(R * 0.55, R * 1.05, R * 0.75, R * 0.1, R * 0.28, 0); g.closePath();
}
function drawScene(dt) {
  const [w, h] = fit(scene, g), n = S.bells.length;
  if (!w || !h) return;
  P.draw(g, w, h, calm.matches ? 0 : performance.now() / 1000);
  if (fx.flash > 0 && !calm.matches) { g.fillStyle = `rgba(${P.lit},${Math.min(0.1, fx.flash * 0.08)})`; g.beginPath(); g.arc(w / 2, h * 0.66, Math.min(w, h) * 0.24 * (1.25 + (1 - Math.min(1, fx.flash)) * 0.9), 0, 7); g.fill(); }
  // the tower opening
  const pw = Math.max(12, w * 0.035), top = document.querySelector('header').offsetHeight + 16;
  g.fillStyle = P.frame[0]; g.fillRect(0, top - 16, w, 16);
  g.fillStyle = P.frame[1]; g.fillRect(0, top - 5, w, 5); g.fillRect(0, top, pw, h); g.fillRect(w - pw, top, pw, h);
  g.fillStyle = P.frame[2]; g.fillRect(0, top - 16, w, 3); g.fillRect(pw - 3, top, 3, h);
  g.fillStyle = P.frame[1]; g.fillRect(0, h - 12, w, 12);

  S.basses.forEach((b, i) => {
    const y = h - 26 - i * Math.min(15, h * 0.045), W = w - pw * 2, ring = Math.exp(-S.phase * C.cycle(S) * 0.7);
    const a = calm.matches ? 2 : (1 + 6 * ring) * Math.cos(performance.now() / 1000 * (16 + i * 3));
    g.strokeStyle = P.link; g.globalAlpha = 0.4 + 0.6 * ring; g.lineWidth = 3 - i * 0.4; g.beginPath();
    for (let x = 0; x <= W; x += 5) g.lineTo(pw + x, y + Math.sin(x / W * Math.PI * b.n) * a);
    g.stroke(); g.globalAlpha = 1;
  });

  const inner = w - pw * 2, slot = inner / n, K = Math.max(4, C.reach(S)), pos = [];
  S.bells.forEach((b, i) => {
    const q = Math.log(b.k) / Math.log(K), R = Math.max(9, Math.min(slot * 0.3, h * 0.15, 62) * (1 - 0.45 * q));
    const rope = (h - top - 26 - R * 1.9) * (0.88 - 0.66 * q), x = pw + slot * (i + 0.5), glow = fx.glow[i] || 0;
    const amp = Math.min(calm.matches ? 0.12 : 0.34, (slot * 0.5 - R * 0.9) / (rope + R * 1.5)); // stay clear of the neighbours
    const want = Math.sin(Math.PI * b.k * (S.phase + turn % 2)) * amp;
    swingNow[i] = swingNow[i] === undefined ? want : swingNow[i] + (want - swingNow[i]) * Math.min(1, dt * 40);
    fx.glow[i] = Math.max(0, glow - dt * 3);
    g.save(); g.translate(x, top); g.rotate(swingNow[i]);
    g.strokeStyle = P.rope; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, rope); g.stroke();
    g.translate(0, rope);
    g.fillStyle = P.rope; g.beginPath(); g.arc(0, R * 1.62, R * 0.2, 0, 7); g.fill();
    bellShape(R); g.fillStyle = P.bell[0]; g.fill(); g.save(); g.clip();
    g.fillStyle = P.bell[1]; g.beginPath(); g.ellipse(R * 0.75, R * 0.8, R * 0.62, R * 1.6, 0.1, 0, 7); g.fill();
    g.fillStyle = P.bell[2]; g.beginPath(); g.ellipse(-R * 0.42, R * 0.7, R * 0.09, R * 0.6, 0.12, 0, 7); g.fill();
    g.fillStyle = P.bell[3]; g.fillRect(-R, R * 1.18, R * 2, R * 0.09);
    if (glow > 0) { g.fillStyle = `rgba(${P.lit},${Math.min(0.6, glow * 0.45)})`; g.fillRect(-R, 0, R * 2, R * 2); }
    g.restore();
    g.fillStyle = glow > 0.6 ? P.numLit : P.num; g.font = `700 ${Math.max(13, R * 0.62)}px Alegreya, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.k, 0, R * 0.78);
    g.restore();
    pos[i] = [x - Math.sin(swingNow[i]) * (rope + R), top + Math.cos(swingNow[i]) * (rope + R), R];
  });
  for (const e of fx.ring) {
    e.age += dt * 1.6; const live = e.who.filter(i => pos[i]);
    g.globalAlpha = Math.max(0, 1 - e.age);
    if (live.length > 1) { g.strokeStyle = P.link; g.lineWidth = 3; g.beginPath(); live.forEach((i, n) => n ? g.lineTo(pos[i][0], pos[i][1]) : g.moveTo(pos[i][0], pos[i][1])); g.stroke(); }
    g.strokeStyle = P.ring; g.lineWidth = 2;
    if (!calm.matches) for (const i of live) { g.beginPath(); g.arc(pos[i][0], pos[i][1], pos[i][2] * (1.2 + e.age * 1.4), 0, 7); g.stroke(); }
    g.globalAlpha = 1;
  }
  g.textAlign = 'center';
  for (const e of fx.text) {
    e.age += dt; if (!pos[e.i]) continue;
    g.globalAlpha = Math.max(0, 1 - e.age / 1.1); g.fillStyle = e.hot ? P.hot : P.gain; g.font = `700 ${e.hot ? 24 : 18}px "Alegreya Sans", sans-serif`;
    g.fillText(e.s, Math.min(w - 40, Math.max(40, pos[e.i][0])), pos[e.i][1] + (e.hot ? 34 : -34) - e.age * 26); g.globalAlpha = 1;
  }
  if (fx.miss > 0) { g.strokeStyle = `rgba(${P.miss},${fx.miss * 0.5})`; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); fx.miss = Math.max(0, fx.miss - dt * 4); }
  fx.flash = Math.max(0, fx.flash - dt * 1.4);
  fx.ring = fx.ring.filter(e => e.age < 1).slice(-40); fx.text = fx.text.filter(e => e.age < 1.1).slice(-10);
}
function drawRoll() {
  const [w, h] = fit(roll, r), n = S.bells.length, left = 30, right = 10, W = w - left - right, need = n > 1 ? 2 : 1;
  if (W < 10) return;
  r.clearRect(0, 0, w, h);
  // the timing band: a press counts while a chord is inside it
  const half = C.hitWindow(S) / C.cycle(S), ready = list.some(e => e.who.length >= need && [-1, 0, 1].some(l => Math.abs(e.at + l - S.phase) <= half));
  r.save(); r.beginPath(); r.rect(left, 0, W, h); r.clip();
  for (const l of [-1, 0, 1]) {
    const x = left + (S.phase + l - half) * W;
    r.fillStyle = `rgba(${P.band},${ready ? 0.3 : 0.13})`; r.fillRect(x, 0, half * 2 * W, h);
    r.fillStyle = `rgba(${P.band},.6)`; r.fillRect(x, 0, 1.5, h); r.fillRect(x + half * 2 * W - 1.5, 0, 1.5, h);
  }
  r.restore();
  const rowH = h / n, y = i => rowH * (i + 0.5), X = f => left + f * W;
  r.font = '700 14px "Alegreya Sans", sans-serif'; r.textBaseline = 'middle'; r.textAlign = 'right';
  S.bells.forEach((b, i) => { r.fillStyle = C.bassMult(S, b.k) > 1 ? P.head : P.label; r.fillText(b.k, left - 12, y(i)); r.fillStyle = P.line; r.fillRect(left, y(i) - 0.5, W, 1); });
  const draw = (e, at) => {
    const chord = e.who.length >= need, near = at <= S.phase && S.phase - at < 0.035;
    if (chord && n > 1) { r.fillStyle = P.chord; r.globalAlpha = near ? 1 : Math.min(0.9, 0.25 + 0.65 * (e.who.length / n)); r.fillRect(X(at) - 1.5, y(e.who[0]), 3, y(e.who[e.who.length - 1]) - y(e.who[0])); r.globalAlpha = 1; }
    for (const i of e.who) { r.fillStyle = near ? P.now : chord ? P.dot : P.solo; r.beginPath(); r.arc(X(at), y(i), Math.min(chord ? 5.5 : 4, rowH * 0.42) + (near ? 2 : 0), 0, 7); r.fill(); }
  };
  for (const e of list) { draw(e, e.at); if (e.at === 0) draw(e, 1); }
  r.fillStyle = P.head; r.fillRect(X(S.phase) - 1, 0, 2, h);
}

// The music grid: a strip with every bar on top, and the notes of one bar below, high rows first.
const STRIP = 18, EDGE = [30, 10];
function drawMusic() {
  const [w, h] = fit(roll, r), W = w - EDGE[0] - EDGE[1], steps = S.score.steps, at = spot() % steps.length, b = viewBar();
  if (W < 10) return;
  r.clearRect(0, 0, w, h);
  steps.forEach((n, i) => { if (n) { r.fillStyle = P.solo; const c = [0, 1, 2, 3, 4, 5, 6, 7].filter(q => n >> q & 1); for (const q of c) r.fillRect(EDGE[0] + i / steps.length * W, 11 - q * 1.4, Math.max(1.5, W / steps.length - 0.5), 1.4); } });
  for (let i = 0; i < bars(); i++) { r.fillStyle = i === b ? `rgba(${P.band},.28)` : P.line; r.fillRect(EDGE[0] + i / bars() * W + 1, i === b ? 0 : 12, W / bars() - 2, i === b ? 14 : 2); }
  r.fillStyle = P.head; r.fillRect(EDGE[0] + at / steps.length * W - 1, 0, 2, 14);
  const cw = W / C.BAR, ch = (h - STRIP) / 8, here = Math.floor(at / C.BAR) === b ? Math.floor(at % C.BAR) : -1;
  r.font = '700 13px "Alegreya Sans", sans-serif'; r.textBaseline = 'middle'; r.textAlign = 'right';
  for (let q = 0; q < 8; q++) {
    const y = STRIP + (7 - q) * ch;
    r.globalAlpha = 1; r.fillStyle = P.label; r.fillText(S.score.rows[q],EDGE[0] - 8, y + ch / 2);
    for (let i = 0; i < C.BAR; i++) {
      const on = steps[b * C.BAR + i] >> q & 1;
      r.fillStyle = on ? (i === here ? P.now : P.dot) : i === here ? `rgba(${P.band},.3)` : P.line;
      r.globalAlpha = on || i === here ? 1 : i % 8 < 4 ? 0.95 : 0.5;
      r.fillRect(EDGE[0] + i * cw + 1, y + 1, cw - 2, ch - 2);
    }
  }
  r.globalAlpha = 1;
}
function cellAt(e) {
  const box = roll.getBoundingClientRect(), x = (e.clientX - box.left - EDGE[0]) / (box.width - EDGE[0] - EDGE[1]), y = e.clientY - box.top;
  if (x < 0 || x >= 1) return null;
  if (y < STRIP) return { bar: Math.floor(x * bars()) };
  const q = 7 - Math.floor((y - STRIP) / (box.height - STRIP) * 8);
  return q < 0 || q > 7 ? null : { n: bar * C.BAR + Math.floor(x * C.BAR), r: q };
}
function pen(c) {
  stroke.last = c;
  const had = S.score.steps[c.n] >> c.r & 1; if (had === stroke.on) return;
  if (stroke.on) { S.score.steps[c.n] |= 1 << c.r; sound(c.r, 0); } else S.score.steps[c.n] &= ~(1 << c.r);
}
roll.addEventListener('pointerdown', e => {
  if (!S.score.on || e.button !== 0) return;
  bar = viewBar(); const c = cellAt(e); if (!c) return;
  wake(); follow = false;
  if (c.bar !== undefined) { bar = c.bar; return paint(); }
  remember(); stroke = { on: S.score.steps[c.n] >> c.r & 1 ? 0 : 1 }; pen(c);
  try { roll.setPointerCapture(e.pointerId); } catch (x) { /* the pointer is already gone */ }
});
roll.addEventListener('pointermove', e => {
  const c = stroke && cellAt(e); if (!c || c.r === undefined) return;
  // a quick hand jumps over cells: fill in the ones between
  const from = stroke.last, far = Math.max(1, Math.abs(c.n - from.n), Math.abs(c.r - from.r));
  for (let i = 1; i <= far; i++) pen({ n: Math.round(from.n + (c.n - from.n) * i / far), r: Math.round(from.r + (c.r - from.r) * i / far) });
});
for (const end of ['pointerup', 'pointercancel']) roll.addEventListener(end, () => { if (stroke) { stroke = null; save(); paint(); } });

// --- main loop
let last = performance.now(), slow = 0, autoT = 0;
function advance() {
  const now = performance.now(), dt = Math.max(0, (now - last) / 1000); last = now;
  // a computer that slept for a while is treated like being away
  if (dt > 60) { C.earn(S, C.offline({ ...S }, dt).gain); S.swing = 0; } else step(dt);
  autoT += dt; slow += dt;
  if (autoT > 0.5) { autoT = 0; const m = S.melts; if (C.automate(S)) rebuild(); if (S.melts !== m) { hits.clear(); swingNow.length = 0; paint(); } }
  const won = C.finishTrial(S);
  if (won) { fx.flash = 3; toast(T.trialWon(T.trials[won][0], C.wins(S, won) === 1 ? T.trials[won][2] : '')); rebuild(); paint(); save(); }
  if (slow > 0.12) { slow = 0; tick(); }
  return Math.min(dt, 0.1);
}
function frame() { const dt = advance(); runMusic(); drawScene(dt); if (S.score.on) drawMusic(); else drawRoll(); requestAnimationFrame(frame); }

rebuild(); seek(0);
if (S.time) {
  const gone = (Date.now() - S.time) / 1000;
  if (gone > 60) { S.swing = 0; rebuild(); const o = C.offline(S, gone); toast(T.away(span(gone), fmt(o.gain))); }
}
paint(); requestAnimationFrame(frame);
setInterval(() => { if (document.hidden) advance(); }, 1000);
setInterval(save, 10000); setInterval(cloudSave, 60000);
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); cloudSave(); } });
Galaxy.start();
}
