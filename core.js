// Game rules only: no DOM, no timers. Used by game.js and by tools/balance.js.
(function (root) {
  'use strict';

  const BASE_CYCLE = 6;          // seconds for one full turn at tempo 0
  const GREAT_BELL_COST = 1e25;
  const BRONZE_FROM = 1e7;       // tone rung in one run before the first melt pays

  // parts: beats that must hang together (times any whole number). fx: what a found interval does while it sounds.
  // With bass, a bass must be strung on the same whole number.
  const INTERVALS = [
    { id: 'octave', parts: [1, 2], fx: { grand: 1.3 } },
    { id: 'twelfth', parts: [1, 3], fx: { solo: 2 } },
    { id: 'fifth', parts: [2, 3], fx: { cycle: 0.93 } },
    { id: 'fourth', parts: [3, 4], fx: { window: 1.3 } },
    { id: 'sixth', parts: [3, 5], fx: { heavy: 1.3 } },
    { id: 'third', parts: [4, 5], fx: { run: 1.5 } },
    { id: 'minorThird', parts: [5, 6], fx: { grow3: 1 } },
    { id: 'seventh', parts: [4, 7], fx: { hit: 1.5 } },
    { id: 'tone', parts: [8, 9], fx: { swing: 1 } },
    { id: 'semitone', parts: [15, 16], fx: { grow2: 1 } },
    { id: 'major', parts: [4, 5, 6], fx: { harmony: 0.1 } },
    { id: 'sus', parts: [6, 8, 9], fx: { hold: 1 } },
    { id: 'minor', parts: [10, 12, 15], fx: { run: 2.5 } },
    { id: 'dom7', parts: [4, 5, 6, 7], fx: { cycle: 0.85 } },
    { id: 'maj7', parts: [8, 10, 12, 15], fx: { all: 2 } },
    { id: 'series', parts: [1, 2, 3, 4, 5, 6], fx: { grand: 2.5 } },
    { id: 'ninth', parts: [4, 5, 6, 7, 9], fx: { hit: 2.5 } },
    { id: 'primes', parts: [2, 3, 5, 7, 11, 13], fx: { grow1: 4 } },
    { id: 'scale', parts: [8, 9, 10, 11, 12, 13, 14], fx: { harmony: 0.5 } },
    { id: 'ground', parts: [2, 3], bass: true, fx: { all: 2.5 } },
  ];
  const INTERVAL_MULT = 1.05;
  // grow1, grow2, grow3: a strike of one, two or three bells counts as a chord with that many more.
  const NO_BOOST = { grand: 1, solo: 1, heavy: 1, all: 1, cycle: 1, window: 1, hit: 1, run: 1, harmony: 0, swing: 0, hold: 0, grow1: 0, grow2: 0, grow3: 0 };
  const ADDED = { harmony: 1, swing: 1, hold: 1, grow1: 1, grow2: 1, grow3: 1 };   // these add up, the rest multiply

  // Old melodies in the public domain. notes: beats (times any whole number), long: length of each note.
  const SONGS = [
    { id: 'fate', notes: [6, 6, 6, 5], long: [1, 1, 1, 4] },
    { id: 'star', notes: [6, 6, 9, 9, 10, 10, 9], long: [2, 2, 2, 2, 2, 2, 4] },
    { id: 'moon', notes: [8, 8, 8, 9, 10, 9, 8, 10, 9, 9, 8], long: [2, 2, 2, 2, 4, 4, 2, 2, 2, 2, 6] },
    { id: 'clock', notes: [8, 10, 9, 6, 8, 9, 10, 8], long: [3, 3, 3, 6, 3, 3, 3, 6] },
    { id: 'sleigh', notes: [10, 10, 10, 10, 10, 10, 10, 12, 8, 9, 10], long: [2, 2, 4, 2, 2, 4, 2, 2, 3, 1, 6] },
    { id: 'joy', notes: [20, 20, 21, 24, 24, 21, 20, 18, 16, 16, 18, 20, 20, 18, 18], long: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 1, 4] },
    { id: 'monk', notes: [16, 18, 20, 16, 16, 18, 20, 16, 20, 21, 24, 20, 21, 24, 16, 12, 16, 16, 12, 16], long: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 2, 2, 4, 2, 2, 4, 2, 2, 4] },
    { id: 'wrath', notes: [32, 30, 32, 27, 30, 24, 27, 27], long: [3, 3, 3, 3, 3, 3, 3, 6] },
  ];
  const SONG_MULT = 1.05;

  const SHOP = {
    reach: { base: 40, grow: 3.1, max: 21 },     // highest beat: 3 + level
    harmony: { base: 150, grow: 5.5, max: 30 },  // chord multiplier
    tempo: { base: 400, grow: 7, max: 15 },      // shorter cycle
  };

  // Workshop fittings: one of each pair, chosen again after every melt.
  const FITTINGS = [
    { id: 'clapper', cost: 500, options: { hard: { solo: 2.5 }, soft: { grand: 1.3 } } },
    { id: 'rope', cost: 5e4, options: { short: { cycle: 0.9 }, long: { hit: 2 } } },
    { id: 'metal', cost: 1e7, options: { tin: { all: 1.3 }, copper: { run: 2 } } },
    { id: 'yoke', cost: 1e11, options: { firm: { harmony: 0.1 }, wide: { swing: 1, window: 1.4 } } },
  ];

  // Trials: a fresh start in the bass with one rule changed, until the lap reaches the goal.
  // The first win gives a lasting reward of its own, and every win doubles all income.
  const TRIALS = [
    { id: 'odd', open: 1, goals: [1e26, 1e37, 1e48] },
    { id: 'few', open: 2, goals: [1e18, 1e30, 1e43] },
    { id: 'rims', open: 3, goals: [1e22, 1e34, 1e44] },
    { id: 'slow', open: 4, goals: [1e30, 1e43, 1e55] },
    { id: 'silent', open: 6, goals: [1e35, 1e48, 1e60] },
    { id: 'cold', open: 8, goals: [1e33, 1e40, 3e41] },
  ];

  const PERKS = {
    apprentice: { cost: 1 },
    night: { cost: 2 },
    start: { cost: 3 },
    solo: { cost: 5 },
    steady: { cost: 6 },
    grand: { cost: 10 },
    foreman: { cost: 15 },
    upper: { cost: 40 },
    unison: { cost: 80 },
  };

  // Rewards for the most bronze cast in a single melt.
  const MILESTONES = [
    { id: 'purse', need: 3 }, { id: 'income', need: 10 }, { id: 'shop', need: 25 }, { id: 'hits', need: 60 },
    { id: 'harmony', need: 150 }, { id: 'bells', need: 400 }, { id: 'double', need: 1000 }, { id: 'share', need: 2500 },
  ];
  const PRESETS = 5;

  // The bass layer opens with the Great Bell. A drop resets everything below it and pays hum.
  const DROP_FROM = 1e25;        // tone rung since the last drop
  const BASS_COSTS = [1, 4, 15, 60];
  const DROP_GOALS = [
    { id: 'tenfold', need: 1 }, { id: 'memory', need: 2 }, { id: 'tools', need: 3 }, { id: 'bronze', need: 5 },
    { id: 'smelter', need: 7 }, { id: 'range', need: 10 }, { id: 'hum', need: 15 },
  ];

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  function fresh() {
    return {
      v: 1, tone: 0, run: 0, ever: 0, bells: [{ k: 3, lvl: 1 }],
      shop: { reach: 0, harmony: 0, tempo: 0 },
      swing: 0, phase: 0, bronze: 0, bronzeEver: 0, alloy: 0, melts: 0,
      perks: {}, found: {}, chosen: [], songs: {}, fit: {}, lastFit: {}, trial: '', trials: {}, score: newScore(), won: false, wonAt: 0, bestMelt: 0, presets: Array(PRESETS).fill(null),
      lap: 0, hum: 0, humEver: 0, drops: 0, basses: [], played: 0, time: 0,
      auto: { apprentice: true, foreman: true, smelter: false },
    };
  }

  const reach = s => 3 + s.shop.reach + (s.perks.upper ? 8 : 0);
  const wins = (s, id) => s.trials[id] || 0;
  const allWins = s => TRIALS.reduce((n, t) => n + wins(s, t.id), 0);
  const maxBells = s => (s.trial === 'few' ? 4 : wins(s, 'few') ? 9 : 8);
  const choices = s => (wins(s, 'odd') ? 6 : 5);   // how many found intervals can be in use at once
  const cycle = s => BASE_CYCLE * Math.pow(0.93, s.shop.tempo) * boost(s).cycle * (wins(s, 'slow') ? 0.8 : 1) * (s.trial === 'slow' ? 4 : 1);
  const reached = (s, id) => s.bestMelt >= MILESTONES.find(m => m.id === id).need;
  const dropped = (s, id) => s.drops >= DROP_GOALS.find(m => m.id === id).need;
  const harmony = s => (s.trial === 'rims' ? 1.5
    : 1.5 + 0.12 * s.shop.harmony + (reached(s, 'harmony') ? 0.25 : 0) + (wins(s, 'rims') ? 0.5 : 0) + boost(s).harmony);
  const hitWindow = s => (s.perks.steady ? 0.17 : 0.12) * boost(s).window;   // seconds either side of a chord
  const hitMult = s => (reached(s, 'hits') ? 2 : 1) * boost(s).hit;
  const swingCap = s => (s.perks.steady ? 40 : 20);
  const swingMult = s => 1 + 0.05 * s.swing;
  const foundCount = s => INTERVALS.reduce((n, i) => n + (s.found[i.id] ? 1 : 0), 0);
  const songCount = s => SONGS.reduce((n, x) => n + (s.songs[x.id] ? 1 : 0), 0);
  const globalMult = s =>
    Math.pow(INTERVAL_MULT, foundCount(s)) * Math.pow(SONG_MULT, songCount(s)) * boost(s).all * (1 + 0.05 * s.bronzeEver) * Math.pow(2, s.alloy) *
    (reached(s, 'income') ? 1.5 : 1) * (reached(s, 'double') ? 2 : 1) *
    (dropped(s, 'tenfold') ? 10 : 1) * (1 + 0.25 * s.humEver) * Math.pow(2, allWins(s));
  const bellValue = (i, lvl) => Math.pow(4, i) * lvl * Math.pow(2, Math.floor(lvl / 25));

  // A bass on number n lifts every bell whose beats divide by n: those bells are its overtones.
  const bassPower = b => 1 + 0.25 * b.n * b.lvl;
  const bassMult = (s, k) => s.basses.reduce((m, b) => (k % b.n ? m : m * bassPower(b)), 1);

  // --- intervals
  function sounding(s, it) {
    const has = k => s.bells.some(b => b.k === k);
    for (let g = 1; g * it.parts[it.parts.length - 1] <= 40; g++)
      if (it.parts.every(p => has(p * g)) && (!it.bass || s.basses.some(b => b.n === g))) return true;
    return false;
  }
  // An interval works when it is found, picked by the player and sounding.
  const active = s => (s.trial === 'silent' ? [] : INTERVALS).filter(i => s.found[i.id] && s.chosen.includes(i.id) && sounding(s, i));
  function choose(s, id) {
    if (s.chosen.includes(id)) s.chosen = s.chosen.filter(x => x !== id);
    else if (s.found[id] && s.chosen.length < choices(s)) s.chosen = s.chosen.concat(id);
    else return false;
    return true;
  }
  // Everything the working intervals and the fittings do, in one object. Asked for many times a frame, so the last answer is kept.
  let boostKey = '', boostNow = NO_BOOST;
  function boost(s) {
    const key = s.bells.map(b => b.k).join() + '|' + s.basses.map(b => b.n).join() + '|' + s.chosen.join() + '|' + Object.keys(s.found).join() + '|' + s.trial + '|' + FITTINGS.map(f => s.fit[f.id]).join();
    if (key === boostKey) return boostNow;
    const all = { ...NO_BOOST };
    const add = fx => { for (const f in fx) all[f] = ADDED[f] ? all[f] + fx[f] : all[f] * fx[f]; };
    for (const i of active(s)) add(i.fx);
    for (const f of FITTINGS) add(f.options[s.fit[f.id]]);
    boostKey = key;
    return (boostNow = all);
  }
  function discover(s) {
    const got = INTERVALS.filter(i => !s.found[i.id] && sounding(s, i));
    got.forEach(i => { s.found[i.id] = 1; if (s.chosen.length < choices(s)) choose(s, i.id); });
    return got.map(i => i.id);
  }

  // --- melodies: the player rings single bells by hand
  // How many notes of a melody the last notes played already match, at any whole multiple.
  function songProgress(played, song) {
    for (let n = Math.min(played.length, song.notes.length); n > 0; n--) {
      const tail = played.slice(-n), g = tail[0] / song.notes[0];
      if (Number.isInteger(g) && tail.every((k, i) => k === song.notes[i] * g)) return n;
    }
    return 0;
  }
  function learnSongs(s, played) {
    const got = SONGS.filter(x => !s.songs[x.id] && songProgress(played, x) === x.notes.length);
    got.forEach(x => { s.songs[x.id] = 1; });
    return got.map(x => x.id);
  }
  // --- music: a looping grid the player writes. Each step is a sixteenth note, bit r of a step means row r sounds.
  // Rows are beats like those of the bells, played divided by oct. Music never changes income.
  const BAR = 16, MAX_BARS = 16, OCTAVES = [8, 4, 2, 1], MAX_NOTE = 64;
  const ROWS = { major: [24, 27, 30, 32, 36, 40, 45, 48], five: [24, 27, 30, 36, 40, 48, 54, 60] };
  function newScore() { return { on: false, rows: ROWS.major.slice(), bpm: 110, oct: 4, steps: Array(BAR * 4).fill(0) }; }
  const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  function goodScore(x) {
    return !!x && Array.isArray(x.rows) && x.rows.length === 8 && x.rows.every(k => isInt(k, 1, MAX_NOTE)) && isInt(x.bpm, 40, 240) && OCTAVES.includes(x.oct) &&
      Array.isArray(x.steps) && x.steps.length > 0 && x.steps.length % BAR === 0 && x.steps.length <= BAR * MAX_BARS && x.steps.every(n => isInt(n, 0, 255));
  }
  // Eight rows out of any list of beats: low to high, topped up from the major scale.
  function rowsFrom(list) {
    const set = [...new Set(list)].slice(0, 8);
    for (const m of [2, 3, 4]) for (const k of set.slice()) if (set.length < 8 && !set.includes(k * m) && k * m <= MAX_NOTE) set.push(k * m);
    for (let k = 1; set.length < 8; k++) if (!set.includes(k)) set.push(k);
    return set.sort((a, b) => a - b);
  }
  // A melody (notes and their lengths) laid out on the grid.
  function songToScore(song) {
    const rows = rowsFrom(song.notes), total = song.long.reduce((a, b) => a + b, 0), top = Math.max(...song.notes);
    const steps = Array(BAR * Math.min(MAX_BARS, Math.ceil(total / BAR))).fill(0);
    let at = 0;
    song.notes.forEach((k, i) => { const r = rows.indexOf(k); if (r >= 0 && at < steps.length) steps[at] |= 1 << r; at += song.long[i]; });
    return { rows, bpm: 100, oct: top > 32 ? 4 : top > 16 ? 2 : 1, steps };
  }
  // Shared as text: rows / tempo / octave / steps, where a dot is an empty step and two hex digits are the rows that sound.
  const scoreCode = x => [x.rows.join('.'), x.bpm, x.oct, x.steps.map(n => (n ? n.toString(16).padStart(2, '0') : '.')).join('')].join('/');
  function readScore(text) {
    text = String(text).trim();
    const m = /^([\d.]{15,24})\/(\d{2,3})\/([1248])\/((?:\.|[0-9a-f]{2})+)$/.exec(text);
    if (m) {
      const x = { rows: m[1].split('.').map(Number), bpm: +m[2], oct: +m[3], steps: m[4].match(/\.|[0-9a-f]{2}/g).map(t => (t === '.' ? 0 : parseInt(t, 16))) };
      return goodScore(x) ? x : null;
    }
    // Short melody codes such as "8.2 10.2 6.4": beat and length.
    const parts = text.split(/\s+/);
    if (parts.length > 64 || !parts.every(p => /^\d{1,2}(\.\d{1,2})?$/.test(p))) return null;
    const notes = parts.map(p => +p.split('.')[0]), long = parts.map(p => +(p.split('.')[1] || 2));
    return notes.every(k => isInt(k, 1, 40)) && long.every(n => isInt(n, 1, 16)) ? songToScore({ notes, long }) : null;
  }
  const songOpen = (s, song) => !!s.songs[song.id] || Math.max(...song.notes) <= reach(s);

  // Every moment in the cycle when something rings. at: 0..1, who: bell indexes.
  function events(s) {
    const map = new Map();
    s.bells.forEach((b, i) => {
      for (let j = 0; j < b.k; j++) {
        const g = gcd(j, b.k) || b.k;
        const key = (j / g) * 1000 + b.k / g;
        let e = map.get(key);
        if (!e) map.set(key, (e = { at: j / b.k, who: [] }));
        e.who.push(i);
      }
    });
    const h = harmony(s), m = globalMult(s), B = boost(s), last = s.bells.length - 1;
    const worth = s.bells.map((b, i) => bellValue(i, b.lvl) * bassMult(s, b.k) * (i === last ? B.heavy : 1));
    const list = [...map.values()].sort((a, b) => a.at - b.at);
    for (const e of list) {
      let sum = 0;
      for (const i of e.who) sum += worth[i];
      const n = e.who.length;
      e.pay = sum * Math.pow(h, n - 1 + (n < 4 ? B['grow' + n] : 0)) * m;
      if (n === 1) e.pay *= (s.perks.solo ? 5 : 1) * B.solo;
      if (e.at === 0) e.pay *= (s.perks.grand ? 4 : 1) * B.grand;
    }
    return list;
  }

  const perCycle = s => events(s).reduce((a, e) => a + e.pay, 0);
  const steady = s => perCycle(s) / cycle(s);   // income without swing, used to compare beats
  const perSecond = s => (perCycle(s) * swingMult(s)) / cycle(s);

  function earn(s, x) { s.tone += x; s.run += x * boost(s).run; s.ever += x; s.lap += x; }

  // --- buying
  const levelBase = i => 6 * Math.pow(9, i);
  const levelCost = (i, lvl) => levelBase(i) * Math.pow(1.14, lvl);
  function levelQuote(s, i, want) {
    let lvl = s.bells[i].lvl, cost = 0, n = 0;
    const cap = want === 'max' ? 1000 : want;
    while (n < cap) {
      const c = levelCost(i, lvl + n);
      if (want === 'max' && n > 0 && cost + c > s.tone) break;
      cost += c; n++;
      if (want === 'max' && cost > s.tone) break;
    }
    return { n, cost, ok: cost <= s.tone };
  }
  function buyLevel(s, i, want) {
    const q = levelQuote(s, i, want);
    if (!q.ok) return false;
    s.tone -= q.cost; s.bells[i].lvl += q.n;
    return true;
  }

  const bellCost = s => 15 * Math.pow(14, s.bells.length - 1) * Math.pow(1.35, Math.pow(s.bells.length - 1, 2)) / (reached(s, 'bells') ? 10 : 1);
  const used = (s, k) => s.bells.filter(b => b.k === k).length;
  const room = s => (s.perks.unison ? 2 : 1);
  const allowed = (s, k) => k >= 1 && k <= reach(s) && (s.trial !== 'odd' || k % 2 === 1);
  // The next beat a bell may have, up or down. 0 if there is none.
  function nextBeat(s, k, way) {
    for (k += way; k >= 1 && k <= reach(s); k += way) if (allowed(s, k)) return k;
    return 0;
  }
  function freeBeat(s) {
    for (let k = 1; k <= reach(s); k++) if (allowed(s, k) && used(s, k) < room(s)) return k;
    return 0;
  }
  function canHang(s) { return s.bells.length < maxBells(s) && freeBeat(s) > 0; }
  function buyBell(s) {
    if (!canHang(s) || s.tone < bellCost(s)) return false;
    s.tone -= bellCost(s);
    s.bells.push({ k: freeBeat(s), lvl: 1 });
    return true;
  }

  const shopCost = (s, id) => SHOP[id].base * Math.pow(SHOP[id].grow, s.shop[id]) / (reached(s, 'shop') ? 2 : 1);
  const shopMaxed = (s, id) => s.shop[id] >= SHOP[id].max || (id === 'harmony' && s.trial === 'rims');
  function buyShop(s, id) {
    if (shopMaxed(s, id) || s.tone < shopCost(s, id)) return false;
    s.tone -= shopCost(s, id); s.shop[id]++;
    return true;
  }

  const fitCost = (s, id) => FITTINGS.find(f => f.id === id).cost / (reached(s, 'shop') ? 2 : 1);
  function buyFit(s, id, option) {
    const f = FITTINGS.find(x => x.id === id);
    if (!f || !f.options[option] || s.fit[id] || s.tone < fitCost(s, id)) return false;
    s.tone -= fitCost(s, id); s.fit = { ...s.fit, [id]: option }; s.lastFit[id] = option;
    return true;
  }

  // Change a bell's beat. If the beat is taken, the two bells trade places.
  function tune(s, i, k) {
    if (!allowed(s, k) || k === s.bells[i].k) return false;
    if (used(s, k) >= room(s)) s.bells.find(b => b.k === k).k = s.bells[i].k;
    s.bells[i].k = k;
    return true;
  }
  function tunePreview(s, i, k) {
    const c = { ...s, bells: s.bells.map(b => ({ ...b })) };
    return tune(c, i, k) ? steady(c) / steady(s) - 1 : null;
  }

  // --- presets: the beats of every bell in order, and the effects in use (null in presets from before effects)
  function storePreset(s, n) { s.presets[n] = { beats: s.bells.map(b => b.k), effects: s.chosen.slice() }; }
  // Does the belfry already look like this preset?
  function matchesPreset(s, p) {
    return p.beats.join() === s.bells.map(b => b.k).join() && (!p.effects || p.effects.slice().sort().join() === s.chosen.slice().sort().join());
  }
  // Beats that do not fit (over the limit, or taken) leave that bell on a free beat. Returns true if all fitted.
  function loadPreset(s, n) {
    if (!s.presets[n]) return false;
    const p = s.presets[n].beats, effects = s.presets[n].effects;
    // Intervals lost in a drop leave their places to the effects in use now.
    if (effects) s.chosen = [...new Set(effects.filter(id => s.found[id]).concat(s.chosen))].slice(0, choices(s));
    const count = {}, take = k => allowed(s, k) && (count[k] || 0) < room(s) && (count[k] = (count[k] || 0) + 1, true);
    const got = s.bells.map((b, i) => (take(p[i]) ? p[i] : 0));
    let all = true;
    s.bells.forEach((b, i) => {
      if (got[i]) return;
      if (p[i]) all = false;
      let k = b.k;
      if (!take(k)) for (k = reach(s); !take(k); k--);
      got[i] = k;
    });
    s.bells.forEach((b, i) => { b.k = got[i]; });
    return all;
  }

  // --- foundry
  const bronzeSteps = s => (s.run < BRONZE_FROM ? 0 : Math.floor(Math.pow(s.run / BRONZE_FROM, 0.2)));
  const meltGain = s => (s.trial === 'cold' ? 0 : bronzeSteps(s) * (dropped(s, 'bronze') ? 3 : 1) * (wins(s, 'cold') ? 2 : 1));
  const nextBronzeAt = s => BRONZE_FROM * Math.pow(bronzeSteps(s) + 1, 5);
  function melt(s) {
    const g = meltGain(s);
    if (!g) return 0;
    s.bronze += g; s.bronzeEver += g; s.melts++;
    s.bestMelt = Math.max(s.bestMelt, g);
    s.tone = reached(s, 'purse') ? 100 : 0; s.run = 0; s.swing = 0; s.phase = 0;
    s.shop = { reach: 0, harmony: 0, tempo: 0 }; s.fit = {};
    s.bells = [{ k: 3, lvl: 1 }];
    if (s.perks.start) headStart(s);
    return g;
  }
  function headStart(s) {
    s.shop.reach = Math.max(s.shop.reach, 3);
    while (s.bells.length < 3) s.bells.push({ k: freeBeat(s), lvl: 1 });
  }
  function buyPerk(s, id) {
    if (s.perks[id] || s.bronze < PERKS[id].cost) return false;
    s.bronze -= PERKS[id].cost; s.perks[id] = 1;
    if (id === 'start') headStart(s);
    return true;
  }
  const alloyCost = s => Math.ceil(8 * Math.pow(2.2, s.alloy));
  function buyAlloy(s) {
    if (s.bronze < alloyCost(s)) return false;
    s.bronze -= alloyCost(s); s.alloy++;
    return true;
  }
  function buyGreatBell(s) {
    if (s.won || s.tone < GREAT_BELL_COST) return false;
    s.tone -= GREAT_BELL_COST; s.won = true; s.wonAt = s.played;
    return true;
  }

  // --- bass
  const humSteps = s => (s.lap < DROP_FROM ? 0 : Math.floor(Math.pow(s.lap / DROP_FROM, 0.12) * (1 + 1e-12)));
  const dropGain = s => (s.won ? humSteps(s) * (dropped(s, 'hum') ? 2 : 1) * (wins(s, 'silent') ? 2 : 1) : 0);
  const nextHumAt = s => DROP_FROM * Math.pow(humSteps(s) + 1, 1 / 0.12);
  function drop(s) {
    const g = dropGain(s);
    if (!g) return 0;
    s.drops++; s.hum += g; s.humEver += g; s.trial = '';
    sink(s);
    return g;
  }
  // Clear everything above the bass.
  function sink(s) {
    const old = { ...s }, base = fresh();
    for (const f of ['tone', 'run', 'lap', 'bells', 'shop', 'fit', 'swing', 'phase', 'bronze', 'bronzeEver', 'alloy', 'perks', 'found', 'chosen', 'bestMelt']) s[f] = base[f];
    if (dropped(s, 'memory')) { s.found = old.found; s.chosen = old.chosen; s.bestMelt = old.bestMelt; }
    if (dropped(s, 'tools')) s.perks = old.perks;
    if (reached(s, 'purse')) s.tone = 100;
    if (s.perks.start) headStart(s);
  }

  // --- trials
  const trialGoal = (s, id) => TRIALS.find(t => t.id === id).goals[wins(s, id)];   // undefined once all are won
  const trialOpen = (s, id) => s.won && s.drops >= TRIALS.find(t => t.id === id).open && trialGoal(s, id) !== undefined;
  // Starting one drops first if a drop would pay, so nothing earned is lost. Returns that hum, or -1 if it cannot start.
  function startTrial(s, id) {
    if (s.trial || !trialOpen(s, id)) return -1;
    const g = dropGain(s);
    if (g) { s.drops++; s.hum += g; s.humEver += g; }
    s.trial = id;
    sink(s);
    return g;
  }
  function leaveTrial(s) { s.trial = ''; }
  function finishTrial(s) {
    if (!s.trial || !(s.lap >= trialGoal(s, s.trial))) return '';
    const id = s.trial;
    s.trials[id] = wins(s, id) + 1; s.trial = '';
    return id;
  }
  const bassReach = s => (dropped(s, 'range') ? 16 : 12);
  const bassCost = s => BASS_COSTS[s.basses.length];
  const canString = s => s.drops > 0 && s.basses.length < BASS_COSTS.length;
  function buyBass(s) {
    if (!canString(s) || s.hum < bassCost(s)) return false;
    s.hum -= bassCost(s);
    let n = 2;
    while (s.basses.some(b => b.n === n)) n++;
    s.basses.push({ n, lvl: 1 });
    return true;
  }
  const bassLevelCost = (s, i) => Math.ceil(2 * Math.pow(1.7, s.basses[i].lvl - 1));
  function buyBassLevel(s, i) {
    if (s.hum < bassLevelCost(s, i)) return false;
    s.hum -= bassLevelCost(s, i); s.basses[i].lvl++;
    return true;
  }
  // No two basses share a number: taking a used one swaps them, as with bells.
  function tuneBass(s, i, n) {
    if (n < 1 || n > bassReach(s) || n === s.basses[i].n) return false;
    const other = s.basses.find(b => b.n === n);
    if (other) other.n = s.basses[i].n;
    s.basses[i].n = n;
    return true;
  }
  function bassPreview(s, i, n) {
    const c = { ...s, basses: s.basses.map(b => ({ ...b })) };
    return tuneBass(c, i, n) ? steady(c) / steady(s) - 1 : null;
  }

  // Helpers bought in the foundry. Each spends at most a tenth of what you hold, or half with the last milestone.
  function automate(s) {
    let did = false;
    const share = reached(s, 'share') ? 0.5 : 0.1;
    if (s.perks.apprentice && s.auto.apprentice)
      for (let n = 0; n < 20; n++) {
        let best = -1, c = Infinity;
        s.bells.forEach((b, i) => {
          const x = levelCost(i, b.lvl) / Math.pow(4, i);
          if (x < c) { c = x; best = i; }
        });
        if (levelCost(best, s.bells[best].lvl) > s.tone * share) break;
        buyLevel(s, best, 1); did = true;
      }
    if (s.perks.foreman && s.auto.foreman) {
      for (const id in SHOP)
        if (!shopMaxed(s, id) && shopCost(s, id) <= s.tone * share) did = buyShop(s, id) || did;
      for (const f of FITTINGS)   // repeats the choice made last time
        if (s.lastFit[f.id] && fitCost(s, f.id) <= s.tone * share) did = buyFit(s, f.id, s.lastFit[f.id]) || did;
    }
    if (dropped(s, 'smelter') && s.auto.smelter && meltGain(s) >= Math.max(5, s.bronzeEver * 0.5)) {
      melt(s); did = true;
      while (buyAlloy(s));
    }
    return did;
  }

  const offlineCap = s => (s.perks.night ? 24 : 4) * 3600;
  function offline(s, seconds) {
    const t = Math.min(Math.max(0, seconds), offlineCap(s));
    const gain = (perCycle(s) / cycle(s)) * t;   // swing is a live bonus only
    earn(s, gain);
    return { t, gain };
  }

  // Accept only what a save can really hold, so a damaged code cannot break the game.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.bells) || !raw.bells.length) return null;
    const s = fresh();
    const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
    const int = (x, lo, hi, d) => Math.floor(num(x, lo, hi, d));
    for (const f of ['tone', 'run', 'ever', 'played', 'time', 'wonAt']) s[f] = num(raw[f], 0, 1e300, 0);
    for (const f of ['bronze', 'bronzeEver', 'melts']) s[f] = int(raw[f], 0, 1e15, 0);
    s.alloy = int(raw.alloy, 0, 200, 0);
    s.phase = num(raw.phase, 0, 0.999999, 0);
    s.won = !!raw.won;
    for (const id in PERKS) if (raw.perks && raw.perks[id]) s.perks[id] = 1;
    for (const i of INTERVALS) if (raw.found && raw.found[i.id]) s.found[i.id] = 1;
    for (const x of SONGS) if (raw.songs && raw.songs[x.id]) s.songs[x.id] = 1;
    for (const id in SHOP) s.shop[id] = int(raw.shop && raw.shop[id], 0, SHOP[id].max, 0);
    for (const id in s.auto) if (raw.auto && typeof raw.auto[id] === 'boolean') s.auto[id] = raw.auto[id];
    // Saves from before the bass layer count everything rung so far.
    s.lap = raw.lap === undefined ? s.ever : num(raw.lap, 0, 1e300, 0);
    for (const f of ['hum', 'humEver', 'drops']) s[f] = int(raw[f], 0, 1e15, 0);
    for (const t of TRIALS) { const n = int(raw.trials && raw.trials[t.id], 0, t.goals.length, 0); if (n) s.trials[t.id] = n; }
    if (s.won && TRIALS.some(t => t.id === raw.trial && wins(s, t.id) < t.goals.length)) s.trial = raw.trial;
    for (const f of FITTINGS) for (const o in f.options) {
      if (raw.fit && raw.fit[f.id] === o) s.fit[f.id] = o;
      if (raw.lastFit && raw.lastFit[f.id] === o) s.lastFit[f.id] = o;
    }
    if (goodScore(raw.score)) s.score = { on: !!raw.score.on, rows: raw.score.rows.slice(), bpm: raw.score.bpm, oct: raw.score.oct, steps: raw.score.steps.slice() };
    else if (raw.tune && Array.isArray(raw.tune.notes) && Array.isArray(raw.tune.long)) { // a melody recorded before the grid existed
      const x = readScore(raw.tune.notes.map((k, i) => k + '.' + raw.tune.long[i]).join(' '));
      if (x) s.score = { on: false, ...x };
    }
    if (Array.isArray(raw.basses)) for (const b of raw.basses.slice(0, BASS_COSTS.length)) {
      const n = int(b && b.n, 1, bassReach(s), 1);
      let free = n;
      for (let t = 1; s.basses.some(x => x.n === free); t++) free = t;
      s.basses.push({ n: free, lvl: int(b && b.lvl, 1, 1e3, 1) });
    }
    // Saves from before milestones: the best melt was at least the average one.
    s.bestMelt = raw.bestMelt === undefined ? (s.melts ? Math.ceil(s.bronzeEver / s.melts) : 0) : int(raw.bestMelt, 0, 1e15, 0);
    if (Array.isArray(raw.presets)) s.presets = s.presets.map((_, n) => {
      const p = raw.presets[n];
      const beats = Array.isArray(p) ? p : p && p.beats;
      if (!Array.isArray(beats) || !beats.length) return null;
      const effects = p.effects;
      return { beats: beats.slice(0, 9).map(k => int(k, 1, 99, 1)),
        effects: Array.isArray(effects) ? INTERVALS.filter(i => effects.includes(i.id)).slice(0, 6).map(i => i.id) : null };
    });
    s.swing = num(raw.swing, 0, swingCap(s), 0);
    s.bells = [];
    for (const b of raw.bells.slice(0, maxBells(s))) {
      let k = int(b && b.k, 1, reach(s), 1);
      if (!allowed(s, k) || used(s, k) >= room(s)) k = freeBeat(s);
      if (k) s.bells.push({ k, lvl: int(b && b.lvl, 1, 1e4, 1) });
    }
    // Saves from before the choice start with intervals that sound right now.
    const found = INTERVALS.filter(i => s.found[i.id]);
    s.chosen = (Array.isArray(raw.chosen) ? found.filter(i => raw.chosen.includes(i.id))
      : found.filter(i => sounding(s, i)).concat(found.filter(i => !sounding(s, i)))).slice(0, choices(s)).map(i => i.id);
    return s;
  }

  const api = {
    maxBells, choices, FITTINGS, fitCost, buyFit, TRIALS, wins, allWins, trialGoal, trialOpen, startTrial, leaveTrial, finishTrial,
    BAR, MAX_BARS, OCTAVES, MAX_NOTE, ROWS, rowsFrom, songToScore, scoreCode, readScore, nextBeat, GREAT_BELL_COST, INTERVALS, INTERVAL_MULT, MILESTONES, reached, hitWindow, hitMult, storePreset, loadPreset, matchesPreset,
    DROP_FROM, DROP_GOALS, dropped, bassPower, bassMult, dropGain, nextHumAt, drop, bassReach, bassCost, canString, buyBass,
    bassLevelCost, buyBassLevel, tuneBass, bassPreview, SHOP, PERKS, fresh, clean, reach, cycle, harmony,
    swingCap, swingMult, foundCount, globalMult, bellValue, events, perCycle, perSecond, earn,
    levelQuote, buyLevel, bellCost, canHang, buyBell, shopCost, shopMaxed, buyShop, tune, tunePreview,
    sounding, active, choose, boost, discover, SONGS, SONG_MULT, songCount, songProgress, learnSongs, songOpen, meltGain, nextBronzeAt, melt, buyPerk, alloyCost, buyAlloy, buyGreatBell,
    automate, offline, offlineCap,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
