const stage = document.getElementById('stage');

// --- Local state ------------------------------------------------------------

let playback = { isPlaying: false, position: 0, duration: 0, lastUpdateTs: Date.now() };
let lyricsLines = null; // [{time, text}] or null
let shownIndex = -1;    // which line is on screen (-1 = none)
let currentEl = null;

window.kaset.onTrack((data) => {
  playback.isPlaying = !!data.isPlaying;
  playback.position = typeof data.position === 'number' ? data.position : 0;
  playback.duration = typeof data.duration === 'number' ? data.duration : 0;
  playback.lastUpdateTs = Date.now();
  stage.classList.toggle('paused', !playback.isPlaying);
});

window.kaset.onLyrics((data) => {
  const next = data && data.length > 0 ? data : null;
  if (next && lyricsLines && next.length === lyricsLines.length && next[0].time === lyricsLines[0].time) {
    lyricsLines = next; // same song, translations just arrived
    shownIndex = -1;    // redraw the current line with the new text
    return;
  }
  lyricsLines = next;
  pickStyle();
  shownIndex = -1;
  if (currentEl) currentEl.remove();
  currentEl = null;
});

window.kaset.onPalette((p) => {
  const root = document.documentElement.style;
  root.setProperty('--ink', p.ink);
  root.setProperty('--box', p.box);
  root.setProperty('--box-ink', p.boxInk);
  root.setProperty('--glow', p.glow);
  // alternate lines: a richer shade of the same hue. Only a small lightness step, with saturation
  // pushed up, so the shade reads as a vivid tone of the color instead of a washed-out one
  const shade = (c, amount) => {
    const m = /hsl\(\s*(\d+),\s*(\d+)%,\s*(\d+)%\s*\)/.exec(c);
    if (!m) return c;
    const s = +m[2], l = +m[3];
    const ns = s < 20 ? s : Math.max(s, 90); // greyscale covers stay grey
    const nl = l < 50 ? l + amount : l - amount;
    return `hsl(${m[1]}, ${ns}%, ${nl}%)`;
  };
  root.setProperty('--ink-alt', shade(p.ink, 10));
  root.setProperty('--box-alt', shade(p.box, 10));
});

// Sync tuning: BASE_OFFSET covers polling + animation delay; syncOffset is the per-song nudge from main.js
const BASE_OFFSET = 0.25;
let syncOffset = 0;
// no forced redraw: the next frame picks up the new timing, so a line only changes when the shift
// actually crosses into the next or previous line; a small badge confirms each press
const badge = document.createElement('div');
badge.id = 'offset-badge';
document.body.appendChild(badge);
let badgeTimer;
window.kaset.onOffset((v) => {
  const next = Number(v) || 0;
  if (next === syncOffset) return;
  syncOffset = next;
  badge.textContent = next === 0 ? 'sync reset' : (next > 0 ? '+' : '') + next.toFixed(2) + 's';
  badge.classList.add('show');
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => badge.classList.remove('show'), 1200);
});

// --- Random look per song: pickStyle() runs when a new song's lyrics arrive ------

const STYLES = ['boxed', 'outline', 'marker', 'underline', 'typewriter', 'karaoke',
                'editorial', 'poster', 'handwritten', 'pop', 'folio', 'velvet', 'cutline'];
const FORCE_STYLE = null; // set e.g. 'karaoke' while tuning one look
const FLOW_STYLES = new Set(['typewriter', 'karaoke']); // normal wrapping text, not one word per row
let currentStyle = 'boxed';

function pickStyle() {
  const choices = STYLES.filter((s) => s !== currentStyle);
  currentStyle = FORCE_STYLE || choices[Math.floor(Math.random() * choices.length)];
  stage.dataset.style = currentStyle;
  if (!MOTION_PER_LINE) currentMotion = null; // new song, new motion
}

function buildFlowLine(text, translated, dur, elapsed) {
  const line = document.createElement('div');
  line.className = 'line';
  const stack = document.createElement('div');
  stack.className = 'stack';
  const row = document.createElement('div');
  row.className = 'row flow';

  if (currentStyle === 'karaoke') {
    // words fill in one after another across the line's duration
    const words = text.split(/\s+/).filter(Boolean);
    const total = words.reduce((n, w) => n + w.length + 1, 0);
    let before = 0;
    words.forEach((word, i) => {
      const kw = document.createElement('span');
      kw.className = 'kw';
      kw.textContent = word + (i < words.length - 1 ? ' ' : '');
      kw.style.animationDelay = ((before / total) * dur * 0.9 - elapsed).toFixed(2) + 's';
      row.appendChild(kw);
      before += word.length + 1;
    });
  } else {
    // typewriter: letters appear one by one
    const step = Math.max(12, Math.min(40, 1100 / Math.max(text.length, 1)));
    Array.from(text).forEach((c, i) => {
      const ch = document.createElement('span');
      ch.className = 'ch';
      ch.textContent = c;
      ch.style.animationDelay = Math.round(150 + i * step) + 'ms';
      row.appendChild(ch);
    });
  }
  stack.appendChild(row);

  if (translated && translated.trim().toLowerCase() !== text.trim().toLowerCase()) {
    const tr = document.createElement('div');
    tr.className = 'tr';
    tr.textContent = translated;
    tr.style.transitionDelay = '400ms';
    stack.appendChild(tr);
  }
  line.appendChild(stack);
  return line;
}

// --- Entrance, shape and shade for every line. The block always stays in the same spot ---

const MOTION_PER_LINE = true;  // false = one entrance per song
const FORCE_MOTION = null;     // set e.g. 'wipe' while tuning one entrance
const SHAPES_ENABLED = true;   // false = always the one-word-per-row stack
const ENTRANCES = ['rise', 'drop', 'slide', 'wipe', 'focus', 'track', 'flip', 'climb'];
const FLOW_ENTRANCES = ['rise', 'drop', 'focus'];
const SHAPES = ['stack', 'stack', 'row', 'stair', 'zigzag']; // stack twice so it stays the most common
let currentMotion = null;
let lastShape = 'stack';
let shadeHistory = [];

function pickMotion() {
  if (!MOTION_PER_LINE && currentMotion) return currentMotion;
  const choices = ENTRANCES.filter((m) => m !== currentMotion);
  currentMotion = FORCE_MOTION || choices[Math.floor(Math.random() * choices.length)];
  return currentMotion;
}

function pickShape() {
  if (!SHAPES_ENABLED) return 'stack';
  let s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  if (s !== 'stack' && s === lastShape) s = 'stack';
  lastShape = s;
  return s;
}

// random main / alternate shade, but never 3 of the same in a row
function pickAlt() {
  let alt = Math.random() < 0.5;
  const n = shadeHistory.length;
  if (n >= 2 && shadeHistory[n - 1] === shadeHistory[n - 2] && shadeHistory[n - 1] === alt) alt = !alt;
  shadeHistory.push(alt);
  if (shadeHistory.length > 4) shadeHistory.shift();
  return alt;
}

function decorate(line) {
  const flow = FLOW_STYLES.has(currentStyle);
  const motion = flow ? FLOW_ENTRANCES[Math.floor(Math.random() * FLOW_ENTRANCES.length)] : pickMotion();
  const shape = flow ? 'stack' : pickShape();
  line.classList.add('e-' + motion, 'sh-' + shape);
  if (shape === 'stair' && Math.random() < 0.5) line.classList.add('d-up');
  if (pickAlt()) line.classList.add('alt');

  const rows = line.querySelectorAll('.row');
  rows.forEach((row, i) => row.style.setProperty('--r', i));
  line.style.setProperty('--n', rows.length);
  if (motion === 'climb') {
    // the bottom row appears first and the stack builds upward
    rows.forEach((row, i) => {
      const d = 130 + (rows.length - 1 - i) * 55;
      row.querySelectorAll('.w').forEach((w) => {
        w.style.transitionDelay = d + 'ms';
        w.style.setProperty('--d', d + 'ms');
      });
    });
  }
}

// --- Word-by-word highlight (estimated timing) -------------------------------------

const WORD_SYNC = true;   // false = no word highlight (the karaoke look always uses it)
const WORD_SPAN = 0.85;   // share of a line's time spent singing; the rest is the pause before the next line

function setupWordSync(line, dur) {
  line._sync = null;
  const karaoke = currentStyle === 'karaoke';
  if (!WORD_SYNC && !karaoke) return;
  const els = Array.from(line.querySelectorAll(karaoke ? '.kw' : '.w'));
  if (els.length === 0) return;
  // longer words get more of the line's time
  const weights = els.map((el) => Math.max(el.textContent.replace(/\s+/g, '').length, 1) + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const starts = weights.map((w) => { const s = (acc / total) * dur * WORD_SPAN; acc += w; return s; });
  line._sync = { els, starts, idx: -2 };
  line.classList.add('wsync');
  // the entrance stagger would also delay the highlight, so drop it once the line has settled
  setTimeout(() => els.forEach((el) => { el.style.transitionDelay = '0ms'; }), 1200);
}

function updateWordSync(pos) {
  const s = currentEl && currentEl._sync;
  if (!s || shownIndex < 0 || !lyricsLines || !lyricsLines[shownIndex]) return;
  const rel = pos - lyricsLines[shownIndex].time;
  let idx = -1;
  for (let i = 0; i < s.starts.length; i++) {
    if (s.starts[i] <= rel) idx = i; else break;
  }
  if (idx === s.idx) return;
  s.idx = idx;
  s.els.forEach((el, i) => el.classList.toggle('now', i === idx));
}

// --- Word layout: pick a hero word, size the rest around it -------------------

const SMALL = new Set((
  "a an the in on at to of and or but so if as is it its im i'm i'll i've my me you your youre you're " +
  "we he she they them his her our be was are am do dont don't can will for with that this from by up " +
  "no oh ooh yeah ya uh like just got get not too out all"
).split(' '));

function buildLine(text, translated) {
  const info = text.split(/\s+/).filter(Boolean).map((w) => {
    const k = w.toLowerCase().replace(/[^a-z0-9'’]/g, '');
    return { w, len: k.length, small: k.length <= 2 || SMALL.has(k) };
  });

  // Hero = longest content word (later one wins ties); it gets the box
  let hero = -1;
  info.forEach((o, i) => { if (!o.small && (hero < 0 || o.len >= info[hero].len)) hero = i; });
  if (hero < 0) info.forEach((o, i) => { if (hero < 0 || o.len >= info[hero].len) hero = i; });

  let second = -1;
  info.forEach((o, i) => {
    if (i !== hero && !o.small && o.len >= 5 && (second < 0 || o.len >= info[second].len)) second = i;
  });

  info.forEach((o, i) => { o.tier = i === hero ? 3 : i === second ? 2 : o.small ? 0 : 1; });

  // One word per row; on long lines, runs of small words share a row
  const rows = [];
  info.forEach((o) => {
    const last = rows[rows.length - 1];
    if (info.length > 7 && o.tier === 0 && last && last.tier === 0) last.text += ' ' + o.w;
    else rows.push({ text: o.w, tier: o.tier });
  });

  const line = document.createElement('div');
  line.className = 'line';
  const stack = document.createElement('div');
  stack.className = 'stack';
  rows.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'row t' + r.tier;
    const w = document.createElement('span');
    w.className = 'w';
    w.textContent = r.text;
    w.style.transitionDelay = 130 + i * 55 + 'ms';
    w.style.setProperty('--d', 130 + i * 55 + 'ms');
    row.appendChild(w);
    stack.appendChild(row);
  });
  if (translated && translated.trim().toLowerCase() !== text.trim().toLowerCase()) {
    const tr = document.createElement('div');
    tr.className = 'tr';
    tr.textContent = translated;
    tr.style.transitionDelay = 130 + rows.length * 55 + 'ms';
    stack.appendChild(tr);
  }
  line.appendChild(stack);
  return line;
}

// Shrink everything uniformly if the stack is too tall or too wide for the left third
function fit(line) {
  const stack = line.firstElementChild;
  line.style.setProperty('--fit', 1);
  const f = Math.min(
    1,
    (window.innerHeight * 0.78) / stack.offsetHeight,
    (window.innerWidth * 0.30) / Math.max(stack.offsetWidth, stack.scrollWidth)
  );
  line.style.setProperty('--fit', f.toFixed(3));
}

function showLine(text, translated, dur = 4, elapsed = 0) {
  const old = currentEl;
  const line = FLOW_STYLES.has(currentStyle)
    ? buildFlowLine(text, translated, dur, elapsed)
    : buildLine(text, translated);
  decorate(line);
  stage.appendChild(line);
  fit(line);
  setupWordSync(line, dur);
  requestAnimationFrame(() => requestAnimationFrame(() => line.classList.add('in')));
  if (old) retire(old);
  currentEl = line;
}

function retire(el) {
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}

function hideLine() {
  if (currentEl) retire(currentEl);
  currentEl = null;
}

// --- Position interpolation + rendering ----------------------------------------

function estimatedPosition() {
  if (!playback.isPlaying) return playback.position;
  const elapsed = (Date.now() - playback.lastUpdateTs) / 1000;
  return Math.min(playback.position + elapsed, playback.duration || Infinity);
}

function findCurrentIndex(pos) {
  if (!lyricsLines) return -1;
  let idx = -1;
  for (let i = 0; i < lyricsLines.length; i++) {
    if (lyricsLines[i].time <= pos) idx = i;
    else break;
  }
  return idx;
}

function tick() {
  if (lyricsLines) {
    const pos = estimatedPosition() + BASE_OFFSET + syncOffset;
    let want = findCurrentIndex(pos);
    if (want >= 0) {
      // During long instrumental gaps, clear the line after 9s instead of leaving it stuck
      const next = lyricsLines[want + 1];
      const end = Math.min(next ? next.time : Infinity, lyricsLines[want].time + 9);
      if (pos >= end) want = -1;
    }
    if (want !== shownIndex) {
      shownIndex = want;
      if (want >= 0) {
        const cur = lyricsLines[want], nxt = lyricsLines[want + 1];
        const dur = Math.max(1.5, Math.min(nxt ? nxt.time - cur.time : 4, 9));
        showLine(cur.romanized || cur.text, cur.translated, dur, Math.max(0, pos - cur.time));
      }
      else hideLine();
    }
    updateWordSync(pos);
  }
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
