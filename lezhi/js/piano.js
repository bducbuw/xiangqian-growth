/* 阶段 5：弹唱空间 —— 虚拟钢琴 · 歌曲和弦（一键弹 / 自动伴奏）· 节拍器 · 独立音量 · 弹唱录音 */
const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOLFA_ALL = ['do', '#do', 're', '#re', 'mi', 'fa', '#fa', 'sol', '#sol', 'la', '#la', 'si'];

async function renderPiano(v) {
  const { q } = parseHash();
  if (q.get('free')) LS.del('piano.song');
  const songs = (await Songs.all()).filter(s => s.chords && chordTokens(s.chords).length);
  let song = q.get('song') ? await Songs.get(q.get('song')) : null;
  if (!song && LS.get('piano.song')) { const x = await Songs.get(LS.get('piano.song')); if (x && x.chords) song = x; }
  const sheet = song ? parseChordSheet(song.chords) : [];
  const steps = []; sheet.forEach((sec, si) => sec.rows.forEach((r, ri) => r.chords.forEach((c, ci) => { const pc = parseChord(c); if (pc) steps.push({ c, pc, lyric: r.lyric, sec: sec.name, si, ri, first: ci === 0 }); })));
  if (song) LS.set('piano.song', song.id);
  LS.set('lastLearn', { type: 'piano', id: song ? song.id : '', title: song ? '《' + song.title + '》弹唱' : '弹唱空间', sub: song ? '跟着和弦弹唱' : '虚拟钢琴 · 和弦 · 节拍器', route: song ? '#/piano?song=' + encodeURIComponent(song.id) : '#/piano', at: nowISO() });
  const S = trackSession('piano', song ? song.id : 'free', song ? song.title : '弹唱空间');
  let cur = Math.min(LS.get('piano.pos.' + (song ? song.id : ''), 0), Math.max(0, steps.length - 1));
  let key = LS.get('piano.key', 0), freeChord = null;
  const hasSong = !!(song && steps.length);

  v.innerHTML = `
    <div class="hello" style="margin-bottom:10px"><h1>弹唱空间</h1>
      <button class="song-chip" id="pickSong">${song ? `《${esc(song.title)}》的和弦 · 换一首` : songs.length ? '选一首有和弦的歌' : '先给歌曲补上和弦，就能跟着弹'}</button></div>
    ${song && !steps.length ? `<div class="card" style="margin-bottom:12px"><p class="muted" style="margin:0">这首歌的和弦里没有认出标准写法（如 C、Am、G7）。可以在编辑页用「让 AI 帮你整理和弦」。</p></div>` : ''}
    <div class="piano-wrap" id="pianoBox"></div>
    <div class="btn-row three"><button class="btn btn-ghost" id="oDown">‹ 低八度</button><button class="btn btn-ghost" id="oC">中央 C</button><button class="btn btn-ghost" id="oUp">高八度 ›</button></div>

    <div class="card chord-card" style="margin-top:12px">
      ${hasSong ? `
        <div class="cc-top"><span class="muted" id="ccSec"></span><span class="muted" id="ccPos"></span></div>
        <div class="cc-now"><b id="ccName"></b><small id="ccNotes"></small></div>
        <div class="cc-lyric" id="ccLyric"></div>
        <div class="cc-next muted" id="ccNext"></div>
        <div class="btn-row three"><button class="btn btn-ghost" id="ccPrev">‹ 上一个</button><button class="btn btn-primary" id="ccPlay">弹和弦</button><button class="btn btn-ghost" id="ccNextBtn">下一个 ›</button></div>
        <details class="tips" style="margin-top:12px"><summary>全部和弦</summary><div id="ccAll"></div></details>`
      : `<h3 class="ct">常用和弦 <select id="keySel" class="key-sel">${KEY_NAMES.map((k, i) => `<option value="${i}" ${i === key ? 'selected' : ''}>${k} 调</option>`).join('')}</select></h3><div class="chord-grid" id="chordGrid"></div><p class="note">点一下就弹，琴键上会标出这个和弦的音。</p>`}
    </div>

    <div class="card" style="margin-top:12px"><h3 class="ct">伴奏与节拍器</h3>
      <div class="opt" style="margin-top:0"><span>速度</span><div style="display:flex;align-items:center;gap:8px"><button class="mini-btn" id="bDown">慢</button><b id="bpmV" style="min-width:86px;text-align:center"></b><button class="mini-btn" id="bUp">快</button></div></div>
      <div class="opt"><span>每小节</span><div class="seg small" id="beatSeg">${[2, 3, 4].map(n => `<button data-b="${n}">${n} 拍</button>`).join('')}</div></div>
      <div class="opt col"><span>伴奏方式</span><div class="seg small" id="patSeg"><button data-p="block">柱式</button><button data-p="arp">分解</button><button data-p="pulse">律动</button><button data-p="none">只要节拍</button></div></div>
      ${hasSong ? `<div class="opt col"><span>每个和弦</span><div class="seg small" id="perSeg"><button data-n="1">1 小节</button><button data-n="0.5">半小节</button><button data-n="2">2 小节</button></div></div>` : ''}
      <div class="opt"><span>节拍器声音</span><button class="switch" id="clickSw"><i></i></button></div>
      <div class="beat-dots" id="dots"></div>
      <button class="btn btn-primary btn-block" id="accBtn" style="margin-top:12px">开始</button>
      <p class="note">${hasSong ? '开始后会按顺序自动换和弦，你跟着唱就行。' : '会一直弹当前选中的和弦。'}</p>
    </div>

    <div class="card" style="margin-top:12px"><h3 class="ct">音量</h3>
      <div class="opt" style="margin-top:0"><span>钢琴</span><input type="range" id="volP" min="0" max="100" value="${Math.round(LS.get('vol.piano', 1) * 100)}"></div>
      <div class="opt"><span>节拍器</span><input type="range" id="volC" min="0" max="100" value="${Math.round(LS.get('vol.click', 1) * 100)}"></div>
      <div class="opt"><span>音色</span><div class="seg small" id="toneSeg"><button data-t="soft">柔和</button><button data-t="bright">清亮</button></div></div>
      <div class="opt"><span>显示音名</span><button class="switch ${LS.get('piano.names', true) ? 'on' : ''}" id="nameSw"><i></i></button></div>
    </div>

    <div class="card" style="margin-top:12px"><h3 class="ct">弹唱录音</h3>
      <div class="opt" style="margin-top:0"><span>同时录我的声音</span><button class="switch ${LS.get('piano.recMic', true) ? 'on' : ''}" id="micSw"><i></i></button></div>
      <p class="note" style="margin-top:6px">钢琴声直接录进去，很干净；打开后会再加上麦克风里你的歌声。</p>
      <div id="pRec"></div><div id="pWorks"></div>
    </div>`;
  const $ = x => document.getElementById(x);

  // 钢琴
  const pn = mountPiano($('pianoBox'), { onNote: () => { S.count++; } });
  $('oDown').onclick = () => pn.shift(-1); $('oUp').onclick = () => pn.shift(1); $('oC').onclick = () => pn.center();
  $('nameSw').onclick = () => $('nameSw').classList.toggle('on', pn.toggleNames());
  const segOn = (id, attr, val) => $(id) && $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset[attr] === String(val)));
  segOn('toneSeg', 't', LS.get('pianoTone', 'soft'));
  $('toneSeg').querySelectorAll('button').forEach(b => b.onclick = () => { LS.set('pianoTone', b.dataset.t); segOn('toneSeg', 't', b.dataset.t); Audio2.note(60, 1); });
  $('volP').oninput = e => Audio2.setVol('piano', e.target.value / 100);
  $('volC').oninput = e => Audio2.setVol('click', e.target.value / 100);

  const playChord = (pc, at, dur = 1.6, vol = 1) => { Audio2.note(pc.bass, dur, { at, vol: vol * 0.9 }); pc.notes.forEach(m => Audio2.note(m, dur, { at, vol: vol * 0.7 })); };
  const noteNames = pc => pc.pcs.map(p => SOLFA_ALL[p]).join(' ');

  // 和弦：歌曲顺序
  function paintStep() {
    if (!hasSong) return;
    const st = steps[cur], nx = steps[cur + 1];
    $('ccSec').textContent = st.sec || ''; $('ccPos').textContent = `${cur + 1} / ${steps.length}`;
    $('ccName').textContent = st.c; $('ccNotes').textContent = noteNames(st.pc);
    $('ccLyric').textContent = st.lyric || ' ';
    $('ccNext').textContent = nx ? '下一个：' + nx.c + (nx.sec !== st.sec && nx.sec ? '（' + nx.sec + '）' : '') : '已经是最后一个';
    pn.highlight([st.pc.bass, ...st.pc.notes]);
    v.querySelectorAll('.cchip').forEach(c => c.classList.toggle('on', +c.dataset.i === cur));
    LS.set('piano.pos.' + song.id, cur);
  }
  if (hasSong) {
    let html = '', lastS = -1;
    steps.forEach((st, i) => { if (st.si !== lastS) { html += `${lastS >= 0 ? '</div>' : ''}<div class="muted" style="margin:10px 0 4px">${esc(st.sec || '段落 ' + (st.si + 1))}</div><div class="cchips">`; lastS = st.si; } html += `<button class="cchip" data-i="${i}">${esc(st.c)}</button>`; });
    $('ccAll').innerHTML = html + '</div>';
    $('ccAll').querySelectorAll('.cchip').forEach(b => b.onclick = () => { cur = +b.dataset.i; paintStep(); playChord(steps[cur].pc); });
    $('ccPrev').onclick = () => { if (cur > 0) { cur--; paintStep(); if (!acc.running) playChord(steps[cur].pc); } };
    $('ccNextBtn').onclick = () => { if (cur < steps.length - 1) { cur++; paintStep(); if (!acc.running) playChord(steps[cur].pc); } };
    $('ccPlay').onclick = () => { playChord(steps[cur].pc); S.count++; };
    paintStep();
  } else {
    const DIA = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [7, '7'], [2, 'm7'], [5, 'maj7']];
    const paintGrid = () => {
      $('chordGrid').innerHTML = DIA.map(([d, qq]) => { const n = KEY_NAMES[(key + d) % 12] + qq; return `<button class="cbtn ${freeChord && freeChord.name === n ? 'on' : ''}" data-c="${n}"><b>${n}</b><small>${noteNames(parseChord(n))}</small></button>`; }).join('');
      $('chordGrid').querySelectorAll('.cbtn').forEach(b => b.onclick = () => { freeChord = parseChord(b.dataset.c); playChord(freeChord); pn.highlight([freeChord.bass, ...freeChord.notes]); S.count++; paintGrid(); });
    };
    $('keySel').onchange = e => { key = +e.target.value; LS.set('piano.key', key); freeChord = null; pn.highlight([]); paintGrid(); };
    paintGrid();
  }

  // 伴奏 + 节拍器
  const acc = Metronome(b => { v.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('on', i === b)); });
  acc.bpm = LS.get('piano.bpm', 72); acc.beats = LS.get('piano.beats', 4); acc.clickOn = LS.get('piano.click', true);
  let pat = LS.get('piano.pat', 'block'), per = LS.get('piano.per', 1), inChord = 0;
  const paintAcc = () => { $('bpmV').textContent = acc.bpm + ' 拍/分'; $('dots').innerHTML = Array.from({ length: acc.beats }, (_, i) => `<i class="${i === 0 ? 'acc' : ''}"></i>`).join(''); segOn('beatSeg', 'b', acc.beats); segOn('patSeg', 'p', pat); segOn('perSeg', 'n', per); $('clickSw').classList.toggle('on', acc.clickOn); };
  paintAcc();
  $('bDown').onclick = () => { acc.bpm = Math.max(40, acc.bpm - 4); LS.set('piano.bpm', acc.bpm); paintAcc(); };
  $('bUp').onclick = () => { acc.bpm = Math.min(160, acc.bpm + 4); LS.set('piano.bpm', acc.bpm); paintAcc(); };
  $('beatSeg').querySelectorAll('button').forEach(b => b.onclick = () => { acc.beats = +b.dataset.b; LS.set('piano.beats', acc.beats); paintAcc(); });
  $('patSeg').querySelectorAll('button').forEach(b => b.onclick = () => { pat = b.dataset.p; LS.set('piano.pat', pat); paintAcc(); });
  if ($('perSeg')) $('perSeg').querySelectorAll('button').forEach(b => b.onclick = () => { per = +b.dataset.n; LS.set('piano.per', per); paintAcc(); });
  $('clickSw').onclick = () => { acc.clickOn = !acc.clickOn; LS.set('piano.click', acc.clickOn); paintAcc(); };
  acc.onSchedule = (b, at) => {
    const beatLen = 60 / acc.bpm, perBeats = Math.max(1, Math.round(per * acc.beats));
    if (hasSong) {
      if (inChord >= perBeats) { inChord = 0; if (cur < steps.length - 1) { cur++; setTimeout(paintStep, Math.max(0, (at - Audio2.ac().currentTime) * 1000)); } else { setTimeout(() => stopAcc('弹完了'), Math.max(0, (at - Audio2.ac().currentTime) * 1000)); return; } }
    }
    const pc = hasSong ? steps[cur].pc : freeChord;
    const k = inChord; inChord++;
    if (!pc || pat === 'none') return;
    if (pat === 'block') { if (k % acc.beats === 0) playChord(pc, at, beatLen * Math.min(perBeats, acc.beats) * 0.95); else if (acc.beats === 4 && k % 4 === 2) pc.notes.forEach(m => Audio2.note(m, beatLen * 1.8, { at, vol: .45 })); }
    if (pat === 'arp') { const seq = [pc.bass, ...pc.notes, ...pc.notes.slice(1, -1).reverse()]; const i0 = (k * 2) % seq.length; Audio2.note(seq[i0], beatLen * 1.2, { at, vol: .7 }); Audio2.note(seq[(i0 + 1) % seq.length], beatLen * 1.2, { at: at + beatLen / 2, vol: .6 }); }
    if (pat === 'pulse') { if (k % acc.beats === 0) Audio2.note(pc.bass, beatLen * 0.9, { at, vol: .9 }); else pc.notes.forEach(m => Audio2.note(m, beatLen * 0.45, { at, vol: .5 })); }
  };
  function stopAcc(msg) { acc.stop(); $('accBtn') && ($('accBtn').textContent = '开始'); v.querySelectorAll('#dots i').forEach(d => d.classList.remove('on')); if (msg) toast(msg); }
  $('accBtn').onclick = () => {
    if (acc.running) return stopAcc();
    if (!hasSong && !freeChord && pat !== 'none') { toast('先点一个和弦'); return; }
    Mini.stop(); inChord = 0; if (hasSong && cur >= steps.length - 1) { cur = 0; paintStep(); }
    acc.start(); $('accBtn').textContent = '停止'; S.count++;
  };

  // 弹唱录音：钢琴声从内部直接录（干净），可选再混入麦克风
  const R = { rec: null, chunks: [], t0: 0, mic: null, micSrc: null, dest: null, take: null, timer: 0 };
  async function recStart() {
    if (!window.MediaRecorder) { toast('这个浏览器不支持录音'); return; }
    const ctx = Audio2.ac(); R.dest = ctx.createMediaStreamDestination(); Audio2.bus('piano').connect(R.dest);
    if (LS.get('piano.recMic', true)) {
      try { R.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); R.micSrc = ctx.createMediaStreamSource(R.mic); R.micSrc.connect(R.dest); }
      catch (e) { openSheet(`<h3>打不开麦克风</h3><p>${esc(micErrorText(e))}</p><p>可以关掉「同时录我的声音」，只录钢琴。</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); try { Audio2.bus('piano').disconnect(R.dest); } catch (x) {} return; }
    }
    const mime = pickRecMime(); R.chunks = [];
    R.rec = new MediaRecorder(R.dest.stream, mime ? { mimeType: mime } : undefined);
    R.rec.ondataavailable = e => e.data.size && R.chunks.push(e.data);
    R.rec.onstop = recDone; R.rec.start(1000); R.t0 = Date.now();
    R.timer = setInterval(() => { const el = $('prT'); if (el) el.textContent = fmtDur((Date.now() - R.t0) / 1000); if (Date.now() - R.t0 > 900000) recStop(); }, 250);
    paintRec();
  }
  function recStop(int) { if (R.rec && R.rec.state !== 'inactive') { R.rec._int = !!int; R.rec.stop(); } }
  function recDone() {
    clearInterval(R.timer);
    try { Audio2.bus('piano').disconnect(R.dest); } catch (e) {}
    if (R.micSrc) try { R.micSrc.disconnect(); } catch (e) {}
    if (R.mic) R.mic.getTracks().forEach(t => t.stop());
    const dur = (Date.now() - R.t0) / 1000, int = R.rec._int; R.rec = null; R.mic = null; R.micSrc = null;
    const blob = new Blob(R.chunks, { type: R.chunks[0] ? R.chunks[0].type : 'audio/webm' });
    if (!blob.size || dur < 1) { R.take = null; toast('录音太短，没有保留'); paintRec(); return; }
    R.take = { blob, dur, mic: LS.get('piano.recMic', true) };
    if (R.autoSave) { saveTake(true); return; }
    paintRec(); if (int) toast('录音中断了，已保留前面 ' + fmtDur(dur));
  }
  async function saveTake(auto, note) {
    const k = R.take; if (!k) return;
    await DB.put('works', { id: uid('work'), kind: 'piano', songId: song ? song.id : null, songTitle: song ? song.title : '', title: (song ? '弹唱' : '钢琴') + (k.mic ? '（带人声）' : '') + (auto ? '（自动保留）' : ''), note: note || '', dur: k.dur, blob: k.blob, mime: k.blob.type, createdAt: nowISO() });
    R.take = null; if (!auto) { toast('已存进「我的作品」'); paintRec(); paintWorks(); }
  }
  function paintRec() {
    const box = $('pRec'); if (!box) return;
    if (R.rec) { box.innerHTML = `<div class="rec-live"><span class="rec-dot"></span><span id="prT" class="rec-time" style="font-size:1.6rem;margin:0">0:00</span></div><button class="rec-big on" id="prBtn" aria-label="停止"><i></i></button><p class="note" style="text-align:center">正在录，弹完点停止</p>`; $('prBtn').onclick = () => recStop(); return; }
    if (R.take) {
      box.innerHTML = `<div class="take"><b>${R.take.mic ? '弹唱（带人声）' : '钢琴'} · ${fmtDur(R.take.dur)}</b><input id="prNote" maxlength="60" placeholder="加个备注（可不填）"><div class="btn-row"><button class="btn btn-soft" id="prPlay">回放</button><button class="btn btn-primary" id="prSave">保存</button></div><div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost" id="prDel" style="color:var(--danger)">删除</button></div></div>`;
      $('prPlay').onclick = () => Mini.play(R.take.blob, '刚录的' + (song ? '弹唱' : '钢琴'));
      $('prSave').onclick = () => { Mini.stop(); saveTake(false, $('prNote').value.trim()); };
      $('prDel').onclick = () => { Mini.stop(); R.take = null; toast('已删除'); paintRec(); };
      return;
    }
    box.innerHTML = `<button class="rec-big" id="prBtn" aria-label="开始录音"><i></i></button><p class="note" style="text-align:center">点红色按钮开始，可以一边开伴奏一边唱</p>`;
    $('prBtn').onclick = recStart;
  }
  async function paintWorks() {
    const box = $('pWorks'); if (!box) return;
    const ws = (await DB.all('works')).filter(w => w.kind === 'piano' && !w.deleted && (song ? w.songId === song.id : !w.songId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
    box.innerHTML = ws.length ? `<div class="muted" style="margin:14px 0 4px">${song ? '这首歌的弹唱录音' : '钢琴录音'} · ${ws.length} 段</div>` + ws.map(w => `<div class="item"><button class="play-round" data-wp="${w.id}">${ICON.play}</button><div class="grow">${esc(w.title)} · ${fmtDur(w.dur)}<span class="when">${fmtWhen(w.createdAt)}${w.note ? ' · ' + esc(w.note) : ''}</span></div><button class="mini-btn danger" data-wd="${w.id}">删除</button></div>`).join('') : '';
    box.querySelectorAll('[data-wp]').forEach(b => b.onclick = () => { const w = ws.find(x => x.id === b.dataset.wp); Mini.play(w.blob, w.title + (w.songTitle ? ' ·《' + w.songTitle + '》' : '')); });
    box.querySelectorAll('[data-wd]').forEach(b => b.onclick = async () => { if (!confirm('删除这段录音？删除后不能恢复。')) return; await DB.del('works', b.dataset.wd); paintWorks(); });
  }
  $('micSw').onclick = () => { if (R.rec) return; const on = !LS.get('piano.recMic', true); LS.set('piano.recMic', on); $('micSw').classList.toggle('on', on); };
  paintRec(); paintWorks();

  // 换歌
  $('pickSong').onclick = () => openSheet(`<h3>选一首歌</h3><p class="muted">只列出已经有和弦的歌。</p>
    <div class="list">${songs.map(s => `<a class="row" href="#/piano?song=${encodeURIComponent(s.id)}"><div class="grow"><div class="t">${esc(s.title)}</div><div class="d">${chordTokens(s.chords).length} 个和弦</div></div><span class="chev">›</span></a>`).join('') || '<div class="empty">还没有带和弦的歌。在歌曲编辑页补上和弦就会出现在这里。</div>'}</div>
    <div class="btn-row"><a class="btn btn-ghost" href="#/piano?free=1" id="freeLink">不选歌，自由弹</a><button class="btn btn-ghost" data-close>关闭</button></div>`, w => { w.querySelector('#freeLink').onclick = () => LS.del('piano.song'); });

  const unsub = Sound.onStop(r => { if (r === 'route') return; stopAcc(); if (R.rec) recStop(true); });
  window._leave = () => { unsub(); stopAcc(); if (R.rec) { R.autoSave = true; recStop(true); } else if (R.take) saveTake(true); S.end(); };
}
