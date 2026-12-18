/* 阶段 0：设备功能检测 —— 验证 HTTPS、PWA、本地保存、IndexedDB、声音播放、麦克风录音 */
const Check = (() => {
  const R = {}; // 结果 {key:{st:'ok|bad|warn|wait', msg}}
  const ITEMS = [
    ['https', '安全连接（HTTPS）', '麦克风录音必须在安全连接下才能使用'],
    ['sw', '离线缓存（Service Worker）', '没有网络时也能打开乐知'],
    ['pwa', '安装到桌面（PWA）', '像普通 App 一样从桌面打开'],
    ['ls', '基础设置保存（localStorage）', '文字大小、上次学习位置等'],
    ['idb', '大文件保存（IndexedDB）', '录音、导入的音频等'],
    ['space', '可用存储空间', '手机给乐知的本地空间'],
    ['play', '声音播放', '钢琴示范、提示音'],
    ['mic', '麦克风录音', '录下你的演唱'],
    ['keep', '录音保存后重新打开仍在', '保存后关掉乐知再打开检查'],
    ['bg', '离开或锁屏时自动停止声音', '保护隐私和电量']
  ];
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; if (location.hash.startsWith('#/check')) set('pwa', 'warn', '可以安装：点下方「安装到桌面」'); refreshInstallBtn(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; set('pwa', 'ok', '已安装到桌面'); refreshInstallBtn(); });

  function set(k, st, msg) { R[k] = { st, msg }; const el = document.querySelector(`[data-chk="${k}"]`); if (el) paint(el, k); }
  function paint(el, k) {
    const r = R[k] || { st: 'wait', msg: '等待检测' };
    el.className = 'chk-item st-' + r.st;
    el.querySelector('.chk-dot').textContent = { ok: '✓', bad: '✕', warn: '!', wait: '…' }[r.st];
    el.querySelector('.res').textContent = r.msg;
  }
  function refreshInstallBtn() { const b = document.getElementById('installBtn'); if (b) b.hidden = !deferredPrompt; }

  async function autoRun() {
    // 1 HTTPS
    set('https', window.isSecureContext ? 'ok' : 'bad', window.isSecureContext ? '已是安全连接：' + location.protocol : '当前不是 HTTPS，麦克风将无法使用');
    // 2 SW
    if (!('serviceWorker' in navigator)) set('sw', 'bad', '浏览器不支持');
    else {
      try { const reg = await navigator.serviceWorker.getRegistration(); set('sw', reg ? 'ok' : 'warn', reg ? (navigator.serviceWorker.controller ? '已启用，可离线打开' : '已注册，重新打开一次后生效') : '尚未注册，请刷新页面'); }
      catch (e) { set('sw', 'bad', String(e.message || e)); }
    }
    // 3 PWA
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (standalone) set('pwa', 'ok', '正在以桌面 App 方式运行');
    else if (deferredPrompt) set('pwa', 'warn', '可以安装：点下方「安装到桌面」');
    else set('pwa', 'warn', '在浏览器菜单里选「添加到主屏幕 / 安装应用」');
    refreshInstallBtn();
    // 4 localStorage
    try { const v = 'ok' + Date.now(); LS.set('diag.ls', v); set('ls', LS.get('diag.ls') === v ? 'ok' : 'bad', LS.get('diag.ls') === v ? '写入和读取正常' : '读取不一致'); }
    catch (e) { set('ls', 'bad', '无法写入：' + e.message); }
    // 5 IndexedDB
    try {
      const blob = new Blob([new Uint8Array(256 * 1024)], { type: 'application/octet-stream' });
      await DB.put('diag', { id: 'idb-test', blob, at: nowISO() });
      const back = await DB.get('diag', 'idb-test');
      set('idb', back && back.blob && back.blob.size === blob.size ? 'ok' : 'bad', back && back.blob ? '256 KB 测试文件写入读取正常' : '读取失败');
      await DB.del('diag', 'idb-test');
    } catch (e) { set('idb', 'bad', '不可用：' + (e.message || e)); }
    // 6 空间
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        let persisted = false; if (navigator.storage.persist) { persisted = await navigator.storage.persisted() || await navigator.storage.persist(); }
        const free = (est.quota || 0) - (est.usage || 0);
        set('space', free > 200 * 1048576 ? 'ok' : 'warn', `已用 ${fmtBytes(est.usage)}，可用约 ${fmtBytes(free)}` + (persisted ? '，已申请长期保存' : '，系统空间紧张时可能被清理'));
      } else set('space', 'warn', '浏览器无法报告空间');
    } catch (e) { set('space', 'warn', '无法读取：' + e.message); }
    // 9 上次保存的录音
    try {
      const rec = await DB.get('diag', 'mic-test');
      if (rec && rec.blob) {
        set('keep', 'ok', `找到 ${fmtWhen(rec.at)} 保存的测试录音（${fmtDur(rec.dur)}，${fmtBytes(rec.blob.size)}）`);
        showSaved(rec);
      } else set('keep', 'wait', '先录一段并保存，然后关掉乐知再打开本页');
    } catch (e) { set('keep', 'bad', String(e.message || e)); }
    if (!R.play) set('play', 'wait', '点「播放测试音」，听到了再点「听到了」');
    if (!R.mic) set('mic', window.isSecureContext && navigator.mediaDevices ? 'wait' : 'bad', window.isSecureContext && navigator.mediaDevices ? '点红色按钮开始录 5～10 秒' : '当前环境无法使用麦克风');
    if (!R.bg) set('bg', 'wait', '播放测试音后，按手机主页键或锁屏，再回来确认');
  }

  /* 声音：用 Web Audio 合成柔和钢琴音（do-mi-sol-do） */
  let ac = null, playing = [];
  function getAC() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); return ac; }
  function pianoNote(ctx, freq, t0, dur, vol = .32) {
    const g = ctx.createGain(); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(vol * .35, t0 + .35); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    [[1, 1], [2, .35], [3, .12]].forEach(([m, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = freq * m; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + dur + .05); playing.push(o);
    });
  }
  function playTest(loop) {
    const ctx = getAC(); ctx.resume();
    stopTest();
    const notes = [261.63, 329.63, 392.0, 523.25]; let t = ctx.currentTime + .05;
    const rounds = loop ? 8 : 1;
    for (let r = 0; r < rounds; r++) notes.forEach((f, i) => { pianoNote(ctx, f, t, 1.1); t += .45; });
    set('play', R.play && R.play.st === 'ok' ? 'ok' : 'warn', '正在播放…听到了请点「听到了」');
  }
  function stopTest() { playing.forEach(o => { try { o.stop(); } catch (e) {} }); playing = []; }
  Sound.onStop(() => { const had = playing.length > 0; stopTest(); if (had && document.hidden) { LS.set('diag.bgStopped', nowISO()); } });

  /* 录音 */
  let rec = null, stream = null, chunks = [], t0 = 0, timer = null, analyser = null, raf = 0, lastBlob = null, lastDur = 0, lastMime = '';
  function pickMime() {
    const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const m of c) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }
  async function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { set('mic', 'bad', '这个浏览器不支持录音'); return; }
    Sound.stopAll();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      set('mic', 'bad', e.name === 'NotAllowedError' ? '麦克风权限被拒绝：请在浏览器网站设置里允许麦克风' : '无法打开麦克风：' + (e.message || e.name)); return;
    }
    lastMime = pickMime(); chunks = [];
    rec = new MediaRecorder(stream, lastMime ? { mimeType: lastMime } : undefined);
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = onRecStop;
    rec.start(1000); // 每秒存一段，意外中断时尽量保留
    t0 = Date.now();
    const ctx = getAC(); ctx.resume();
    const src = ctx.createMediaStreamSource(stream); analyser = ctx.createAnalyser(); analyser.fftSize = 512; src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    const meter = document.getElementById('meterBar'), tm = document.getElementById('recTime');
    const loop = () => { analyser.getByteTimeDomainData(buf); let s = 0; for (const v of buf) { const x = (v - 128) / 128; s += x * x; } const rms = Math.sqrt(s / buf.length); if (meter) meter.style.width = Math.min(100, rms * 340) + '%'; raf = requestAnimationFrame(loop); };
    loop();
    timer = setInterval(() => { if (tm) tm.textContent = fmtDur((Date.now() - t0) / 1000); if (Date.now() - t0 > 60000) stopRec(); }, 250);
    const b = document.getElementById('recBtn'); b.classList.add('on'); b.textContent = '停止';
    document.getElementById('recHint').textContent = '正在录音…唱几句或说几句话';
    set('mic', 'warn', '正在录音');
  }
  function stopRec(interrupted) {
    if (!rec || rec.state === 'inactive') return;
    rec._interrupted = !!interrupted;
    try { rec.stop(); } catch (e) {}
  }
  function onRecStop() {
    clearInterval(timer); cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(t => t.stop());
    lastDur = (Date.now() - t0) / 1000;
    const interrupted = rec && rec._interrupted; rec = null;
    const b = document.getElementById('recBtn'); if (b) { b.classList.remove('on'); b.textContent = '录音'; }
    const m = document.getElementById('meterBar'); if (m) m.style.width = '0';
    if (!chunks.length) { set('mic', 'bad', '没有录到声音数据'); return; }
    lastBlob = new Blob(chunks, { type: lastMime || chunks[0].type || 'audio/webm' });
    set('mic', 'ok', `录音成功：${fmtDur(lastDur)}，${fmtBytes(lastBlob.size)}，格式 ${lastBlob.type || '默认'}` + (interrupted ? '（中途离开，已保留录到的部分）' : ''));
    const box = document.getElementById('recResult'); if (!box) return;
    box.hidden = false;
    const au = document.getElementById('recAudio'); au.src = URL.createObjectURL(lastBlob); Sound.track(au);
    document.getElementById('recHint').textContent = interrupted ? '录音被中断，已保留录到的部分' : '录好了，先回放听听';
  }
  async function saveRec() {
    if (!lastBlob) return;
    try {
      await DB.put('diag', { id: 'mic-test', blob: lastBlob, dur: lastDur, mime: lastBlob.type, at: nowISO() });
      const back = await DB.get('diag', 'mic-test');
      if (back && back.blob && back.blob.size === lastBlob.size) { toast('已保存。现在完全关掉乐知，再打开本页检查'); set('keep', 'warn', '已保存，请关掉乐知后重新打开本页确认'); }
      else set('keep', 'bad', '保存后读取不一致');
    } catch (e) { set('keep', 'bad', '保存失败：' + (e.message || e)); }
  }
  function showSaved(r) {
    const box = document.getElementById('savedBox'); if (!box) return;
    box.hidden = false;
    const au = document.getElementById('savedAudio'); au.src = URL.createObjectURL(r.blob); Sound.track(au);
  }
  // 录音时离开 App：停止并保留
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rec) stopRec(true);
    if (!document.hidden && location.hash.startsWith('#/check')) {
      const at = LS.get('diag.bgStopped');
      if (at && (!R.bg || R.bg.st !== 'bad')) set('bg', 'ok', '离开时声音已自动停止（' + fmtWhen(at) + '）');
    }
  });

  function report() {
    const ua = navigator.userAgent;
    const lines = ['乐知 设备检测报告 ' + new Date().toLocaleString('zh-CN'), '设备：' + ua, ''];
    ITEMS.forEach(([k, name]) => { const r = R[k] || { st: 'wait', msg: '未检测' }; lines.push(`${{ ok: '✓', bad: '✕', warn: '!', wait: '…' }[r.st]} ${name}：${r.msg}`); });
    return lines.join('\n');
  }

  function render(view) {
    const bgAt = LS.get('diag.bgStopped');
    if (bgAt && !R.bg) R.bg = { st: 'ok', msg: '离开时声音已自动停止（' + fmtWhen(bgAt) + '）' };
    view.innerHTML = `
      <div class="hello"><h1>设备功能检测</h1><p>阶段 0 · 确认这台手机能正常录音、播放和保存</p></div>
      <div class="list">${ITEMS.map(([k, n, d]) => `<div class="chk-item st-wait" data-chk="${k}"><span class="chk-dot">…</span><div><b>${n}</b><small>${d}</small><small class="res" style="color:var(--ink-2);margin-top:4px"></small></div></div>`).join('')}</div>
      <button class="btn btn-soft btn-block" id="installBtn" style="margin-top:12px" hidden>安装到桌面</button>

      <div class="sec-title"><h2>声音播放</h2></div>
      <div class="card">
        <p style="margin:0 0 12px;color:var(--ink-2)">请先把手机音量调到适中，再点播放。</p>
        <div class="btn-row" style="margin-top:0">
          <button class="btn btn-primary" id="playBtn">▶ 播放测试音</button>
          <button class="btn btn-soft" id="heardBtn">听到了</button>
        </div>
        <div class="btn-row">
          <button class="btn btn-ghost" id="loopBtn">连续播放（测锁屏）</button>
          <button class="btn btn-danger" id="stopAllBtn">■ 停止全部声音</button>
        </div>
        <p class="note">测锁屏：点「连续播放」，然后按主页键或锁屏，过几秒再回来。声音应该已经停了，回来后点下面的确认。</p>
        <div class="btn-row"><button class="btn btn-ghost" id="bgOkBtn">离开时声音停了</button><button class="btn btn-ghost" id="bgBadBtn">没停，还在响</button></div>
      </div>

      <div class="sec-title"><h2>麦克风录音</h2></div>
      <div class="card rec-panel">
        <div id="recHint" style="color:var(--ink-2)">点红色按钮，录 5～10 秒</div>
        <div class="rec-time" id="recTime">0:00</div>
        <div class="meter"><i id="meterBar"></i></div>
        <button class="rec-btn" id="recBtn">录音</button>
        <div id="recResult" hidden>
          <audio id="recAudio" controls preload="auto"></audio>
          <div class="btn-row"><button class="btn btn-primary" id="saveRecBtn">保存测试录音</button><button class="btn btn-ghost" id="redoBtn">重录</button></div>
        </div>
      </div>
      <div class="card" id="savedBox" style="margin-top:12px" hidden>
        <b>上次保存的测试录音</b>
        <audio id="savedAudio" controls preload="auto"></audio>
        <div class="btn-row"><button class="btn btn-ghost" id="delSavedBtn">删除测试录音</button></div>
      </div>

      <div class="sec-title"><h2>检测结果</h2></div>
      <button class="btn btn-primary btn-block" id="copyBtn">复制检测报告</button>
      <p class="note">把报告发给开发者，就能知道这台手机哪里需要调整。检测用的数据只存在本机。</p>`;
    view.querySelectorAll('[data-chk]').forEach(el => paint(el, el.dataset.chk));
    const $ = id => document.getElementById(id);
    $('installBtn').onclick = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); const r = await deferredPrompt.userChoice; if (r.outcome === 'accepted') set('pwa', 'ok', '已安装到桌面'); deferredPrompt = null; refreshInstallBtn(); };
    $('playBtn').onclick = () => playTest(false);
    $('loopBtn').onclick = () => { LS.del('diag.bgStopped'); playTest(true); };
    $('heardBtn').onclick = () => set('play', 'ok', '能正常播放');
    $('stopAllBtn').onclick = () => { Sound.stopAll(); toast('已停止全部声音'); };
    $('bgOkBtn').onclick = () => set('bg', 'ok', '离开 App 时声音会自动停止');
    $('bgBadBtn').onclick = () => set('bg', 'bad', '离开后声音没有停止');
    $('recBtn').onclick = () => rec ? stopRec(false) : startRec();
    $('saveRecBtn').onclick = saveRec;
    $('redoBtn').onclick = () => { $('recResult').hidden = true; $('recTime').textContent = '0:00'; startRec(); };
    $('delSavedBtn').onclick = async () => { await DB.del('diag', 'mic-test'); $('savedBox').hidden = true; set('keep', 'wait', '测试录音已删除'); };
    $('copyBtn').onclick = async () => { const t = report(); try { await navigator.clipboard.writeText(t); toast('已复制，可以粘贴发送'); } catch (e) { sheetText('检测报告', t); } };
    autoRun();
  }
  function leave() { if (rec) stopRec(true); stopTest(); }
  return { render, leave, pianoNote, getAC };
})();
