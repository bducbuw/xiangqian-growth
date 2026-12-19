/* 阶段 3：歌曲学习 —— 歌曲分析 · 逐句学习 · 专项练习 · 完整演唱
 * 歌词分句分段、对时间（LRC 自动 / 跟原唱打点）、单句播放与循环、变速、录音（安静 / 伴奏）、回放、保存作品、学习小结 */

function hashStr(t) { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function songLines(s) {
  const out = [];
  (s.lyrics || '').replace(/\r/g, '').trim().split(/\n\s*\n/).forEach((p, pi) => {
    p.split('\n').map(x => x.trim()).filter(Boolean).forEach((t, k) => out.push({ t, p: pi, k, i: out.length }));
  });
  return out;
}
function linesSig(lines) { return lines.length + '.' + hashStr(lines.map(l => l.t).join('\n')); }
/* 从 LRC 原文对出每句开始时间：只按歌词文字匹配，匹配不上的句子留空，不猜 */
function lrcStarts(lrc, lines) {
  if (!lrc || !lines.length) return null;
  const ents = [];
  lrc.replace(/\r/g, '').split('\n').forEach(row => {
    const tags = [...row.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)]; if (!tags.length) return;
    const text = row.replace(/\[[^\]]*\]/g, '').trim(); if (!text) return;
    tags.forEach(m => ents.push({ t: (+m[1]) * 60 + (+m[2]) + (m[3] ? parseFloat('0.' + m[3]) : 0), text }));
  });
  ents.sort((a, b) => a.t - b.t);
  const norm = x => x.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
  let c = 0, hit = 0;
  const st = lines.map(l => { const n = norm(l.t); for (let j = c; j < Math.min(ents.length, c + 8); j++) if (norm(ents[j].text) === n) { c = j + 1; hit++; return ents[j].t; } return null; });
  return hit >= Math.max(1, Math.ceil(lines.length * 0.6)) ? st : null;
}
function pickRecMime() {
  const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const m of c) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

async function renderLearn(v) {
  const { id, q } = parseHash();
  const s = await Songs.get(id);
  if (!s) { v.innerHTML = `<div class="empty"><b>找不到这首歌</b>可能已经删除。</div><a class="btn btn-ghost btn-block" href="#/songs" style="margin-top:14px">回到我的歌曲</a>`; return; }
  { const tb = document.getElementById('topTitle').querySelector('button'); if (tb) tb.textContent = '‹ ' + s.title; }
  const $ = x => document.getElementById(x);
  const lines = songLines(s), N = lines.length, sig = linesSig(lines);
  s.lineState = s.lineState || {}; s.difficulties = s.difficulties || [];

  // 时间对齐
  let T = null;
  if (s.timing && s.timing.sig === sig && Array.isArray(s.timing.starts)) T = s.timing;
  else if (s.lrc && N) { const st = lrcStarts(s.lrc, lines); if (st) { T = s.timing = { sig, src: 'lrc', starts: st, at: nowISO() }; await Songs.save(s); } }
  const timingStale = !T && s.timing && s.timing.sig !== sig;

  // 原唱
  const audioURL = s.audioFileId ? trackURL(await Songs.fileURL(s.audioFileId)) : null;
  const au = audioURL ? Sound.track(new Audio(audioURL)) : null;
  if (au) { au.preload = 'auto'; au.volume = LS.get('learn.vol', 1); }

  const pos = LS.get('learnPos.' + s.id, {});
  let tab = q.get('tab') || pos.tab || (N ? 'line' : 'analysis');
  let cur = Math.min(Math.max(0, +(q.get('line') ?? pos.line ?? 0) || 0), Math.max(0, N - 1));
  let recMode = LS.get('learn.recMode', 'quiet');

  /* ---------- 本次练习 ---------- */
  const sess = { id: uid('rec'), startedAt: nowISO(), sec: 0, lines: new Set(), plays: 0, recs: 0, saved: 0, diffs: 0, lastAct: Date.now(), done: false };
  const actTimer = setInterval(() => { if (!document.hidden && (Date.now() - sess.lastAct < 90000 || P.mode || Rec.r)) sess.sec++; }, 1000);
  const onAct = () => { sess.lastAct = Date.now(); };
  v.addEventListener('pointerdown', onAct);
  let saveH = 0; const saveSoon = () => { clearTimeout(saveH); saveH = setTimeout(() => Songs.save(s), 600); };
  function bump(i, f) { const k = String(i); const st = s.lineState[k] = s.lineState[k] || { plays: 0, takes: 0 }; st[f] = (st[f] || 0) + 1; st.at = nowISO(); sess.lines.add(i); saveSoon(); }
  function markStart() { if (s.status !== 'practicing' && s.status !== 'practiced') { s.status = 'practicing'; saveSoon(); } }
  function markPracticed() { if (s.status !== 'practiced') { s.status = 'practiced'; saveSoon(); toast('已标记为「已练习」'); } }
  async function saveRecord() {
    if (sess.sec < 10 && !sess.recs) return;
    if (sess.sec >= 60 && sess.plays >= 3) markPracticed();
    await DB.put('records', { id: sess.id, kind: 'song', songId: s.id, songTitle: s.title, seconds: sess.sec, lines: [...sess.lines].sort((a, b) => a - b), plays: sess.plays, recs: sess.recs, saved: sess.saved, startedAt: sess.startedAt, createdAt: sess.startedAt, updatedAt: nowISO() });
  }
  function rememberPos() {
    const sub = tab === 'line' && N ? `逐句学习 · 第 ${lines[cur].p + 1} 段第 ${lines[cur].k + 1} 句` : { analysis: '歌曲分析', focus: '专项练习', full: '完整演唱', line: '逐句学习' }[tab];
    LS.set('learnPos.' + s.id, { tab, line: cur });
    LS.set('lastLearn', { type: 'song', id: s.id, title: s.title, sub, line: tab === 'line' && N ? lines[cur].t : '', route: `#/learn/${encodeURIComponent(s.id)}?tab=${tab}&line=${cur}`, at: nowISO() });
  }

  /* ---------- 播放 ---------- */
  const P = { mode: null, i: 0, start: 0, end: 0, loop: LS.get('learn.loop', false), rate: LS.get('learn.rate', 1), raf: 0, onDone: null, onTick: null, paint: null };
  if (au) au.onended = () => { if (P.mode === 'seg' && P.segLoop) { au.currentTime = P.start; au.play().catch(() => {}); return; } const d = P.onDone; stopPlay(); d && d(); };
  function audioReady() { if (!au) { toast('这首歌还没有原唱音频，先在「编辑」里上传'); return false; } return true; }
  function segBounds(i, starts = T && T.starts) {
    if (!starts || starts[i] == null) return null;
    const a = starts[i]; let b = null;
    for (let j = i + 1; j < starts.length; j++) if (starts[j] != null) { b = starts[j]; break; }
    const D = isFinite(au.duration) ? au.duration : Infinity;
    if (b == null) b = Math.min(a + 12, D);
    return [Math.max(0, a - 0.05), Math.max(a + 0.6, b)];
  }
  function tick() {
    cancelAnimationFrame(P.raf);
    const f = () => {
      if (!P.mode) return;
      if (P.mode === 'seg' && au.currentTime >= P.end - 0.03) {
        if (P.segLoop) { au.currentTime = P.start; sess.plays++; bump(P.i, 'plays'); }
        else { const d = P.onDone; stopPlay(); d && d(); return; }
      }
      P.onTick && P.onTick(au.currentTime);
      P.raf = requestAnimationFrame(f);
    };
    P.raf = requestAnimationFrame(f);
  }
  function playSeg(i, opt = {}) {
    if (!audioReady()) return false;
    const bd = segBounds(i, opt.starts); if (!bd) { needAlign(); return false; }
    stopPlay(); stopTake(); markStart();
    P.mode = 'seg'; P.i = i; [P.start, P.end] = bd; P.segLoop = opt.loop ?? P.loop; P.onDone = opt.onDone || null;
    au.playbackRate = P.rate; au.currentTime = P.start;
    au.play().catch(e => { toast('播放失败：' + (e.message || e)); stopPlay(); });
    sess.plays++; bump(i, 'plays'); tick(); P.paint && P.paint();
    return true;
  }
  function playFull(from, onDone) {
    if (!audioReady()) return;
    stopPlay(); stopTake(); markStart();
    P.mode = 'full'; P.onDone = onDone || null; au.playbackRate = P.rate;
    if (from != null) au.currentTime = from;
    au.play().catch(e => { toast('播放失败：' + (e.message || e)); stopPlay(); });
    sess.plays++; tick(); P.paint && P.paint();
  }
  function stopPlay() { cancelAnimationFrame(P.raf); P.mode = null; P.onDone = null; if (au) au.pause(); P.paint && P.paint(); }

  /* ---------- 录音 ---------- */
  const Rec = { r: null, stream: null, chunks: [], t0: 0, mime: '', ac: null, raf: 0, timer: 0, ctx: null, take: null, autoSave: false };
  let takeAudio = null, takeURL = null;
  function stopTake() { if (takeAudio) { takeAudio.pause(); takeAudio = null; } if (takeURL) { URL.revokeObjectURL(takeURL); takeURL = null; } document.querySelectorAll('[data-tplay].on').forEach(b => { b.classList.remove('on'); b.innerHTML = ICON.play; }); const rp = $('takePlay'); if (rp) rp.textContent = '回放'; }
  function playBlob(blob, btn, onEnd) {
    stopPlay(); stopTake();
    takeURL = URL.createObjectURL(blob); takeAudio = Sound.track(new Audio(takeURL));
    takeAudio.onended = () => { stopTake(); onEnd && onEnd(); };
    takeAudio.play().catch(() => { stopTake(); toast('无法播放这段录音'); });
    if (btn) { btn.classList.add('on'); btn.innerHTML = ICON.pause; }
  }
  async function recStart(ctx) {
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('这个浏览器不支持录音'); return; }
    if (Rec.take) { toast('先处理刚才的录音：保存或删除'); return; }
    if (ctx.mode === 'acc' && !audioReady()) return;
    if (ctx.mode === 'acc' && ctx.kind === 'line' && !segBounds(ctx.i)) { needAlign(); return; }
    stopPlay(); stopTake();
    try { Rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) {
      openSheet(`<h3>打不开麦克风</h3><p>${e.name === 'NotAllowedError' ? '乐知没有麦克风权限。请在浏览器的网站设置里允许「麦克风」，再回来点录音。' : esc(e.message || e.name)}</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); return;
    }
    Rec.mime = pickRecMime(); Rec.chunks = []; Rec.ctx = ctx; Rec.autoSave = false;
    const r = Rec.r = new MediaRecorder(Rec.stream, Rec.mime ? { mimeType: Rec.mime } : undefined);
    r.ondataavailable = e => { if (e.data && e.data.size) Rec.chunks.push(e.data); };
    r.onstop = recDone;
    r.start(1000); // 每秒落一段，意外中断时尽量保留
    Rec.t0 = Date.now(); markStart();
    try {
      Rec.ac = new (window.AudioContext || window.webkitAudioContext)();
      const an = Rec.ac.createAnalyser(); an.fftSize = 512; Rec.ac.createMediaStreamSource(Rec.stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const loop = () => { an.getByteTimeDomainData(buf); let x = 0; for (const b of buf) { const y = (b - 128) / 128; x += y * y; } const m = $('recMeter'); if (m) m.style.width = Math.min(100, Math.sqrt(x / buf.length) * 340) + '%'; Rec.raf = requestAnimationFrame(loop); };
      loop();
    } catch (e) {}
    const limit = ctx.kind === 'line' ? 180 : 900;
    Rec.timer = setInterval(() => { const t = (Date.now() - Rec.t0) / 1000; const el = $('recT'); if (el) el.textContent = fmtDur(t); if (t > limit) recStop(); }, 250);
    if (ctx.mode === 'acc') { if (ctx.kind === 'line') playSeg(ctx.i, { loop: false, onDone: () => setTimeout(() => recStop(), 700) }); else playFull(0, () => setTimeout(() => recStop(), 700)); }
    paintRec();
  }
  function recStop(interrupted) { if (!Rec.r || Rec.r.state === 'inactive') return; Rec.r._int = !!interrupted; try { Rec.r.stop(); } catch (e) {} }
  function recDone() {
    clearInterval(Rec.timer); cancelAnimationFrame(Rec.raf);
    if (Rec.stream) Rec.stream.getTracks().forEach(t => t.stop());
    if (Rec.ac) Rec.ac.close().catch(() => {});
    const dur = (Date.now() - Rec.t0) / 1000, int = Rec.r && Rec.r._int; Rec.r = null;
    if (P.mode) stopPlay();
    const blob = new Blob(Rec.chunks, { type: Rec.mime || (Rec.chunks[0] && Rec.chunks[0].type) || 'audio/webm' }); Rec.chunks = [];
    if (!blob.size || dur < 0.8) { Rec.take = null; if (!Rec.autoSave) { toast('录音太短，没有保留'); paintRec(); } return; }
    Rec.take = { blob, dur, mime: blob.type, interrupted: int, ...Rec.ctx };
    sess.recs++; if (dur >= 3) markPracticed(); if (Rec.ctx.kind === 'line') bump(Rec.ctx.i, 'takes');
    if (Rec.autoSave) { saveTake('', true); return; }
    paintRec();
    if (int) openSheet(`<h3>录音被中断了</h3><p>离开乐知或锁屏时录音会停止。前面 ${fmtDur(dur)} 已经保留，可以回放后决定保存还是删除。</p><button class="btn btn-primary btn-block" data-close>知道了</button>`);
  }
  async function saveTake(note, auto) {
    const k = Rec.take; if (!k) return;
    const modeName = k.mode === 'acc' ? '伴奏录音' : '安静录音';
    const w = { id: uid('work'), songId: s.id, songTitle: s.title, kind: k.kind, lineIdx: k.kind === 'line' ? k.i : null, lineText: k.kind === 'line' ? lines[k.i].t : '', mode: k.mode,
      title: (k.kind === 'line' ? `第 ${k.i + 1} 句 · ` : '完整演唱 · ') + modeName + (auto ? '（自动保留）' : ''), note: note || '', dur: k.dur, blob: k.blob, mime: k.mime, interrupted: !!k.interrupted, createdAt: nowISO() };
    try { await DB.put('works', w); } catch (e) { toast('保存失败：' + (e.message || e)); return; }
    Rec.take = null; sess.saved++;
    if (!auto) { toast('已存进「我的作品」'); paintRec(); paintTakes(); }
  }

  /* ---------- 页面骨架 ---------- */
  v.innerHTML = `
    <div class="learn-head"><div style="min-width:0"><h1>${esc(s.title)}</h1><div class="muted">${esc(s.artist || '')}${N ? (s.artist ? ' · ' : '') + `${lines[N - 1].p + 1} 段 ${N} 句` : ''}</div></div>
      <button class="btn btn-soft" id="endBtn" style="min-height:44px;padding:0 16px">结束练习</button></div>
    <div class="seg learn-tabs" id="lTabs">${[['analysis', '歌曲分析'], ['line', '逐句学习'], ['focus', '专项练习'], ['full', '完整演唱']].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div>
    <div id="lBody"></div>`;
  v.querySelectorAll('#lTabs button').forEach(b => b.onclick = () => { if (Rec.r) { toast('先停止录音'); return; } go(b.dataset.t); });
  $('endBtn').onclick = () => summarySheet();

  function go(t, line) {
    stopPlay(); stopTake();
    tab = t; if (line != null) cur = line;
    v.querySelectorAll('#lTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    history.replaceState(null, '', `#/learn/${encodeURIComponent(s.id)}?tab=${tab}&line=${cur}`);
    P.onTick = null; P.paint = null;
    ({ analysis: paintAnalysis, line: paintLine, focus: paintFocus, full: paintFull })[tab]();
    rememberPos();
  }

  /* 共用小部件 */
  const rateHTML = () => `<div class="opt"><span>速度</span><div class="seg small" id="rateSeg">${[0.75, 0.9, 1].map(r => `<button data-r="${r}" class="${P.rate === r ? 'on' : ''}">${r === 1 ? '原速' : r + '×'}</button>`).join('')}</div></div>`;
  const volHTML = () => `<div class="opt"><span>原唱音量</span><input type="range" id="volIn" min="0" max="100" value="${Math.round((au ? au.volume : 1) * 100)}"></div>`;
  function bindRateVol() {
    $('rateSeg')?.querySelectorAll('button').forEach(b => b.onclick = () => { P.rate = +b.dataset.r; LS.set('learn.rate', P.rate); if (au) au.playbackRate = P.rate; $('rateSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
    if ($('volIn')) $('volIn').oninput = e => { if (au) au.volume = e.target.value / 100; LS.set('learn.vol', e.target.value / 100); };
  }
  function recModeHTML() {
    return `<div class="seg small" id="recModeSeg"><button data-m="quiet" class="${recMode === 'quiet' ? 'on' : ''}">安静录音</button><button data-m="acc" class="${recMode === 'acc' ? 'on' : ''}">伴奏录音</button></div>
      <p class="note" id="recModeTip">${recMode === 'acc' ? '边放原唱边录。最好戴耳机，否则手机会把原唱一起录进去。' : '只录你的声音，适合清唱或对着歌词练。'}</p>`;
  }
  function bindRecMode() {
    $('recModeSeg')?.querySelectorAll('button').forEach(b => b.onclick = () => { if (Rec.r) return; recMode = b.dataset.m; LS.set('learn.recMode', recMode); $('recModeSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('recModeTip').textContent = recMode === 'acc' ? '边放原唱边录。最好戴耳机，否则手机会把原唱一起录进去。' : '只录你的声音，适合清唱或对着歌词练。'; });
  }
  /* 录音区：空闲 / 录音中 / 回放确认 */
  function paintRec() {
    const box = $('recBox'); if (!box) return;
    const kind = box.dataset.kind;
    if (Rec.r) {
      box.innerHTML = `<div class="rec-live"><span class="rec-dot"></span><span id="recT" class="rec-time" style="font-size:1.6rem;margin:0">0:00</span></div>
        <div class="meter"><i id="recMeter"></i></div>
        <button class="rec-big on" id="recBtn" aria-label="停止录音"><i></i></button><p class="note" style="text-align:center">${Rec.ctx.mode === 'acc' ? '原唱放完会自动停止' : '唱完点一下停止'}</p>`;
      $('recBtn').onclick = () => recStop();
      return;
    }
    if (Rec.take) {
      const k = Rec.take;
      box.innerHTML = `<div class="take"><b>${k.kind === 'line' ? '第 ' + (k.i + 1) + ' 句' : '完整演唱'} · ${k.mode === 'acc' ? '伴奏录音' : '安静录音'} · ${fmtDur(k.dur)}</b>${k.kind === 'line' && kind === 'line' && k.i !== cur ? '<span class="muted">（不是当前这句）</span>' : ''}
        <input id="takeNote" maxlength="60" placeholder="加个备注（可不填），例如：换气好多了">
        <div class="btn-row"><button class="btn btn-soft" id="takePlay">回放</button><button class="btn btn-primary" id="takeSave">保存</button></div>
        <div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost" id="takeRedo">重录</button><button class="btn btn-ghost" id="takeDel" style="color:var(--danger)">删除</button></div></div>`;
      $('takePlay').onclick = () => { if (takeAudio) { stopTake(); return; } playBlob(k.blob); $('takePlay').textContent = '停止'; };
      $('takeSave').onclick = () => { stopTake(); saveTake($('takeNote').value.trim()); };
      $('takeDel').onclick = () => { stopTake(); Rec.take = null; toast('已删除这段录音'); paintRec(); };
      $('takeRedo').onclick = () => { stopTake(); const c = { ...Rec.take }; Rec.take = null; recStart({ kind: c.kind, i: c.i, mode: recMode }); };
      return;
    }
    box.innerHTML = `<button class="rec-big" id="recBtn" aria-label="开始录音"><i></i></button><p class="note" style="text-align:center">${kind === 'line' ? '点红色按钮，跟着唱这一句' : '点红色按钮，从头唱一遍'}</p>`;
    $('recBtn').onclick = () => recStart(kind === 'line' ? { kind: 'line', i: cur, mode: recMode } : { kind: 'full', mode: recMode });
  }
  /* 作品列表（本句 / 完整演唱） */
  async function paintTakes() {
    const box = $('takeList'); if (!box) return;
    const kind = box.dataset.kind;
    const ws = (await DB.all('works')).filter(w => w.songId === s.id && !w.deleted && (kind === 'line' ? w.kind === 'line' && w.lineIdx === cur : w.kind === 'full')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    box.innerHTML = ws.length ? `<div class="muted" style="margin:14px 0 4px">${kind === 'line' ? '这一句的录音' : '完整演唱录音'} · ${ws.length} 段</div>` + ws.map(w => `<div class="item"><button class="play-round" data-tplay="${w.id}" aria-label="播放">${ICON.play}</button><div class="grow">${esc(w.mode === 'acc' ? '伴奏录音' : w.mode === 'quiet' ? '安静录音' : w.title)} · ${fmtDur(w.dur)}<span class="when">${fmtWhen(w.createdAt)}${w.note ? ' · ' + esc(w.note) : ''}</span></div><button class="mini-btn" data-wnote="${w.id}">备注</button><button class="mini-btn danger" data-wdel="${w.id}">删除</button></div>`).join('') : '';
    box.querySelectorAll('[data-tplay]').forEach(b => b.onclick = () => { if (b.classList.contains('on')) { stopTake(); return; } const w = ws.find(x => x.id === b.dataset.tplay); playBlob(w.blob, b); });
    box.querySelectorAll('[data-wdel]').forEach(b => b.onclick = async () => { if (!confirm('删除这段录音？删除后不能恢复。')) return; stopTake(); await DB.del('works', b.dataset.wdel); paintTakes(); toast('已删除'); });
    box.querySelectorAll('[data-wnote]').forEach(b => b.onclick = () => {
      const w = ws.find(x => x.id === b.dataset.wnote);
      openSheet(`<h3>录音备注</h3><input id="wn" maxlength="60" value="${esc(w.note || '')}" placeholder="例如：高音稳了一点" style="width:100%;min-height:52px;border:1px solid #D9D6E3;border-radius:14px;padding:0 14px"><div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="wnSave">保存</button></div>`, sw => {
        sw.querySelector('#wnSave').onclick = async () => { w.note = sw.querySelector('#wn').value.trim(); await DB.put('works', w); closeSheet(); paintTakes(); toast('已保存备注'); };
      });
    });
  }
  /* 完整播放条 */
  function fullBarHTML() { return `<div class="fbar"><button class="play-round big" id="fpBtn" aria-label="播放">${ICON.play}</button><div style="flex:1;min-width:0"><input type="range" id="fpBar" min="0" max="1000" value="0" style="width:100%"><div class="muted" style="display:flex;justify-content:space-between;font-size:.8rem"><span id="fpCur">0:00</span><span id="fpDur">${au && isFinite(au.duration) ? fmtDur(au.duration) : '--:--'}</span></div></div></div>`; }
  function bindFullBar(onLine) {
    if (!$('fpBtn')) return;
    const setDur = () => { if ($('fpDur') && isFinite(au.duration)) $('fpDur').textContent = fmtDur(au.duration); };
    au.onloadedmetadata = setDur; setDur();
    const upd = t => { if (!$('fpBar')) return; if (isFinite(au.duration)) $('fpBar').value = Math.round(t / au.duration * 1000); $('fpCur').textContent = fmtDur(t); onLine && onLine(t); };
    upd(au.currentTime || 0);
    P.onTick = upd;
    P.paint = () => { const b = $('fpBtn'); if (b) b.innerHTML = P.mode === 'full' ? ICON.pause : ICON.play; };
    $('fpBtn').onclick = () => { if (P.mode === 'full') stopPlay(); else playFull(au.ended ? 0 : au.currentTime); };
    $('fpBar').oninput = e => { if (isFinite(au.duration)) { au.currentTime = e.target.value / 1000 * au.duration; upd(au.currentTime); } };
  }
  const lineAt = t => { if (!T) return -1; let k = -1; T.starts.forEach((x, i) => { if (x != null && x <= t + 0.05) k = i; }); return k; };
  const secName = i => { const sec = (s.sections || []).find(x => i + 1 >= x.start && i + 1 <= x.end); return sec ? sec.name : `第 ${lines[i].p + 1} 段`; };
  const lineDone = i => { const st = s.lineState[String(i)]; return st && (st.takes > 0 || st.plays >= 3); };
  const lineDiff = i => s.difficulties.find(d => d.line === i + 1 && !d.done); // 难点、换气点、方案里的句号都是从 1 开始
  function needAlign() {
    if (!audioReady()) return;
    openSheet(`<h3>先给歌词对上时间</h3><p>单句播放需要知道每一句从原唱的第几秒开始。跟着原唱听一遍，每句开始唱时点一下按钮就行，${N} 句大约就是一首歌的时间。</p>
      <div class="btn-row"><button class="btn btn-ghost" data-close>以后再说</button><button class="btn btn-primary" id="goAlign">开始对齐</button></div>`, w => { w.querySelector('#goAlign').onclick = () => alignSheet(); });
  }

  /* ---------- 1 歌曲分析（先听懂歌曲） ---------- */
  function paintAnalysis() {
    const a = s.aiAnalysis, p = s.aiPlan;
    const paraN = N ? lines[N - 1].p + 1 : 0;
    const paraRows = [];
    for (let pi = 0; pi < paraN; pi++) { const ls = lines.filter(l => l.p === pi); const d = ls.filter(l => lineDone(l.i)).length; paraRows.push(`<button class="row" data-goline="${ls[0].i}"><div class="grow"><div class="t">${esc(secName(ls[0].i))}</div><div class="d">${esc(ls[0].t)}…</div><div class="bar" style="margin-top:6px"><i style="width:${d / ls.length * 100}%"></i></div></div><span class="muted" style="flex:none">${d}/${ls.length}</span></button>`); }
    $('lBody').innerHTML = `
      <div class="card"><h3 class="ct">先听懂这首歌</h3>
        ${au ? `<p class="muted" style="margin:0 0 10px">完整听一两遍，留意情绪、换气的位置和最高的地方。</p>${fullBarHTML()}<div class="lyric-now" id="anNow"></div>${rateHTML()}` : `<p class="muted">还没有原唱音频。</p><a class="btn btn-soft" href="#/song-edit/${encodeURIComponent(s.id)}?focus=audio">上传原唱</a>`}
      </div>
      ${a ? `<div class="card"><h3 class="ct">AI 歌曲分析</h3>
        ${[a.basic.key && '调性 ' + a.basic.key, a.basic.tempo && '速度 ' + a.basic.tempo, a.basic.time_signature && a.basic.time_signature + ' 拍', a.basic.range && '音域 ' + a.basic.range].filter(Boolean).map(x => `<span class="chip">${esc(x)}</span>`).join(' ')}
        ${a.emotion ? `<p style="margin:10px 0 0"><b>情绪：</b>${esc(a.emotion)}</p>` : ''}
        ${a.keyPoints.length ? `<div class="muted" style="margin-top:12px">学习重点</div><ul class="tight">${a.keyPoints.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${a.tips.length ? `<div class="muted" style="margin-top:8px">听歌时留意</div><ul class="tight">${a.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${a.uncertain && a.uncertain.length ? `<p class="note">AI 不确定：${a.uncertain.map(esc).join('；')}</p>` : ''}</div>`
        : `<div class="card"><h3 class="ct">AI 歌曲分析</h3><p class="muted" style="margin:0 0 12px">让 AI 帮你看看这首歌的重点、难点和段落。</p><a class="btn btn-soft" href="#/ai-new/song_analysis?song=${encodeURIComponent(s.id)}">分析这首歌</a></div>`}
      ${p && p.steps.some(x => x.state !== 'never') ? (() => { const st = p.steps.filter(x => x.state !== 'never'), dn = st.filter(x => x.done).length; return `<div class="card"><h3 class="ct">学习方案 <span class="muted">已完成 ${dn}/${st.length} 步</span></h3><div class="bar"><i style="width:${dn / st.length * 100}%"></i></div><p class="muted" style="margin:8px 0 12px">方案会在「逐句学习」里一步一步提醒你，练到相关句子时也会提示。</p><button class="btn btn-soft" id="toPlan">去逐句学习</button></div>`; })() : ''}
      ${paraN ? `<div class="sec-title"><h2>段落进度</h2><span class="muted" style="font-size:.85rem">点段落开始逐句练</span></div><div class="list">${paraRows.join('')}</div>` : ''}`;
    if (au) { bindFullBar(t => { const k = lineAt(t); const el = $('anNow'); if (el) el.textContent = k >= 0 ? lines[k].t : ''; }); bindRateVol(); }
    v.querySelectorAll('[data-goline]').forEach(b => b.onclick = () => go('line', +b.dataset.goline));
    if ($('toPlan')) $('toPlan').onclick = () => go('line');
  }

  /* ---------- 2 逐句学习 ---------- */
  function paintLine() {
    if (!N) {
      $('lBody').innerHTML = `<div class="empty" style="margin-top:12px"><b>这首歌还没有歌词</b>逐句学习要先有歌词。可以粘贴歌词，或让 AI 帮你整理。</div><a class="btn btn-primary btn-block" style="margin-top:14px" href="#/song-edit/${encodeURIComponent(s.id)}?focus=lyrics">去补歌词</a>`;
      return;
    }
    const L = lines[cur], prev = lines[cur - 1], next = lines[cur + 1];
    const sec = (s.sections || []).find(x => cur + 1 >= x.start && cur + 1 <= x.end);
    const d = lineDiff(cur);
    const tips = [sec && sec.feature ? `<li><b>${esc(sec.name)}：</b>${esc(sec.feature)}</li>` : '', ...(s.breaths || []).filter(x => x.line === cur + 1).map(x => `<li><b>换气：</b>${esc(x.position)}${x.way ? '（' + esc(x.way) + '）' : ''}${x.tip ? '，' + esc(x.tip) : ''}</li>`), ...s.difficulties.filter(x => x.line === cur + 1 && x.tip).map(x => `<li><b>难点：</b>${esc(x.tip)}</li>`)].filter(Boolean);
    // 学习方案：当前这一步 + 这句相关的提醒
    const steps = s.aiPlan ? s.aiPlan.steps.filter(x => x.state !== 'never') : [];
    const stepNo = x => steps.indexOf(x) + 1;
    const curStep = steps.find(x => !x.done && x.state !== 'later');
    const remind = steps.find(x => !x.done && x !== curStep && (x.lines || []).includes(cur + 1) && x.lines.length <= 12);
    const curHere = curStep && (curStep.lines || []).includes(cur + 1);
    // 逐句讲解
    const G = s.lineGuide && s.lineGuide.sig === sig ? s.lineGuide : null;
    const g = G && G.items[cur + 1];
    const planHTML = !steps.length ? '' : curStep ? `<div class="card plan-bar">
        <div class="pb-top"><span class="chip practicing">学习方案 · 第 ${stepNo(curStep)} / ${steps.length} 步</span><button class="mini-btn" id="planAll">全部步骤</button></div>
        <b>${esc(curStep.title)}</b>${curStep.minutes ? `<span class="muted"> · 约 ${curStep.minutes} 分钟</span>` : ''}
        <p class="pb-how" id="pbHow">${curStep.lines && curStep.lines.length ? `<span class="muted">第 ${fmtLines(curStep.lines)} 句 · </span>` : ''}${esc(curStep.how)}</p>
        <div class="btn-row" style="margin-top:6px">${curStep.lines && curStep.lines.length && curStep.lines[0] <= N && !curHere ? `<button class="btn btn-soft" id="pbGo">练这几句</button>` : /听懂/.test(curStep.stage || '') && au ? '<button class="btn btn-soft" id="pbListen">去完整听</button>' : ''}<button class="btn btn-ghost" id="pbDone">完成这一步</button></div>
      </div>` : `<div class="card plan-bar"><div class="pb-top"><span class="chip practiced">学习方案已全部完成</span><button class="mini-btn" id="planAll">全部步骤</button></div><p class="muted" style="margin:6px 0 0">可以去「完整演唱」从头唱一遍，录下来听听。</p></div>`;
    $('lBody').innerHTML = `${planHTML}
      <div class="card stage">
        <div class="stage-top"><span>${esc(secName(cur))} · 第 ${cur + 1} / ${N} 句${d ? ' · <span style="color:#A0722C">难点</span>' : ''}</span><button class="mini-btn" id="pickLine">选句</button></div>
        <div class="ls prev">${prev ? esc(prev.t) : '　'}</div>
        <div class="ls cur">${esc(L.t)}</div>
        <div class="ls next">${next ? esc(next.t) : '（最后一句）'}</div>
        ${curHere ? `<div class="remind">正在练方案第 ${stepNo(curStep)} 步：${esc(curStep.title)}</div>` : remind ? `<div class="remind">提醒：这句在方案第 ${stepNo(remind)} 步「${esc(remind.title)}」里 —— ${esc(remind.how)}</div>` : ''}
        <div class="btn-row"><button class="btn btn-ghost" id="prevLine" ${cur ? '' : 'disabled'}>‹ 上一句</button><button class="btn btn-ghost" id="nextLine" ${next ? '' : 'disabled'}>下一句 ›</button></div>
      </div>
      <div class="card guide">
        <h3 class="ct">这句怎么唱 ${g && g.level ? `<span class="chip">${esc(g.level)}</span>` : ''}</h3>
        ${g ? `<p class="g-how">${esc(g.how)}${g.uncertain ? ' <span class="chip" style="background:#FBF1DC;color:#A0722C">AI 不确定</span>' : ''}</p>
          ${g.breath ? `<div class="g-row"><span>换气</span>${esc(g.breath)}</div>` : ''}${g.focus ? `<div class="g-row"><span>注意</span>${esc(g.focus)}</div>` : ''}${g.pronounce ? `<div class="g-row"><span>发音</span>${esc(g.pronounce)}</div>` : ''}`
        : G ? '<p class="muted" style="margin:0">AI 的讲解里没有这一句，可以单独问问 AI。</p>'
        : `<p class="muted" style="margin:0">${s.lineGuide ? '歌词改过了，原来的讲解对不上了，可以重新生成。' : '让 AI 一次讲解整首歌：每句怎么唱、在哪换气、哪个字要注意。'}</p>`}
        <div class="btn-row">${G ? '' : `<a class="btn btn-soft" href="#/ai-new/line_guide?song=${encodeURIComponent(s.id)}">AI 逐句讲解</a>`}<a class="btn btn-ghost" href="#/ai-new/qa?song=${encodeURIComponent(s.id)}&line=${cur + 1}">问 AI 这句</a></div>
      </div>
      <div class="card"><h3 class="ct">听</h3>
        ${!au ? `<p class="muted" style="margin:0 0 10px">还没有原唱音频，上传后可以单句听、跟唱。</p><a class="btn btn-soft" href="#/song-edit/${encodeURIComponent(s.id)}?focus=audio">上传原唱</a>`
        : !T ? `<p class="muted" style="margin:0 0 10px">${timingStale ? '歌词改过了，原来对好的时间不能用了，需要重新对一遍。' : '单句播放需要先给每句对上时间：跟着原唱听一遍，每句开始时点一下。'}</p><div class="btn-row" style="margin-top:0"><button class="btn btn-primary" id="alignBtn">开始对齐</button><button class="btn btn-ghost" id="pianoBtn">钢琴示范</button></div>`
        : `<div class="btn-row" style="margin-top:0"><button class="btn btn-primary" id="playLine">${ICON.play.replace('<svg', '<svg class="bi"')} 听原唱</button><button class="btn btn-ghost" id="pianoBtn">钢琴示范</button></div>
          <div class="opt"><span>单句循环</span><button class="switch ${P.loop ? 'on' : ''}" id="loopSw" aria-label="单句循环"><i></i></button></div>
          ${rateHTML()}${volHTML()}
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${T.starts[cur] == null ? '<span class="note" style="margin:0">这一句还没对上时间。</span>' : ''}<button class="mini-btn" id="nudgeBtn">这句时间不准？</button><button class="mini-btn" id="alignBtn">重新对齐</button></div>`}
      </div>
      <div class="card" id="recCard"><h3 class="ct">跟唱录音</h3>${recModeHTML()}<div id="recBox" data-kind="line"></div><div id="takeList" data-kind="line"></div></div>
      <div class="card">
        <details class="tips"${tips.length ? '' : ''}><summary>学习提示${tips.length ? `（${tips.length}）` : ''}</summary>${tips.length ? `<ul class="tight">${tips.join('')}</ul>` : '<p class="muted" style="margin:8px 0 0">这句还没有提示。可以在 AI 乐知生成学习方案，或者自己写笔记。</p>'}</details>
        <div class="btn-row"><button class="btn btn-ghost" id="diffBtn">${d ? '已记为难点' : '记为难点'}</button><button class="btn btn-ghost" id="lnNoteBtn">写笔记</button></div>
        <div id="lnNotes"></div>
      </div>`;
    $('pickLine').onclick = pickLineSheet;
    if ($('planAll')) $('planAll').onclick = planSheet;
    if ($('pbGo')) $('pbGo').onclick = () => go('line', curStep.lines[0] - 1);
    if ($('pbListen')) $('pbListen').onclick = () => go('analysis');
    if ($('pbDone')) $('pbDone').onclick = async () => { curStep.done = true; curStep.doneAt = nowISO(); if (curStep.state === 'new') curStep.state = 'adopted'; await Songs.save(s); toast('完成一步，真不错'); go('line'); };
    if ($('pbHow')) $('pbHow').onclick = () => $('pbHow').classList.toggle('open');
    $('prevLine').onclick = () => { if (Rec.r) return toast('先停止录音'); go('line', cur - 1); };
    $('nextLine').onclick = () => { if (Rec.r) return toast('先停止录音'); go('line', cur + 1); };
    if ($('alignBtn')) $('alignBtn').onclick = alignSheet;
    if ($('pianoBtn')) $('pianoBtn').onclick = () => openSheet(`<h3>钢琴示范</h3><p>钢琴示范要用到这首歌人工确认过的旋律音符，乐知不会凭空生成。这部分和虚拟钢琴一起在弹唱空间阶段开放，现在可以先听原唱。</p><button class="btn btn-primary btn-block" data-close>知道了</button>`);
    if ($('playLine')) {
      P.paint = () => { const b = $('playLine'); if (b) b.innerHTML = (P.mode === 'seg' ? ICON.pause.replace('<svg', '<svg class="bi"') + ' 停止' : ICON.play.replace('<svg', '<svg class="bi"') + ' 听原唱'); };
      $('playLine').onclick = () => { if (P.mode === 'seg') stopPlay(); else playSeg(cur); };
      $('loopSw').onclick = () => { P.loop = !P.loop; if (P.mode === 'seg' && !Rec.r) P.segLoop = P.loop; LS.set('learn.loop', P.loop); $('loopSw').classList.toggle('on', P.loop); toast(P.loop ? '单句循环：开' : '单句循环：关'); };
      $('nudgeBtn').onclick = nudgeSheet;
      bindRateVol();
    }
    bindRecMode(); paintRec(); paintTakes(); paintLineNotes();
    $('diffBtn').onclick = async () => {
      if (lineDiff(cur)) { toast('这句已经在难点清单里了'); return; }
      s.difficulties.push({ id: uid('d'), text: `第 ${cur + 1} 句「${L.t}」`, line: cur + 1, done: false, source: 'line', createdAt: nowISO() });
      sess.diffs++; await Songs.save(s); toast('已加入难点清单'); go('line');
    };
    $('lnNoteBtn').onclick = () => {
      openSheet(`<h3>第 ${cur + 1} 句的笔记</h3><p class="muted">「${esc(L.t)}」</p><textarea id="lnTx" style="width:100%;min-height:150px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;line-height:1.7" placeholder="例如：「深」字后面换气"></textarea><div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="lnSave">保存</button></div>`, w => {
        w.querySelector('#lnSave').onclick = async () => { const t = w.querySelector('#lnTx').value.trim(); if (!t) { toast('笔记还是空的'); return; } await DB.put('notes', { id: uid('note'), songId: s.id, lineIdx: cur, lineText: L.t, text: t, createdAt: nowISO(), updatedAt: nowISO() }); closeSheet(); toast('笔记已保存'); paintLineNotes(); };
        setTimeout(() => w.querySelector('#lnTx').focus(), 200);
      });
    };
  }
  function planSheet() {
    const steps = s.aiPlan.steps.filter(x => x.state !== 'never');
    openSheet(`<h3>学习方案</h3>${s.aiPlan.summary ? `<p>${esc(s.aiPlan.summary)}</p>` : ''}
      ${steps.map((x, k) => `<div class="item" style="${x.state === 'later' ? 'opacity:.55' : ''}"><button class="check ${x.done ? 'on' : ''}" data-sd="${x.id}" aria-label="完成">${x.done ? '✓' : ''}</button><div class="grow"><b>${k + 1}. ${esc(x.title)}</b>${x.state === 'later' ? ' <span class="chip">暂不采用</span>' : ''}<span class="when">${x.lines && x.lines.length ? '第 ' + fmtLines(x.lines) + ' 句 · ' : ''}${x.minutes ? x.minutes + ' 分钟 · ' : ''}${esc(x.how)}</span></div>${x.lines && x.lines.length && x.lines[0] <= N ? `<button class="mini-btn" data-sg="${x.lines[0] - 1}">去练</button>` : ''}</div>`).join('')}
      <p class="note">勾选表示这一步练完了。修改或不再推荐某一步，可以在歌曲详情里调整。</p>
      <button class="btn btn-ghost btn-block" data-close style="margin-top:10px">关闭</button>`, w => {
      w.querySelectorAll('[data-sd]').forEach(b => b.onclick = async () => { const x = s.aiPlan.steps.find(y => y.id === b.dataset.sd); x.done = !x.done; await Songs.save(s); b.classList.toggle('on', x.done); b.textContent = x.done ? '✓' : ''; });
      w.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => { closeSheet(); go('line', +b.dataset.sg); });
      window._onSheetClose = () => setTimeout(() => { if (tab === 'line') go('line'); }, 0);
    });
  }
  async function paintLineNotes() {
    const box = $('lnNotes'); if (!box) return;
    const ns = (await DB.all('notes')).filter(x => x.songId === s.id && x.lineIdx === cur && !x.deleted);
    box.innerHTML = ns.map(x => `<div class="item"><div class="grow">${esc(x.text)}<span class="when">${fmtWhen(x.updatedAt || x.createdAt)}</span></div></div>`).join('');
  }
  function pickLineSheet() {
    let html = '', lastP = -1;
    lines.forEach(l => {
      if (l.p !== lastP) { html += `<div class="muted" style="margin:12px 0 4px">${esc(secName(l.i))}</div>`; lastP = l.p; }
      html += `<button class="pick ${l.i === cur ? 'on' : ''}" data-i="${l.i}"><span class="n">${l.i + 1}</span><span class="grow">${esc(l.t)}</span>${lineDiff(l.i) ? '<span class="chip" style="background:#FBF1DC;color:#A0722C">难点</span>' : ''}${lineDone(l.i) ? '<span class="ok">✓</span>' : ''}</button>`;
    });
    openSheet(`<h3>选一句来练</h3><p class="note" style="margin:0">✓ 表示练过（录过音或听过 3 遍以上）</p>${html}`, w => {
      w.querySelectorAll('.pick').forEach(b => b.onclick = () => { closeSheet(); go('line', +b.dataset.i); });
      setTimeout(() => { const on = w.querySelector('.pick.on'); on && on.scrollIntoView({ block: 'center' }); }, 60);
    });
  }

  /* 对齐：跟着原唱，每句开始时点一下 */
  function alignSheet() {
    if (!audioReady()) return;
    stopPlay();
    const st = T ? [...T.starts] : new Array(N).fill(null);
    let k = st.findIndex(x => x == null); if (k < 0) k = 0;
    if (k === 0) st.fill(null);
    const RT = 0.2; // 点按反应时间补偿
    openSheet(`<h3>给歌词对上时间</h3><p>点「开始」播放原唱。听到每一句<b>刚开始唱</b>时，点一下大按钮。点错了点「撤销」。</p>
      <div class="al-box"><small id="alInfo"></small><div id="alLine" class="al-line"></div><small id="alNext" class="muted"></small></div>
      <button class="al-tap" id="alTap">开始</button>
      <div class="btn-row"><button class="btn btn-ghost" id="alUndo">撤销一句</button><button class="btn btn-ghost" id="alRestart">从头再来</button></div>
      <div class="btn-row"><button class="btn btn-ghost" id="alCancel">取消</button><button class="btn btn-primary" id="alSave">保存</button></div>`, w => {
      const q = x => w.querySelector(x);
      const paint = () => {
        q('#alInfo').textContent = k < N ? `下一句：第 ${k + 1} / ${N} 句` : `全部 ${N} 句都对好了`;
        q('#alLine').textContent = k < N ? lines[k].t : '可以保存了';
        q('#alNext').textContent = k + 1 < N ? '再下一句：' + lines[k + 1].t : '';
        q('#alTap').textContent = P.mode !== 'full' ? (k > 0 && k < N ? '继续' : k >= N ? '完成' : '开始') : '这一句开始了';
        q('#alTap').classList.toggle('on', P.mode === 'full');
      };
      P.paint = paint;
      q('#alTap').onclick = () => {
        if (k >= N) { q('#alSave').click(); return; }
        if (P.mode !== 'full') { const from = k > 0 && st[k - 1] != null ? Math.max(0, st[k - 1] - 0.5) : 0; playFull(from, paint); return; }
        const t = Math.max(0, au.currentTime - RT * P.rate);
        if (k > 0 && st[k - 1] != null && t <= st[k - 1] + 0.2) return;
        st[k] = +t.toFixed(2); k++;
        if (k >= N) stopPlay();
        paint();
      };
      q('#alUndo').onclick = () => { if (!k) return; k--; st[k] = null; const back = k > 0 && st[k - 1] != null ? st[k - 1] : 0; au.currentTime = Math.max(0, back - 0.3); paint(); };
      q('#alRestart').onclick = () => { st.fill(null); k = 0; au.currentTime = 0; paint(); };
      const end = () => { stopPlay(); P.paint = null; };
      window._onSheetClose = end;
      q('#alCancel').onclick = () => { closeSheet(); go(tab); };
      q('#alSave').onclick = async () => {
        if (!st.some(x => x != null)) { toast('还没有点任何一句'); return; }
        T = s.timing = { sig, src: 'tap', starts: st.slice(), at: nowISO() }; await Songs.save(s);
        closeSheet(); toast(k >= N ? '时间对好了，可以单句播放了' : `已保存前 ${k} 句，剩下的下次接着对`); go(tab);
      };
      paint();
    });
  }
  function nudgeSheet() {
    const st = [...T.starts]; if (st[cur] == null) { alignSheet(); return; }
    openSheet(`<h3>微调第 ${cur + 1} 句的开始时间</h3><p class="muted">「${esc(lines[cur].t)}」</p>
      <div class="rec-time" id="nuT" style="text-align:center">${st[cur].toFixed(1)} 秒</div>
      <div class="nudge">${[-0.5, -0.1, 0.1, 0.5].map(d => `<button class="btn btn-ghost" data-d="${d}">${d > 0 ? '+' : ''}${d}</button>`).join('')}</div>
      <p class="note">往前调（负数）会更早开始，往后调（正数）会更晚开始。</p>
      <div class="btn-row"><button class="btn btn-soft" id="nuPlay">试听</button><button class="btn btn-primary" id="nuSave">保存</button></div>`, w => {
      w.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { st[cur] = Math.max(cur > 0 && st[cur - 1] != null ? st[cur - 1] + 0.2 : 0, +(st[cur] + +b.dataset.d).toFixed(2)); w.querySelector('#nuT').textContent = st[cur].toFixed(1) + ' 秒'; });
      w.querySelector('#nuPlay').onclick = () => playSeg(cur, { starts: st, loop: false });
      window._onSheetClose = () => stopPlay();
      w.querySelector('#nuSave').onclick = async () => { T.starts = st; s.timing = T; await Songs.save(s); closeSheet(); toast('已保存'); go('line'); };
    });
  }

  /* ---------- 3 专项练习 ---------- */
  function paintFocus() {
    const ds = s.difficulties.filter(d => !d.done);
    const steps = s.aiPlan ? s.aiPlan.steps.filter(x => x.state !== 'never' && /专项/.test(x.stage || '')) : [];
    const weak = lines.filter(l => (s.lineState[String(l.i)] || {}).plays >= 4 && !((s.lineState[String(l.i)] || {}).takes > 0)).slice(0, 5);
    $('lBody').innerHTML = `
      <div class="card"><h3 class="ct">难点清单 <span class="muted">${ds.length} 个待解决</span></h3>
        ${ds.length ? ds.map(d => `<div class="item"><button class="check" data-done="${d.id}" aria-label="标记解决"></button><div class="grow">${esc(d.text)}${d.tip ? `<span class="when">提示：${esc(d.tip)}</span>` : ''}</div>${d.line >= 1 && d.line <= N ? `<button class="mini-btn" data-loop="${d.line - 1}">循环练</button>` : ''}</div>`).join('') : '<p class="muted" style="margin:0">还没有难点。逐句学习时觉得哪句难，点「记为难点」就会出现在这里。</p>'}
        <div class="add-line"><input id="fdIn" maxlength="80" placeholder="记一个难点，例如：副歌高音"><button class="btn btn-soft" id="fdAdd" style="min-height:50px;padding:0 18px">添加</button></div>
      </div>
      ${steps.length ? `<div class="card"><h3 class="ct">学习方案里的专项练习</h3>${steps.map(x => `<div class="item"><div class="grow"><b>${esc(x.title)}</b><span class="when">${x.minutes ? x.minutes + ' 分钟 · ' : ''}${esc(x.how)}</span></div>${x.lines && x.lines.length && x.lines[0] <= N ? `<button class="mini-btn" data-loop="${x.lines[0] - 1}">去练</button>` : ''}</div>`).join('')}</div>` : ''}
      ${weak.length ? `<div class="card"><h3 class="ct">听了很多遍、还没录过的句子</h3>${weak.map(l => `<div class="item"><div class="grow">第 ${l.i + 1} 句 · ${esc(l.t)}</div><button class="mini-btn" data-goline="${l.i}">去录</button></div>`).join('')}</div>` : ''}
      <div class="card"><h3 class="ct">AI 针对性指导</h3><p class="muted" style="margin:0 0 12px">把你遇到的问题（例如「高音发紧」「气不够」）问 AI，乐知会带上这首歌的资料和你的难点。</p>
        <a class="btn btn-soft" href="#/ai-new/qa?song=${encodeURIComponent(s.id)}">问 AI</a>${s.aiPlan ? '' : ` <a class="btn btn-ghost" href="#/ai-new/study_plan?song=${encodeURIComponent(s.id)}" style="margin-left:6px">生成学习方案</a>`}</div>`;
    v.querySelectorAll('[data-loop]').forEach(b => b.onclick = () => { P.loop = true; LS.set('learn.loop', true); go('line', +b.dataset.loop); toast('已打开单句循环'); });
    v.querySelectorAll('[data-goline]').forEach(b => b.onclick = () => go('line', +b.dataset.goline));
    v.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => { const d = s.difficulties.find(x => x.id === b.dataset.done); d.done = true; await Songs.save(s); toast('太好了，标记为已解决'); go('focus'); });
    const add = async () => { const t = $('fdIn').value.trim(); if (!t) return; s.difficulties.push({ id: uid('d'), text: t, done: false, createdAt: nowISO() }); sess.diffs++; await Songs.save(s); go('focus'); };
    $('fdAdd').onclick = add; $('fdIn').onkeydown = e => { if (e.key === 'Enter') add(); };
  }

  /* ---------- 4 完整演唱 ---------- */
  function paintFull() {
    $('lBody').innerHTML = `
      ${au ? `<div class="card">${fullBarHTML()}${rateHTML()}${volHTML()}</div>` : `<div class="empty" style="margin-top:12px"><b>还没有原唱音频</b>没有原唱也可以用安静录音，从头唱一遍。</div>`}
      ${N ? `<div class="card full-lyrics" id="flBox">${lines.map(l => `${l.k === 0 && l.i ? '<div class="gap"></div>' : ''}<div class="fl" data-i="${l.i}">${esc(l.t)}</div>`).join('')}${T ? '' : `<p class="note">${au ? '对好时间后，播放时歌词会跟着走。' : ''}</p>`}</div>` : ''}
      <div class="card"><h3 class="ct">录下完整演唱</h3>${recModeHTML()}<div id="recBox" data-kind="full"></div><div id="takeList" data-kind="full"></div></div>`;
    let lastK = -2;
    if (au) {
      bindFullBar(t => {
        const k = lineAt(t); if (k === lastK) return; lastK = k;
        v.querySelectorAll('.fl.on').forEach(x => x.classList.remove('on'));
        const el = v.querySelector(`.fl[data-i="${k}"]`); if (el) { el.classList.add('on'); if (P.mode) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      });
      bindRateVol();
      if (T) v.querySelectorAll('.fl').forEach(el => el.onclick = () => { const t = T.starts[+el.dataset.i]; if (t != null && !Rec.r) playFull(t); });
    }
    bindRecMode(); paintRec(); paintTakes();
  }

  /* ---------- 学习小结 ---------- */
  function summarySheet() {
    if (Rec.r) { toast('先停止录音'); return; }
    stopPlay(); stopTake();
    const ls = [...sess.lines].sort((a, b) => a - b);
    const nextLine = lines.find(l => !lineDone(l.i));
    const open = s.difficulties.filter(d => !d.done).length;
    const done = lines.filter(l => lineDone(l.i)).length;
    openSheet(`<h3>这次练习的小结</h3>
      <div class="sum-grid"><div><b>${fmtDur(sess.sec)}</b><small>练习时长</small></div><div><b>${ls.length}</b><small>练了几句</small></div><div><b>${sess.recs}</b><small>录了几遍</small></div><div><b>${sess.saved}</b><small>保存作品</small></div></div>
      <p style="margin-top:14px">${ls.length ? `这次练了第 ${ls.slice(0, 12).map(i => i + 1).join('、')}${ls.length > 12 ? ' 等' : ''} 句。` : '这次还没有练具体的句子。'}${N ? `整首歌 ${N} 句里，已经练过 ${done} 句。` : ''}</p>
      <p>${nextLine ? `下次可以从第 ${nextLine.i + 1} 句「${esc(nextLine.t)}」继续。` : N ? '每一句都练过了，可以试试完整演唱。' : ''}${open ? ` 难点清单还有 ${open} 个待解决。` : ''}</p>
      ${Rec.take ? '<p style="color:#A0722C">刚才的录音还没处理，结束时会自动保留到「我的作品」。</p>' : ''}
      <textarea id="sumNote" style="width:100%;min-height:90px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;line-height:1.7" placeholder="写一句这次的感受（可不填），会存进歌曲笔记"></textarea>
      <div class="btn-row"><button class="btn btn-ghost" data-close>继续练</button><button class="btn btn-primary" id="sumDone">完成</button></div>`, w => {
      w.querySelector('#sumDone').onclick = async () => {
        const t = w.querySelector('#sumNote').value.trim();
        if (t) await DB.put('notes', { id: uid('note'), songId: s.id, text: t, fromSession: sess.id, createdAt: nowISO(), updatedAt: nowISO() });
        if (Rec.take) await saveTake('', true);
        await saveRecord(); sess.done = true;
        clearTimeout(saveH); await Songs.save(s);
        closeSheet(); toast('练习记录已保存'); location.hash = '#/song/' + encodeURIComponent(s.id);
      };
    });
  }

  /* ---------- 离开页面 ---------- */
  const unsub = Sound.onStop(() => { if (Rec.r) recStop(true); stopTake(); if (P.mode) { cancelAnimationFrame(P.raf); P.mode = null; P.paint && P.paint(); } });
  const onHide = () => { if (document.hidden) saveRecord(); };
  document.addEventListener('visibilitychange', onHide);
  window._leave = () => {
    clearInterval(actTimer); unsub(); document.removeEventListener('visibilitychange', onHide);
    if (Rec.r) { Rec.autoSave = true; recStop(true); } else if (Rec.take) saveTake('', true);
    stopPlay(); stopTake();
    if (!sess.done) saveRecord();
    clearTimeout(saveH); Songs.save(s);
  };

  go(tab);
}
