/* 阶段 4：随心练习 —— 听音练习 · 标准音模唱 · 节奏练习 · 钢琴自由探索（不用先加歌、不计分） */
const PRACTICES = {
  ear: { name: '听音练习', desc: '听两个音，分辨哪个高', icon: 'practice' },
  pitch: { name: '标准音模唱', desc: '听一个音，唱出来，看看准不准', icon: 'mic' },
  rhythm: { name: '节奏练习', desc: '跟着节拍器点，看看早了还是晚了', icon: 'breath' },
  piano: { name: '钢琴自由探索', desc: '随手弹一弹，认识音的高低', icon: 'piano' }
};

/* 练习时长记录：进入开始计时，离开时存进学习记录 */
function trackSession(kind, ref, title) {
  const s = { id: uid('rec'), startedAt: nowISO(), sec: 0, last: Date.now(), count: 0 };
  const act = () => { s.last = Date.now(); };
  document.addEventListener('pointerdown', act);
  const tm = setInterval(() => { if (!document.hidden && Date.now() - s.last < 90000) s.sec++; }, 1000);
  const save = async () => { if (s.sec < 15) return; await DB.put('records', { id: s.id, kind, ref, title, seconds: s.sec, count: s.count, startedAt: s.startedAt, createdAt: s.startedAt, updatedAt: nowISO() }); };
  const onHide = () => { if (document.hidden) save(); };
  document.addEventListener('visibilitychange', onHide);
  s.end = () => { clearInterval(tm); document.removeEventListener('pointerdown', act); document.removeEventListener('visibilitychange', onHide); save(); };
  return s;
}

async function renderPractice(v) {
  const { id } = parseHash();
  if (id && PRACTICES[id]) return ({ ear: practiceEar, pitch: practicePitch, rhythm: practiceRhythm, piano: practicePiano })[id](v);
  const recs = (await DB.all('records')).filter(r => r.kind === 'practice');
  const lastOf = k => recs.filter(r => r.ref === k).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  v.innerHTML = `<div class="hello"><h1>随心练习</h1><p>不用准备，进来就练。练多久都行，不计分。</p></div>
    <div class="list">${Object.entries(PRACTICES).map(([k, p]) => { const l = lastOf(k); return `<a class="row" href="#/practice/${k}" style="min-height:84px"><span class="ic olive" style="flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center">${ICON[p.icon].replace('<svg', '<svg style="width:26px;height:26px;fill:none;stroke:var(--olive-d);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"')}</span><div class="grow"><div class="t">${p.name}</div><div class="d" style="white-space:normal">${p.desc}${l ? ' · 上次 ' + fmtWhen(l.createdAt) : ''}</div></div><span class="chev">›</span></a>`; }).join('')}</div>
    <p class="note" style="margin-top:14px">戴蓝牙耳机时声音会有一点延迟，节奏练习建议用手机外放或有线耳机。</p>`;
}
function setTitle(t) { const tb = document.getElementById('topTitle').querySelector('button'); if (tb) tb.textContent = '‹ ' + t; }
function remember(k) { LS.set('lastLearn', { type: 'practice', id: k, title: PRACTICES[k].name, sub: PRACTICES[k].desc, route: '#/practice/' + k, at: nowISO() }); }

/* ---------- 听音练习 ---------- */
function practiceEar(v) {
  setTitle('听音练习'); remember('ear');
  const S = trackSession('practice', 'ear', '听音练习');
  let level = LS.get('ear.level', 1), q = null, answered = false;
  const LV = { 1: [4, 7], 2: [2, 3], 3: [1, 1] };
  v.innerHTML = `<div class="hello"><h1>听音练习</h1><p>先听两个音，再选第二个音比第一个高、低，还是一样高。</p></div>
    <div class="card"><div class="opt" style="margin-top:0"><span>难度</span><div class="seg small" id="lvSeg">${[[1, '容易'], [2, '中等'], [3, '细一点']].map(([k, n]) => `<button data-l="${k}" class="${level === k ? 'on' : ''}">${n}</button>`).join('')}</div></div></div>
    <div class="card ear" style="margin-top:12px;text-align:center">
      <div class="ear-dots"><span id="d1">1</span><span id="d2">2</span></div>
      <button class="btn btn-primary btn-block" id="earPlay">听题</button>
      <div class="ear-ans"><button class="btn btn-ghost" data-a="up">第二个高</button><button class="btn btn-ghost" data-a="same">一样高</button><button class="btn btn-ghost" data-a="down">第二个低</button></div>
      <div id="earMsg" class="ear-msg"></div>
      <button class="btn btn-soft btn-block" id="earNext" hidden>下一题</button>
    </div>
    <p class="note">已练 <b id="earN">0</b> 题。答错没关系，多听几遍耳朵会越来越灵。</p>`;
  const $ = x => document.getElementById(x);
  const newQ = () => {
    const [a, b] = LV[level]; const base = 52 + Math.floor(Math.random() * 14);
    const r = Math.random(); const step = a + Math.floor(Math.random() * (b - a + 1));
    q = r < 0.15 ? { m1: base, m2: base, a: 'same' } : r < 0.575 ? { m1: base, m2: base + step, a: 'up' } : { m1: base + step, m2: base, a: 'down' };
    answered = false; $('earMsg').textContent = ''; $('earNext').hidden = true;
    v.querySelectorAll('[data-a]').forEach(b => { b.className = 'btn btn-ghost'; b.disabled = false; });
  };
  const play = () => { if (!q) newQ(); Audio2.note(q.m1, 0.9, { sustain: true }); $('d1').classList.add('on'); setTimeout(() => { $('d1').classList.remove('on'); if (!document.getElementById('d2')) return; Audio2.note(q.m2, 0.9, { sustain: true }); $('d2').classList.add('on'); setTimeout(() => $('d2') && $('d2').classList.remove('on'), 900); }, 1100); $('earPlay').textContent = '再听一遍'; };
  $('earPlay').onclick = play;
  v.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    if (!q) { toast('先点「听题」'); return; } if (answered) return; answered = true; S.count++; $('earN').textContent = S.count;
    const ok = b.dataset.a === q.a; b.className = 'btn ' + (ok ? 'btn-primary' : 'btn-danger');
    if (!ok) v.querySelector(`[data-a="${q.a}"]`).className = 'btn btn-soft';
    const diff = Math.abs(q.m2 - q.m1);
    $('earMsg').textContent = (ok ? '对了！' : '再听听看。') + (q.a === 'same' ? '两个音一样高。' : `第二个音${q.a === 'up' ? '高' : '低'}了 ${diff} 个半音（${midiName(q.m1)} → ${midiName(q.m2)}）。`);
    $('earNext').hidden = false;
  });
  $('earNext').onclick = () => { newQ(); play(); };
  $('lvSeg').querySelectorAll('button').forEach(b => b.onclick = () => { level = +b.dataset.l; LS.set('ear.level', level); $('lvSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); q = null; newQ(); $('earPlay').textContent = '听题'; });
  newQ(); q = null;
  window._leave = () => S.end();
}

/* ---------- 标准音模唱 ---------- */
function practicePitch(v) {
  setTitle('标准音模唱'); remember('pitch');
  const S = trackSession('practice', 'pitch', '标准音模唱');
  const voice = LS.get('pitch.voice', 'low');
  let target = LS.get('pitch.target', voice === 'low' ? 48 : 57), mic = null, take = null, inTune = 0, lastT = 0, heard = 0, frames = 0, best = 0;
  const range = () => (LS.get('pitch.voice', 'low') === 'low' ? [40, 60] : [52, 72]);
  v.innerHTML = `<div class="hello"><h1>标准音模唱</h1><p>先听标准音，再用「啊——」或「嗯——」把它唱出来，保持 3 秒左右。</p></div>
    <div class="card">
      <div class="opt" style="margin-top:0"><span>我的声音</span><div class="seg small" id="vSeg"><button data-v="low" class="${voice === 'low' ? 'on' : ''}">偏低</button><button data-v="high" class="${voice === 'high' ? 'on' : ''}">偏高</button></div></div>
      <div class="opt"><span>要唱的音</span><div style="display:flex;align-items:center;gap:8px"><button class="mini-btn" id="tDown">低一点</button><b id="tName" style="min-width:74px;text-align:center;font-size:1.1rem;white-space:nowrap"></b><button class="mini-btn" id="tUp">高一点</button></div></div>
    </div>
    <div class="card" style="margin-top:12px;text-align:center">
      <div class="tuner"><div class="tn-scale"><span>低</span><span>准</span><span>高</span></div><div class="tn-track"><i class="tn-zone"></i><b class="tn-needle" id="needle"></b></div></div>
      <div class="tn-read" id="pRead">点「听标准音」，再点「开始唱」</div>
      <div class="tn-sub muted" id="pSub">&nbsp;</div>
      <div class="btn-row"><button class="btn btn-soft" id="pRef">听标准音</button><button class="btn btn-primary" id="pSing">开始唱</button></div>
      <div id="pTake"></div>
    </div>
    <p class="note">「偏低」多为男声，「偏高」多为女声，选唱起来舒服的就行。音准检测只是参考：手机麦克风、周围噪音都会影响结果，听不清时乐知会直接告诉你，不会乱给结论。</p>`;
  const $ = x => document.getElementById(x);
  const paintT = () => { $('tName').textContent = midiName(target) + (SOLFA[target % 12] ? ' ' + SOLFA[target % 12] : ''); LS.set('pitch.target', target); };
  paintT();
  const clampT = () => { const [a, b] = range(); target = Math.max(a, Math.min(b, target)); paintT(); };
  $('tDown').onclick = () => { target--; clampT(); Audio2.note(target, 1); };
  $('tUp').onclick = () => { target++; clampT(); Audio2.note(target, 1); };
  $('vSeg').querySelectorAll('button').forEach(b => b.onclick = () => { LS.set('pitch.voice', b.dataset.v); $('vSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); target = b.dataset.v === 'low' ? 48 : 57; paintT(); });
  $('pRef').onclick = () => Audio2.note(target, 2, { sustain: true });
  const setNeedle = c => { $('needle').style.left = (50 + Math.max(-50, Math.min(50, c))) + '%'; $('needle').classList.toggle('ok', Math.abs(c) <= 25); };
  const onPitch = p => {
    frames++;
    if (!p) { $('pSub').textContent = frames - heard > 40 && !heard ? '还没听到声音，靠近手机一点唱' : ' '; inTune = 0; return; }
    heard++;
    const m = freqMidi(p.f); let diff = m - target; let oct = 0;
    while (diff > 6) { diff -= 12; oct++; } while (diff < -6) { diff += 12; oct--; }
    const cents = Math.round(diff * 100); setNeedle(cents / 2);
    const word = Math.abs(cents) <= 25 ? '准' : Math.abs(cents) <= 60 ? (cents > 0 ? '稍高' : '稍低') : (cents > 0 ? '偏高' : '偏低');
    $('pRead').textContent = word + (Math.abs(cents) > 25 ? `（${Math.abs(cents) >= 100 ? (Math.abs(cents) / 100).toFixed(1) + ' 个半音' : Math.abs(cents) + ' 音分'}）` : '');
    $('pRead').className = 'tn-read ' + (Math.abs(cents) <= 25 ? 'ok' : '');
    const now = performance.now();
    if (Math.abs(cents) <= 25) { inTune += lastT ? now - lastT : 0; best = Math.max(best, inTune); } else inTune = 0;
    lastT = now;
    $('pSub').textContent = `你唱的是 ${midiName(m)}${oct ? '（差了一个八度，音名是对的，没关系）' : ''}${inTune > 800 ? ' · 稳住了 ' + (inTune / 1000).toFixed(1) + ' 秒' : ''}`;
  };
  const stopSing = async () => {
    if (!mic) return; const m = mic; mic = null; take = await m.close();
    $('pSing').textContent = '开始唱'; $('pSing').className = 'btn btn-primary';
    const reliable = heard > 15 && heard / Math.max(1, frames) > 0.25;
    $('pRead').textContent = !reliable ? '这次没听清' : best >= 1000 ? `很好，准的音稳住了 ${(best / 1000).toFixed(1)} 秒` : '唱到了，再试着稳住一点';
    $('pRead').className = 'tn-read' + (reliable && best >= 1000 ? ' ok' : '');
    $('pSub').textContent = !reliable ? '可能声音太小或周围太吵。可以听听录音，自己对比标准音。' : '可以回放录音，和标准音对比听。';
    S.count++;
    $('pTake').innerHTML = take ? `<div class="btn-row"><button class="btn btn-ghost" id="pPlayT">回放我的声音</button><button class="btn btn-ghost" id="pRefT">再听标准音</button></div>` : '';
    if (take) {
      let a = null;
      $('pPlayT').onclick = () => { if (a) { a.pause(); a = null; $('pPlayT').textContent = '回放我的声音'; return; } Sound.stopAll(); a = Sound.track(new Audio(trackURL(URL.createObjectURL(take.blob)))); a.onended = () => { a = null; $('pPlayT') && ($('pPlayT').textContent = '回放我的声音'); }; a.play(); $('pPlayT').textContent = '停止'; };
      $('pRefT').onclick = () => Audio2.note(target, 2, { sustain: true });
    }
  };
  $('pSing').onclick = async () => {
    if (mic) return stopSing();
    Sound.stopAll(); heard = 0; frames = 0; best = 0; inTune = 0; lastT = 0; $('pTake').innerHTML = '';
    try { mic = await openMic(onPitch); } catch (e) { openSheet(`<h3>打不开麦克风</h3><p>${esc(micErrorText(e))}</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); return; }
    $('pSing').textContent = '停止'; $('pSing').className = 'btn btn-danger'; $('pRead').textContent = '唱吧…'; $('pRead').className = 'tn-read';
  };
  const unsub = Sound.onStop(() => { if (mic) stopSing(); });
  window._leave = () => { unsub(); if (mic) mic.close(); S.end(); };
}

/* ---------- 节奏练习 ---------- */
function practiceRhythm(v) {
  setTitle('节奏练习'); remember('rhythm');
  const S = trackSession('practice', 'rhythm', '节奏练习');
  const met = Metronome((b) => { const dots = v.querySelectorAll('.beat-dots i'); dots.forEach((d, i) => d.classList.toggle('on', i === b)); });
  met.bpm = LS.get('rhythm.bpm', 72); met.beats = LS.get('rhythm.beats', 4);
  const taps = [];
  v.innerHTML = `<div class="hello"><h1>节奏练习</h1><p>打开节拍器，跟着「嗒」声点下面的大按钮。重拍声音更高。</p></div>
    <div class="card">
      <div class="opt" style="margin-top:0"><span>速度</span><div style="display:flex;align-items:center;gap:8px"><button class="mini-btn" id="bDown">慢</button><b id="bpmV" style="min-width:86px;text-align:center"></b><button class="mini-btn" id="bUp">快</button></div></div>
      <div class="opt"><span>每小节</span><div class="seg small" id="beatSeg">${[2, 3, 4].map(n => `<button data-b="${n}" class="${met.beats === n ? 'on' : ''}">${n} 拍</button>`).join('')}</div></div>
      <div class="beat-dots" id="dots"></div>
      <button class="btn btn-primary btn-block" id="metBtn" style="margin-top:12px">开始节拍器</button>
    </div>
    <button class="tap-pad" id="tap">跟着拍子点这里</button>
    <div class="card" style="margin-top:12px"><div class="tap-line" id="tapLine"><i class="mid"></i></div><div class="tn-read" id="tapRead" style="font-size:1.05rem">节拍器开着时点按钮</div><p class="note" style="text-align:center;margin-top:4px">点在中线附近就是跟上了；左边是早了，右边是晚了。</p></div>`;
  const $ = x => document.getElementById(x);
  const paint = () => { $('bpmV').textContent = met.bpm + ' 拍/分'; $('dots').innerHTML = Array.from({ length: met.beats }, (_, i) => `<i class="${i === 0 ? 'acc' : ''}"></i>`).join(''); };
  paint();
  const setBpm = d => { met.bpm = Math.max(40, Math.min(160, met.bpm + d)); LS.set('rhythm.bpm', met.bpm); paint(); };
  $('bDown').onclick = () => setBpm(-4); $('bUp').onclick = () => setBpm(4);
  $('beatSeg').querySelectorAll('button').forEach(b => b.onclick = () => { met.beats = +b.dataset.b; LS.set('rhythm.beats', met.beats); $('beatSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); paint(); });
  $('metBtn').onclick = () => { if (met.running) { met.stop(); $('metBtn').textContent = '开始节拍器'; v.querySelectorAll('.beat-dots i').forEach(d => d.classList.remove('on')); } else { met.start(); $('metBtn').textContent = '停止'; } };
  $('tap').onpointerdown = e => {
    e.preventDefault(); $('tap').classList.add('on'); setTimeout(() => $('tap').classList.remove('on'), 120);
    if (!met.running) { $('tapRead').textContent = '先点「开始节拍器」'; return; }
    const ctx = Audio2.ac(); const t = ctx.currentTime - Math.min(0.25, ctx.outputLatency || ctx.baseLatency || 0);
    const near = [...met.times, met.next].reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, met.next);
    const ms = Math.round((t - near) * 1000); S.count++;
    taps.push(ms); if (taps.length > 8) taps.shift();
    const span = 60000 / met.bpm / 2;
    $('tapLine').innerHTML = '<i class="mid"></i>' + taps.map((x, i) => `<b style="left:${50 + Math.max(-48, Math.min(48, x / span * 48))}%;opacity:${0.25 + 0.75 * (i + 1) / taps.length}"></b>`).join('');
    $('tapRead').textContent = Math.abs(ms) <= 50 ? '跟上了' : ms < 0 ? `早了 ${-ms} 毫秒` : `晚了 ${ms} 毫秒`;
    $('tapRead').className = 'tn-read' + (Math.abs(ms) <= 50 ? ' ok' : '');
  };
  window._leave = () => { met.stop(); S.end(); };
}

/* ---------- 钢琴自由探索 ---------- */
function practicePiano(v) {
  setTitle('钢琴自由探索'); remember('piano');
  const S = trackSession('practice', 'piano', '钢琴自由探索');
  v.innerHTML = `<div class="hello"><h1>钢琴自由探索</h1><p>随手弹一弹。白键从左到右越来越高，do re mi 就在这里。</p></div>
    <div class="piano-wrap" id="pianoBox"></div>
    <div class="btn-row three"><button class="btn btn-ghost" id="oDown" style="padding:0 6px">‹ 低八度</button><button class="btn btn-ghost" id="oC" style="padding:0 6px">中央 C</button><button class="btn btn-ghost" id="oUp" style="padding:0 6px">高八度 ›</button></div>
    <div class="card" style="margin-top:12px">
      <div class="opt" style="margin-top:0"><span>音色</span><div class="seg small" id="toneSeg"><button data-t="soft" class="${LS.get('pianoTone', 'soft') === 'soft' ? 'on' : ''}">柔和</button><button data-t="bright" class="${LS.get('pianoTone', 'soft') === 'bright' ? 'on' : ''}">清亮</button></div></div>
      <div class="opt"><span>显示音名</span><button class="switch ${LS.get('piano.names', true) ? 'on' : ''}" id="nameSw"><i></i></button></div>
      <div class="opt"><span>试试弹这个</span><button class="mini-btn" id="demoScale">do re mi 音阶</button></div>
      <p class="note" id="lastNote">&nbsp;</p>
    </div>
    <p class="note">更完整的钢琴、和弦和节拍器在弹唱空间（阶段 5）。</p>`;
  const $ = x => document.getElementById(x);
  const pn = mountPiano($('pianoBox'), { onNote: m => { S.count++; $('lastNote').textContent = '刚才弹的是 ' + midiName(m) + (SOLFA[m % 12] ? '（' + SOLFA[m % 12] + '）' : ''); } });
  $('oDown').onclick = () => pn.shift(-1); $('oUp').onclick = () => pn.shift(1); $('oC').onclick = () => pn.center();
  $('nameSw').onclick = () => $('nameSw').classList.toggle('on', pn.toggleNames());
  $('toneSeg').querySelectorAll('button').forEach(b => b.onclick = () => { LS.set('pianoTone', b.dataset.t); $('toneSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); Audio2.note(60, 1); });
  $('demoScale').onclick = () => { const c = pn.base; const sc = [0, 2, 4, 5, 7, 9, 11, 12]; const ctx = Audio2.ac(); sc.forEach((d, i) => { Audio2.note(c + d, 0.6, { at: ctx.currentTime + i * 0.45 }); setTimeout(() => pn.flash(c + d), i * 450); }); };
  window._leave = () => S.end();
}
