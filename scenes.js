// Backgrounds. Each one has its own backdrop and colours for bells and the timeline.
// Interface colours for the same names live in style.css under [data-scene].
(function () {
  'use strict';
  const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  function sky(g, w, h, stops) {
    const s = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([at, c]) => s.addColorStop(at, c)); fill(g, s, 0, 0, w, h);
  }
  function disc(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function hill(g, w, h, y, amp, f, c) {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, y + Math.sin(x / w * f + f) * amp + Math.sin(x / w * f * 2.3) * amp * 0.4);
    g.lineTo(w + 12, h); g.fill();
  }
  const rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  function stars(g, w, h, n, c) { g.fillStyle = c; for (let i = 0; i < n; i++) { const s = 0.7 + rnd(i + 90) * 1.3; g.fillRect(rnd(i) * w, rnd(i + 40) * h, s, s); } }

  const quiet = {
    bell: ['#6c675d', '#4b4740', '#96907f', '#8c7f68'], rope: '#4b4843', num: '#eeeae1', numLit: '#101112', lit: '206,200,186',
    frame: ['#17181a', '#0a0b0c', '#292b2d'], link: '#a08a72', ring: '#77746c', gain: '#b9b5ab', hot: '#d9c7a6', miss: '110,84,76',
    label: '#a3a09a', line: '#2a2c2e', chord: '#8f7a64', dot: '#b59f86', solo: '#6f7270', now: '#eeeae1', head: '#c9c4b8', band: '201,196,184',
  };

  window.SCENES = {
    night: { ...quiet, draw(g, w, h) {
      sky(g, w, h, [[0, '#0b0c0d'], [0.75, '#242528']]);
      disc(g, w / 2, h * 0.66, Math.min(w, h) * 0.24, '#323334');
      hill(g, w, h, h * 0.74, h * 0.03, 5, '#17181a'); hill(g, w, h, h * 0.83, h * 0.03, 8, '#121315'); hill(g, w, h, h * 0.92, h * 0.02, 4, '#0d0e0f');
    } },

    retro: {
      bell: ['#7a3fa8', '#4a2275', '#e08bf0', '#4fd8e8'], rope: '#5c3a86', num: '#ffffff', numLit: '#22063a', lit: '255,196,240',
      frame: ['#24104a', '#0c0420', '#ff4fa0'], link: '#4fe3ee', ring: '#ff8ccb', gain: '#c9f6fa', hot: '#ffe27a', miss: '255,70,110',
      label: '#b9a3d6', line: '#33195a', chord: '#ff4fa0', dot: '#ff86c2', solo: '#4fb8cc', now: '#ffffff', head: '#ffe27a', band: '79,227,238',
      draw(g, w, h, t) {
        const y = h * 0.68, r = Math.min(w, h) * 0.3, x = w / 2, by = y - r * 0.25;
        sky(g, w, h, [[0, '#0c0420'], [0.45, '#3a0f63'], [0.68, '#b02a78'], [1, '#b02a78']]);
        stars(g, w, h * 0.45, 60, '#d9c4ff');
        const s = g.createLinearGradient(0, by - r, 0, by + r); s.addColorStop(0, '#ffe07a'); s.addColorStop(0.6, '#ff5a8c');
        g.save(); g.beginPath();
        for (let i = 0; i < 9; i++) g.rect(x - r, i ? by - r * 0.1 + (i - 1) * r * 0.16 : by - r, r * 2, i ? r * (0.13 - i * 0.008) : r * 0.86);
        g.clip(); disc(g, x, by, r, s); g.restore();
        g.fillStyle = '#1d0a3d'; g.strokeStyle = '#ff4fa0'; g.lineWidth = 1.5;
        for (const side of [0, 1]) {
          g.beginPath(); g.moveTo(side ? w : 0, y);
          [[0, 0.16], [0.07, 0.24], [0.13, 0.13], [0.2, 0.19], [0.27, 0.07], [0.34, 0]].forEach(([a, b]) => g.lineTo(side ? w - a * w : a * w, y - b * h));
          g.fill(); g.stroke();
        }
        fill(g, '#12052c', 0, y, w, h - y);
        g.strokeStyle = '#c23c96'; g.lineWidth = 1.2; g.beginPath();
        for (let i = -14; i <= 14; i++) { g.moveTo(x + i * w * 0.035, y); g.lineTo(x + i * w * 0.2, h); }
        for (let i = 0; i < 9; i++) { const d = (i + (t * 0.35) % 1) / 9, yy = y + (h - y) * d * d; g.moveTo(0, yy); g.lineTo(w, yy); }
        g.stroke(); fill(g, '#ff8ccb', 0, y - 1, w, 2);
      },
    },

    aurora: {
      bell: ['#5f7f86', '#3c555d', '#a5c8c9', '#b9d8c0'], rope: '#4a5d66', num: '#f0faf7', numLit: '#0a1a1f', lit: '196,240,220',
      frame: ['#13222b', '#070d13', '#27404a'], link: '#7fc7a8', ring: '#7fa8a8', gain: '#bfe0d6', hot: '#d5f2b8', miss: '150,90,90',
      label: '#9db4b8', line: '#1d2f38', chord: '#4f9c82', dot: '#86cfae', solo: '#5b7b86', now: '#f0faf7', head: '#d5f2e4', band: '134,207,174',
      draw(g, w, h, t) {
        sky(g, w, h, [[0, '#050910'], [0.8, '#12303a']]); stars(g, w, h * 0.7, 90, '#b9cbd6');
        [['90,200,150', 0.2, 0.3, 0.13], ['80,150,190', 0.3, 0.26, 0.09], ['130,210,140', 0.12, 0.22, 0.07]].forEach(([c, y0, tall, sp], n) => {
          const a = g.createLinearGradient(0, h * (y0 - 0.06), 0, h * (y0 + tall + 0.06));
          a.addColorStop(0, `rgba(${c},0)`); a.addColorStop(0.65, `rgba(${c},.34)`); a.addColorStop(1, `rgba(${c},0)`);
          const wave = x => Math.sin(x / w * (5 + n) + t * sp + n * 2) * h * 0.05 + Math.sin(x / w * 11 - t * sp * 1.6) * h * 0.018;
          g.fillStyle = a; g.beginPath();
          for (let x = 0; x <= w + 16; x += 16) g.lineTo(x, h * y0 + wave(x));
          for (let x = w + 16; x >= 0; x -= 16) g.lineTo(x, h * (y0 + tall) + wave(x));
          g.fill();
        });
        g.fillStyle = '#22404b'; g.beginPath(); g.moveTo(0, h);
        [0.72, 0.6, 0.7, 0.55, 0.68, 0.62, 0.74, 0.58, 0.7].forEach((y, i) => g.lineTo(w * i / 8, h * y)); g.lineTo(w, h); g.fill();
        hill(g, w, h, h * 0.84, h * 0.02, 6, '#152a33'); g.fillStyle = '#0a151b';
        for (let i = 0; i < 34; i++) { const x = (i + rnd(i)) / 34 * w, s = h * (0.07 + rnd(i + 7) * 0.08); g.beginPath(); g.moveTo(x, h * 0.95 - s); g.lineTo(x + s * 0.24, h * 0.95); g.lineTo(x - s * 0.24, h * 0.95); g.fill(); }
        fill(g, '#0a151b', 0, h * 0.945, w, h);
      },
    },

    sea: {
      bell: ['#6b7788', '#465163', '#a9b8c9', '#c4b48f'], rope: '#4e586a', num: '#f1f4f8', numLit: '#0c1420', lit: '214,226,240',
      frame: ['#141d2c', '#080d16', '#2a3850'], link: '#9db3cf', ring: '#7f90a8', gain: '#c3d0e0', hot: '#f0dfae', miss: '150,90,90',
      label: '#9aa8bb', line: '#1f2b3e', chord: '#6484ad', dot: '#9ab8dc', solo: '#5c6b82', now: '#f4f7fb', head: '#e8dcb8', band: '154,184,220',
      draw(g, w, h, t) {
        const y = h * 0.66, x = w * 0.62;
        sky(g, w, h, [[0, '#070c16'], [0.66, '#26395a'], [1, '#26395a']]); stars(g, w, h * 0.55, 70, '#aebdd2');
        disc(g, x, h * 0.42, Math.min(w, h) * 0.12, '#dcd8c8'); disc(g, x - h * 0.035, h * 0.4, Math.min(w, h) * 0.025, '#c4c1b3'); disc(g, x + h * 0.03, h * 0.45, Math.min(w, h) * 0.018, '#c4c1b3');
        g.fillStyle = '#101a2b'; g.beginPath(); g.moveTo(0, y); g.lineTo(0, y - h * 0.12); g.quadraticCurveTo(w * 0.16, y - h * 0.1, w * 0.3, y); g.fill();
        const s = g.createLinearGradient(0, y, 0, h); s.addColorStop(0, '#1d2f4c'); s.addColorStop(1, '#0a111e'); fill(g, s, 0, y, w, h - y);
        for (let i = 0; i < 46; i++) {
          const d = rnd(i), yy = y + 4 + d * d * (h - y), len = 8 + d * 46, near = i % 2 ? 1 : 0;
          g.fillStyle = `rgba(220,216,200,${(near ? 0.34 : 0.09) * (0.6 + 0.4 * Math.sin(t * 0.9 + i))})`;
          g.fillRect((near ? x + (rnd(i + 5) - 0.5) * h * (0.16 + d * 0.3) : rnd(i + 9) * w) - len / 2 + Math.sin(t * 0.3 + i) * 5, yy, len, 1.5 + d);
        }
      },
    },

    dawn: {
      bell: ['#2f8a7e', '#1d655f', '#7fd0b8', '#f0c987'], rope: '#5b3a35', num: '#fff6e6', numLit: '#0a2b2e', lit: '255,240,214',
      frame: ['#14494a', '#0f3b3d', '#1f6260'], link: '#e8603c', ring: '#fff6e6', gain: '#0a2b2e', hot: '#a52a0c', miss: '90,30,20',
      label: '#a9d0c4', line: '#1a5756', chord: '#e0745a', dot: '#f2a08a', solo: '#8fd3c2', now: '#ffffff', head: '#f0c987', band: '240,201,135',
      draw(g, w, h) {
        sky(g, w, h, [[0, '#f3a58d'], [0.75, '#ffdcc0']]); disc(g, w / 2, h * 0.66, Math.min(w, h) * 0.24, '#fff0d6');
        hill(g, w, h, h * 0.74, h * 0.03, 5, '#e29a86'); hill(g, w, h, h * 0.83, h * 0.03, 8, '#a87a77'); hill(g, w, h, h * 0.92, h * 0.02, 4, '#4f6c6b');
      },
    },
  };
})();
