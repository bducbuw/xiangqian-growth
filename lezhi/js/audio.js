/* 乐知 声音工具：合成钢琴音、节拍器、麦克风音高检测（YIN 算法，自写，不依赖第三方库） */
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SOLFA = ['do', '', 're', '', 'mi', 'fa', '', 'sol', '', 'la', '', 'si'];
function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function freqMidi(f) { return 69 + 12 * Math.log2(f / 440); }
function midiName(m) { m = Math.round(m); return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

const Audio2 = {
  ctx: null, voices: new Set(), buses: {},
  /* 独立音量：piano 钢琴 · click 节拍器 */
  bus(name) {
    const ctx = this.ac();
    if (!this.buses[name]) { const g = ctx.createGain(); g.gain.value = LS.get('vol.' + name, 1); g.connect(ctx.destination); this.buses[name] = g; }
    return this.buses[name];
  },
  setVol(name, v) { LS.set('vol.' + name, v); this.bus(name).gain.value = v; },
  ac() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  /* 合成琴音：soft 柔和 / bright 清亮 */
  note(midi, dur = 1.4, opt = {}) {
    const ctx = this.ac(), t = opt.at || ctx.currentTime, f = midiFreq(midi);
    const tone = opt.tone || LS.get('pianoTone', 'soft'), vol = (opt.vol ?? 1) * 0.28;
    const out = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = tone === 'bright' ? 5200 : 1800;
    out.connect(lp); lp.connect(this.bus('piano'));
    const parts = tone === 'bright' ? [[1, 1, 'triangle'], [2, .45, 'sine'], [3, .2, 'sine'], [4, .08, 'sine']] : [[1, 1, 'sine'], [2, .28, 'sine'], [3, .07, 'sine']];
    const oscs = parts.map(([h, g, type]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * h; const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(out); return o; });
    const decay = opt.sustain ? dur : Math.min(dur, 0.6 + 2.4 * Math.max(0, (84 - midi) / 48));
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    if (opt.sustain) { out.gain.setValueAtTime(vol * .8, t + 0.15); out.gain.setValueAtTime(vol * .8, t + dur - 0.12); out.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    else out.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(decay, 0.25));
    const end = t + (opt.sustain ? dur : Math.max(decay, 0.25)) + 0.05;
    oscs.forEach(o => { o.start(t); o.stop(end); });
    const v = { oscs, out }; this.voices.add(v);
    oscs[0].onended = () => { this.voices.delete(v); try { out.disconnect(); } catch (e) {} };
    return v;
  },
  /* 节拍器的一声：accent 重拍 */
  click(at, accent) {
    const ctx = this.ac(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1600 : 1000; o.type = 'square';
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(accent ? .35 : .2, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    o.connect(g); g.connect(lp); lp.connect(this.bus('click')); o.start(at); o.stop(at + 0.06);
    const v = { oscs: [o], out: g }; this.voices.add(v); o.onended = () => this.voices.delete(v);
  },
  /* 滑音（唇颤音开嗓用） */
  glide(m1, m2, dur) {
    const ctx = this.ac(), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(midiFreq(m1), t); o.frequency.linearRampToValueAtTime(midiFreq(m2), t + dur / 2); o.frequency.linearRampToValueAtTime(midiFreq(m1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + 0.05); g.gain.setValueAtTime(.22, t + dur - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus('piano')); o.start(t); o.stop(t + dur + 0.02);
    const v = { oscs: [o], out: g }; this.voices.add(v); o.onended = () => this.voices.delete(v);
  },
  stopAll() { this.voices.forEach(v => { v.oscs.forEach(o => { try { o.stop(); } catch (e) {} }); }); this.voices.clear(); }
};
Sound.onStop(() => Audio2.stopAll());
/* 和弦：识别和弦名，算出组成音 */
const CHORD_Q = { '': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'M7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], 'sus2': [0, 2, 7], 'sus4': [0, 5, 7], 'sus': [0, 5, 7], 'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'aug': [0, 4, 8], '+': [0, 4, 8], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'add9': [0, 4, 7, 14], 'add2': [0, 2, 4, 7], '9': [0, 4, 7, 10, 14], 'm9': [0, 3, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14], 'm7-5': [0, 3, 6, 10], 'm7b5': [0, 3, 6, 10], 'ø': [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], 'mmaj7': [0, 3, 7, 11] };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const CHORD_RE = /^([A-G])([#b♯♭]?)(maj9|maj7|mmaj7|m7-5|m7b5|7sus4|dim7|add9|add2|sus2|sus4|sus|dim|aug|m9|m7|m6|M7|9|7|6|m|\+|ø)?(?:\/([A-G])([#b♯♭]?))?$/;
function parseChord(name) {
  const m = CHORD_RE.exec(String(name).trim()); if (!m) return null;
  const acc = x => x === '#' || x === '♯' ? 1 : x === 'b' || x === '♭' ? -1 : 0;
  const root = (PC[m[1]] + acc(m[2]) + 12) % 12, q = m[3] || '';
  const bass = m[4] ? (PC[m[4]] + acc(m[5]) + 12) % 12 : root;
  const iv = CHORD_Q[q]; if (!iv) return null;
  const top = iv.map(i => 48 + root + i + (root + i >= 7 ? 0 : 12)).sort((a, b) => a - b);
  return { name: m[0], root, q, bass: 36 + bass, notes: top, pcs: iv.map(i => (root + i) % 12) };
}
/* 把和弦谱整理成段落：【段落】名 + 每行的和弦和对应歌词 */
function parseChordSheet(text) {
  const secs = []; let cur = null;
  String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
    let line = raw.trim(); if (!line) return;
    const h = line.match(/^【([^】]+)】\s*(.*)$/) || line.match(/^\[([^\]]+)\]\s*(.*)$/);
    let head = false; if (h) { cur = { name: h[1].trim(), rows: [] }; secs.push(cur); line = h[2].trim(); head = true; if (!line) return; }
    const parts = line.split(/[｜|]/); const chords = chordTokens(parts[0]); const lyric = parts.slice(1).join(' ').trim();
    if (!chords.length) return;
    if (!cur) { cur = { name: '', rows: [] }; secs.push(cur); }
    cur.rows.push({ chords, lyric, head });
  });
  secs.forEach(x => { if (x.rows.some(r => !r.head)) x.rows = x.rows.filter(r => !r.head); });
  return secs.filter(x => x.rows.length);
}
function chordTokens(text) { return String(text).split(/[\s|｜,，、()（）\[\]【】→]+/).filter(t => CHORD_RE.test(t)); }

/* 节拍器：提前排程，保证拍子稳 */
function Metronome(onBeat) {
  const m = { bpm: 72, beats: 4, running: false, next: 0, beat: 0, timer: 0, times: [] };
  m.start = () => {
    const ctx = Audio2.ac(); m.running = true; m.beat = 0; m.next = ctx.currentTime + 0.12; m.times = [];
    const sched = () => {
      while (m.next < ctx.currentTime + 0.12) {
        const b = m.beat % m.beats; if (m.clickOn !== false) Audio2.click(m.next, b === 0); m.onSchedule && m.onSchedule(b, m.next, m.beat); m.times.push(m.next); if (m.times.length > 64) m.times.shift();
        const at = m.next, bb = b; setTimeout(() => { if (m.running) onBeat && onBeat(bb, at); }, Math.max(0, (at - ctx.currentTime) * 1000));
        m.next += 60 / m.bpm; m.beat++;
      }
    };
    sched(); m.timer = setInterval(sched, 25);
  };
  m.stop = () => { m.running = false; clearInterval(m.timer); };
  Sound.onStop(() => m.stop());
  return m;
}

/* YIN 音高检测：返回 { f, clarity } 或 null */
function detectPitch(buf, sr) {
  let rms = 0; for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i]; rms = Math.sqrt(rms / buf.length);
  if (rms < 0.012) return null;
  const half = buf.length >> 1, minTau = Math.floor(sr / 1100), maxTau = Math.min(half - 1, Math.floor(sr / 65));
  const d = new Float32Array(maxTau + 2);
  for (let tau = 1; tau <= maxTau + 1; tau++) { let s = 0; for (let i = 0; i < half; i++) { const x = buf[i] - buf[i + tau]; s += x * x; } d[tau] = s; }
  d[0] = 1; let run = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
  let tau = -1;
  for (let t = Math.max(2, minTau); t <= maxTau; t++) { if (d[t] < 0.15) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; } }
  if (tau < 0) return null;
  const x0 = d[tau - 1], x1 = d[tau], x2 = d[tau + 1];
  const den = 2 * (2 * x1 - x2 - x0); const better = den ? tau + (x2 - x0) / den : tau;
  return { f: sr / better, clarity: 1 - x1, rms };
}

/* 麦克风：打开后持续回调音高；同时录音以便回放 */
async function openMic(onPitch, { record = true } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = Audio2.ac(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
  const buf = new Float32Array(an.fftSize); let raf = 0, alive = true; const hist = [];
  const loop = () => {
    if (!alive) return;
    an.getFloatTimeDomainData(buf);
    const p = detectPitch(buf, ctx.sampleRate);
    if (p && p.clarity > 0.8) { hist.push(p.f); if (hist.length > 5) hist.shift(); const sorted = [...hist].sort((a, b) => a - b); onPitch({ f: sorted[sorted.length >> 1], clarity: p.clarity, rms: p.rms }); }
    else { if (hist.length) hist.shift(); onPitch(null); }
    raf = requestAnimationFrame(loop);
  };
  loop();
  let rec = null, chunks = [], t0 = Date.now();
  if (record && window.MediaRecorder) { const mime = pickRecMime(); rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); rec.ondataavailable = e => e.data.size && chunks.push(e.data); rec.start(500); }
  const mic = {
    close() {
      return new Promise(res => {
        alive = false; cancelAnimationFrame(raf); try { src.disconnect(); } catch (e) {}
        const done = () => { stream.getTracks().forEach(t => t.stop()); res(chunks.length ? { blob: new Blob(chunks, { type: chunks[0].type }), dur: (Date.now() - t0) / 1000 } : null); };
        if (rec && rec.state !== 'inactive') { rec.onstop = done; rec.stop(); } else done();
      });
    }
  };
  return mic;
}
function micErrorText(e) { return e && e.name === 'NotAllowedError' ? '乐知没有麦克风权限。请在浏览器的网站设置里允许「麦克风」。' : '打不开麦克风：' + ((e && (e.message || e.name)) || ''); }

/* 简易钢琴键盘（随心练习用，阶段 5 弹唱空间在此基础上扩展） */
function mountPiano(el, opt = {}) {
  const st = { base: opt.base ?? LS.get('piano.base', 48), octaves: opt.octaves || 2, names: LS.get('piano.names', true), onNote: opt.onNote };
  const draw = () => {
    const keep = st.hl;
    const whites = [], blacks = [];
    for (let m = st.base; m < st.base + 12 * st.octaves + 1; m++) { const pc = m % 12; if ([1, 3, 6, 8, 10].includes(pc)) blacks.push(m); else whites.push(m); }
    const W = 100 / whites.length;
    el.innerHTML = `<div class="kb">${whites.map((m, i) => `<button class="wk" data-m="${m}" style="left:${i * W}%;width:${W}%">${st.names ? `<span>${SOLFA[m % 12]}<br><small>${midiName(m)}</small></span>` : ''}</button>`).join('')}
      ${blacks.map(m => { const wi = whites.indexOf(m - 1); return `<button class="bk" data-m="${m}" style="left:${(wi + 1) * W - W * 0.32}%;width:${W * 0.64}%"></button>`; }).join('')}</div>`;
    el.querySelectorAll('[data-m]').forEach(k => {
      k.onpointerdown = e => { e.preventDefault(); const m = +k.dataset.m; Audio2.note(m, 1.6); k.classList.add('on'); st.onNote && st.onNote(m); };
      const up = () => k.classList.remove('on'); k.onpointerup = up; k.onpointerleave = up; k.onpointercancel = up;
    });
    if (keep && api) api.highlight(keep);
  };
  let api = null;
  draw();
  api = {
    shift(d) { st.base = Math.max(24, Math.min(96 - 12 * st.octaves, st.base + d * 12)); LS.set('piano.base', st.base); draw(); return st.base; },
    center() { st.base = 48; LS.set('piano.base', 48); draw(); },
    toggleNames() { st.names = !st.names; LS.set('piano.names', st.names); draw(); return st.names; },
    highlight(ms) { el.querySelectorAll('.hl').forEach(k => k.classList.remove('hl')); (ms || []).forEach(m => { let x = m; while (x < st.base) x += 12; while (x > st.base + 12 * st.octaves) x -= 12; const k = el.querySelector(`[data-m="${x}"]`); if (k) k.classList.add('hl'); }); st.hl = ms; },
    flash(m) { const k = el.querySelector(`[data-m="${m}"]`); if (k) { k.classList.add('on'); setTimeout(() => k.classList.remove('on'), 400); } },
    setOctaves(n) { if (n === st.octaves) return; st.octaves = n; if (st.base + 12 * n > 96) st.base = 96 - 12 * n; draw(); },
    get octaves() { return st.octaves; },
    get base() { return st.base; }
  };
  return api;
}
