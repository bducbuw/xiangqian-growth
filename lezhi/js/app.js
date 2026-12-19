/* 乐知 V1.0 · 主程序（阶段 0 设备检测 + 阶段 1 首页） */
const APP_VER = '1.0.1';
const view = document.getElementById('view');

/* ---------- 通用 ---------- */
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); }
function openSheet(html, onMount) {
  const w = document.getElementById('sheet');
  if (window._onSheetClose) { const f = window._onSheetClose; window._onSheetClose = null; f(); }
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  w.hidden = false;
  w.onclick = e => { if (e.target === w) closeSheet(); };
  w.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
  onMount && onMount(w);
}
function closeSheet() { const w = document.getElementById('sheet'); if (window._onSheetClose) { const f = window._onSheetClose; window._onSheetClose = null; try { f(); } catch (e) {} } w.hidden = true; w.innerHTML = ''; }
function sheetText(title, text) { openSheet(`<h3>${esc(title)}</h3><p>长按下面的文字可以全选复制。</p><textarea style="width:100%;min-height:220px;border:1px solid var(--line);border-radius:12px;padding:12px;background:#fff" readonly>${esc(text)}</textarea><button class="btn btn-ghost btn-block" data-close style="margin-top:12px">关闭</button>`); }

/* 迷你播放器：播放作品录音时出现，切换页面也不停；离开 App 或锁屏时停止 */
const Mini = {
  a: null, url: null, title: '',
  play(blob, title) {
    Sound.stopAll(); this.stop();
    if (!blob) { toast('这段录音的音频不在本机'); return; }
    this.url = URL.createObjectURL(blob); this.a = new Audio(this.url); this.title = title || '我的演唱';
    this.a.onended = () => this.stop(); this.a.ontimeupdate = () => this.paint(); this.a.onplay = this.a.onpause = () => this.paint();
    this.a.play().catch(() => { toast('无法播放这段录音'); this.stop(); });
    this.paint();
  },
  toggle() { if (!this.a) return; if (this.a.paused) this.a.play(); else this.a.pause(); },
  stop() { if (this.a) { this.a.pause(); URL.revokeObjectURL(this.url); } this.a = null; this.paint(); },
  paint() {
    const el = document.getElementById('mini'); if (!el) return;
    if (!this.a) { el.hidden = true; document.body.classList.remove('has-mini'); return; }
    el.hidden = false; document.body.classList.add('has-mini');
    document.getElementById('miniT').textContent = this.title;
    document.getElementById('miniPlay').innerHTML = this.a.paused ? ICON.play : ICON.pause;
    const d = this.a.duration; document.getElementById('miniBar').style.width = (isFinite(d) && d ? this.a.currentTime / d * 100 : 0) + '%';
    document.getElementById('miniTime').textContent = fmtDur(this.a.currentTime) + (isFinite(d) ? ' / ' + fmtDur(d) : '');
  }
};
Sound.onStop(r => { if (r !== 'route') Mini.stop(); });

/* 三档文字大小 */
function applyFontSize() { document.documentElement.dataset.fs = LS.get('fontSize', 'm'); }
applyFontSize();

const ICON = {
  course: '<svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z"/></svg>',
  piano: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M13 5v14M18 5v14M7 5v8h2V5M12 5v8h2V5M17 5v8h2V5"/></svg>',
  practice: '<svg viewBox="0 0 24 24"><path d="M3 12h3l2-6 4 12 3-9 2 3h4"/></svg>',
  ai: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  breath: '<svg viewBox="0 0 24 24"><path d="M4 9h10a3 3 0 1 0-3-3M4 13h14a3 3 0 1 1-3 3M4 17h6"/></svg>'
};

/* ---------- 路由 ---------- */
const ROUTES = { home: renderHome, courses: renderCourses, songs: renderSongs, song: renderSongDetail, 'song-edit': renderSongEdit, learn: renderLearn, me: renderMe, check: renderCheck, ai: renderAI, 'ai-new': renderAINew, 'ai-rec': renderAIRec, 'ai-import': renderAIImport, piano: renderPiano, works: renderWorks, records: renderRecords, backup: renderBackup, trash: renderTrash, help: renderHelp, practice: renderPractice, lesson: renderLesson };
const TAB_OF = { home: 'home', courses: 'courses', songs: 'songs', song: 'songs', 'song-edit': 'songs', learn: 'songs', me: 'me', check: 'me', ai: 'home', 'ai-new': 'home', 'ai-rec': 'home', 'ai-import': 'home', piano: 'home', practice: 'home', lesson: 'courses', works: 'me', records: 'me', backup: 'me', trash: 'me', help: 'me' };
const TITLE_OF = { home: '乐知', courses: '基础课', songs: '我的歌曲', song: '歌曲详情', 'song-edit': '歌曲资料', learn: '歌曲学习', me: '我的', check: '设备检测', ai: 'AI 乐知', 'ai-new': 'AI 乐知', 'ai-rec': 'AI 乐知', 'ai-import': 'AI 乐知', piano: '弹唱空间', practice: '随心练习', lesson: '基础课程', works: '我的作品', records: '学习记录', backup: '备份与恢复', trash: '回收站', help: '使用说明' };
let current = null;
function route() {
  const name = parseHash().name;
  const fn = ROUTES[name] || renderHome;
  if (current === 'check' && name !== 'check') Check.leave();
  current = name;
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === (TAB_OF[name] || 'home')));
  const isTab = ['home', 'courses', 'songs', 'me'].includes(name);
  const tt = document.getElementById('topTitle');
  tt.innerHTML = isTab ? esc(TITLE_OF[name] || '乐知') : `<button class="back-btn" onclick="history.length>1?history.back():location.hash='#/songs'">‹ ${esc(TITLE_OF[name] || '')}</button>`;
  tt.classList.toggle('brand', isTab);
  document.getElementById('aiBtn').hidden = name.startsWith('ai');
  if (window._lessonStop) { try { window._lessonStop(); } catch (e) {} window._lessonStop = null; }
  if (window._leave) { const f = window._leave; window._leave = null; try { f(); } catch (e) {} }
  document.body.classList.remove('stage-mode');
  closeSheet(); Sound.stopAll('route'); freeURLs();
  view.innerHTML = '';
  window.scrollTo(0, 0);
  fn(view);
}
window.addEventListener('hashchange', route);
setTimeout(() => Trash.sweep(), 3000);
window.addEventListener('scroll', () => document.querySelector('.topbar').classList.toggle('scrolled', scrollY > 4), { passive: true });
document.getElementById('aiBtn').onclick = () => { location.hash = '#/ai'; };
document.getElementById('miniPlay').onclick = () => Mini.toggle();
document.getElementById('miniX').onclick = () => Mini.stop();

/* ---------- 首页 ---------- */
function greeting() { const h = new Date().getHours(); return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好'; }

async function renderHome(v) {
  const profile = LS.get('profile', {});
  const last = LS.get('lastLearn', null);
  const name = profile.nickname ? '，' + esc(profile.nickname) : '';
  v.innerHTML = `
    <div class="hello"><h1>${greeting()}${name}</h1><p>从一首喜欢的歌开始，慢慢唱，好好听。</p></div>
    <section id="continueBox">${continueCard(last)}</section>
    <button class="add-song" id="addSongBtn"><span class="plus">+</span><span><b>添加并学习新歌</b><small>写歌名、贴链接或上传自己的资料</small></span></button>

    <div class="sec-title"><h2>开始练习</h2></div>
    <div class="grid2">
      <a class="tile" href="#/courses"><span class="ic olive">${ICON.course}</span><span><b>基础课程</b><small>音准 · 节奏 · 气息</small></span></a>
      <a class="tile" href="#/piano"><span class="ic cham">${ICON.piano}</span><span><b>弹唱空间</b><small>虚拟钢琴 · 节拍器</small></span></a>
      <a class="tile" href="#/practice"><span class="ic brown">${ICON.practice}</span><span><b>随心练习</b><small>不用准备，进来就练</small></span></a>
      <a class="tile" href="#/ai"><span class="ic ink">${ICON.ai}</span><span><b>AI 乐知</b><small>分析歌曲 · 解答问题</small></span></a>
    </div>

    <div class="sec-title"><h2>最近的演唱</h2><a href="#/me">我的作品 ›</a></div>
    <section id="worksBox"><div class="empty">读取中…</div></section>

    <div class="sec-title"><h2>给你的小建议</h2></div>
    <section>${recoCard(last)}</section>`;
  document.getElementById('addSongBtn').onclick = () => { location.hash = '#/song-edit/new'; };
  const cb = document.getElementById('continueGo');
  if (cb) cb.onclick = () => { if (last && last.route) location.hash = last.route; else toast('这项内容会在后续阶段开放'); };
  const startCourse = document.getElementById('startFirst');
  if (startCourse) startCourse.onclick = () => document.getElementById('addSongBtn').click();
  renderRecentWorks(document.getElementById('worksBox'));
}

function continueCard(last) {
  if (!last) return `
    <div class="card continue"><span class="deco"></span>
      <span class="tag">还没有开始</span>
      <h3>先选一首你喜欢的歌</h3>
      <p class="sub">乐知会帮你整理歌词、分句，陪你一句一句学。</p>
      <div style="margin-top:16px"><button class="btn btn-primary" id="startFirst">添加第一首歌</button></div>
    </div>`;
  const kind = { song: '歌曲学习', course: '基础课程', practice: '随心练习', piano: '弹唱空间' }[last.type] || '学习';
  return `
    <div class="card continue"><span class="deco"></span>
      <span class="tag">继续上次 · ${kind}</span>
      <h3>${esc(last.title)}</h3>
      <p class="sub">${esc(last.sub || '')}${last.at ? ' · ' + fmtWhen(last.at) : ''}</p>
      ${last.line ? `<div class="line">${esc(last.line)}</div>` : '<div style="height:14px"></div>'}
      <button class="btn btn-primary" id="continueGo">▶ 继续学习</button>
    </div>`;
}

function recoCard(last) {
  let t, s, hash = '#/courses', ic = ICON.course, cls = 'olive';
  if (last && last.type === 'song') {
    t = '唱长句前，先练 3 分钟气息'; s = `《${last.title}》里的长句更稳，可以先做「呼吸与气息」的小练习。`; ic = ICON.breath; cls = 'brown'; hash = '#/lesson/c4';
  } else if (last && last.type === 'course') {
    t = '学完就用起来'; s = '把刚学到的方法，用在一首自己喜欢的歌上。'; hash = '#/songs'; ic = ICON.mic; cls = 'cham';
  } else {
    t = '从「唱歌前的准备」开始'; s = '5 分钟了解坐姿、放松和开嗓，唱起来更舒服。'; hash = '#/lesson/c1';
  }
  return `<a class="reco" href="${hash}"><span class="ic ${cls}" style="width:46px;height:46px;border-radius:14px;display:grid;place-items:center">${ic}</span><span><b>${t}</b><small>${s}</small></span></a>`;
}

async function renderRecentWorks(box) {
  let works = [];
  try { works = (await DB.all('works')).filter(w => !w.deleted).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 3); }
  catch (e) { box.innerHTML = `<div class="empty"><b>暂时读不到作品</b>${esc(e.message || e)}</div>`; return; }
  if (!works.length) { box.innerHTML = `<div class="empty"><b>还没有保存的演唱</b>学歌时录下自己的声音，最近的会出现在这里。</div>`; return; }
  box.innerHTML = `<div class="list">${works.map(w => `
    <div class="row" data-id="${w.id}">
      <button class="play-round" aria-label="播放">${ICON.play}</button>
      <div class="grow"><div class="t">${esc(w.title || w.songTitle || '我的演唱')}</div><div class="d">${esc(w.songTitle ? '《' + w.songTitle + '》' : '')} ${fmtDur(w.dur)} · ${fmtWhen(w.createdAt)}</div></div>
    </div>`).join('')}</div>`;
  box.querySelectorAll('.row').forEach(row => {
    row.querySelector('.play-round').onclick = () => { const w = works.find(x => x.id === row.dataset.id); Mini.play(w && w.blob, (w.title || '我的演唱') + (w.songTitle ? ' ·《' + w.songTitle + '》' : '')); };
  });
}

/* ---------- 其他页面（后续阶段） ---------- */
function soonHTML(title, sub, stage, iconKey, cls) {
  return `<div class="soon"><div class="ic ${cls}" style="border-radius:20px;display:grid;place-items:center">${ICON[iconKey].replace('<svg', '<svg style="width:32px;height:32px;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"')}</div>
    <h2>${title}</h2><p>${sub}</p><p style="font-size:.85rem">将在${stage}完成</p></div>`;
}
function renderSoon(title, sub, stage, iconKey, cls) { return v => { v.innerHTML = soonHTML(title, sub, stage, iconKey, cls); }; }
function renderCheck(v) { Check.render(v); }

/* ---------- 我的 ---------- */
async function renderMe(v) {
  const profile = LS.get('profile', {});
  const fs = LS.get('fontSize', 'm');
  let usage = '';
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); usage = '已用 ' + fmtBytes(e.usage); } } catch (e) {}
  const nW = (await DB.all('works')).filter(w => !w.deleted).length, nT = await DB.count('trash'), lastBk = LS.get('lastBackup', null);
  const now0 = new Date(), wk0 = new Date(now0.getFullYear(), now0.getMonth(), now0.getDate() - (now0.getDay() + 6) % 7).toISOString();
  const wkSec = (await DB.all('records')).filter(r => !r.deleted && (r.startedAt || r.createdAt || '') >= wk0).reduce((n, r) => n + (r.seconds || 0), 0);
  v.innerHTML = `
    <div class="me-head"><div class="avatar">${esc((profile.nickname || '乐').slice(0, 1))}</div><div><b style="font-size:1.15rem">${esc(profile.nickname || '乐知用户')}</b><div style="color:var(--ink-3);font-size:.86rem">个人资料全部选填</div></div></div>

    <div class="sec-title" style="margin-top:6px"><h2>文字大小</h2></div>
    <div class="seg" id="fsSeg">
      <button data-fs="s" class="${fs === 's' ? 'on' : ''}">标准</button>
      <button data-fs="m" class="${fs === 'm' ? 'on' : ''}">大</button>
      <button data-fs="l" class="${fs === 'l' ? 'on' : ''}">特大</button>
    </div>

    <div class="sec-title"><h2>我的内容</h2></div>
    <div class="list">
      <a class="row" href="#/works"><div class="grow"><div class="t">我的作品</div><div class="d">${nW ? nW + ' 段录音' : '录下来的演唱和弹唱'}</div></div><span class="chev">›</span></a>
      <a class="row" href="#/songs"><div class="grow"><div class="t">我的歌曲</div></div><span class="chev">›</span></a>
      <a class="row" href="#/records"><div class="grow"><div class="t">学习记录</div><div class="d">${wkSec ? '本周练了 ' + fmtMin(wkSec) : '练了什么、练了多久'}</div></div><span class="chev">›</span></a>
      <button class="row" id="profileBtn"><div class="grow"><div class="t">个人资料</div><div class="d">称呼等，全部选填</div></div><span class="chev">›</span></button>
    </div>

    <div class="sec-title"><h2>设置与备份</h2></div>
    <div class="list">
      <a class="row" href="#/help"><div class="grow"><div class="t">使用说明</div><div class="d">安装到桌面、学歌流程、常见问题</div></div><span class="chev">›</span></a>
      <a class="row" href="#/check"><div class="grow"><div class="t">设备功能检测</div><div class="d">录音、播放、保存是否正常</div></div><span class="chev">›</span></a>
      <a class="row" href="#/backup"><div class="grow"><div class="t">备份与恢复</div><div class="d">${lastBk ? '上次备份 ' + fmtWhen(lastBk.at) : '还没有备份过'}${usage ? ' · ' + usage : ''}</div></div>${!lastBk && nW ? '<span class="chip practicing">建议备份</span>' : '<span class="chev">›</span>'}</a>
      <a class="row" href="#/trash"><div class="grow"><div class="t">回收站</div><div class="d">${nT ? nT + ' 项，' : ''}删除的内容保留 30 天</div></div><span class="chev">›</span></a>
      <button class="row" id="updBtn"><div class="grow"><div class="t">检查更新</div><div class="d">当前版本 ${APP_VER}</div></div><span class="chev">›</span></button>
    </div>

    <div class="sec-title"><h2>测试用</h2></div>
    <div class="list">
      <button class="row" id="demoBtn"><div class="grow"><div class="t">载入示例数据</div><div class="d">看看首页有内容时的样子</div></div><span class="chev">›</span></button>
      <button class="row" id="clearDemoBtn"><div class="grow"><div class="t">清除示例数据</div><div class="d">只删除示例，不影响其他内容</div></div><span class="chev">›</span></button>
    </div>
    <p class="note" style="text-align:center;margin-top:22px">乐知 V1.0 · ${APP_VER}　数据只保存在这台手机上</p>`;
  v.querySelectorAll('#fsSeg button').forEach(b => b.onclick = () => { LS.set('fontSize', b.dataset.fs); applyFontSize(); v.querySelectorAll('#fsSeg button').forEach(x => x.classList.toggle('on', x === b)); });
  document.getElementById('profileBtn').onclick = () => openSheet(`
    <h3>个人资料</h3><p>都可以不填。称呼会显示在首页问候里。</p>
    <label style="display:block;margin-bottom:6px;color:var(--ink-2)">称呼</label>
    <input id="nickIn" maxlength="12" value="${esc(profile.nickname || '')}" placeholder="例如：王老师" style="width:100%;min-height:52px;border:1px solid var(--line);border-radius:14px;padding:0 14px;background:#fff">
    <div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="saveProfile">保存</button></div>`, w => {
    w.querySelector('#saveProfile').onclick = () => { const p = LS.get('profile', {}); p.nickname = w.querySelector('#nickIn').value.trim(); LS.set('profile', p); closeSheet(); toast('已保存'); route(); };
  });
  document.getElementById('updBtn').onclick = async () => {
    toast('正在检查更新…');
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('lezhi-')).map(k => caches.delete(k))); } catch (e) {}
    setTimeout(() => location.reload(), 500);
  };
  document.getElementById('demoBtn').onclick = loadDemo;
  document.getElementById('clearDemoBtn').onclick = clearDemo;
}

/* 示例数据：用于检查首页的显示效果 */
function makeToneWav(sec = 3) {
  const sr = 22050, n = sr * sec, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
  const notes = [261.63, 293.66, 329.63, 392.0, 329.63, 261.63], per = n / notes.length;
  for (let i = 0; i < n; i++) { const k = Math.floor(i / per), t = (i % per) / sr, f = notes[k]; const env = Math.exp(-t * 2.2) * Math.min(1, t * 80); const s = (Math.sin(2 * Math.PI * f * i / sr) + .3 * Math.sin(4 * Math.PI * f * i / sr)) * env * .35; dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
function makeDemoSongWav(lineCount, per = 3) {
  const sr = 16000, n = sr * per * lineCount, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
  const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  const noteLen = per / 5;
  for (let i = 0; i < n; i++) {
    const t = i / sr, line = Math.floor(t / per), lt = t - line * per, k = Math.floor(lt / noteLen);
    if (k >= 4) { dv.setInt16(44 + i * 2, 0, true); continue; }
    const f = scale[(line + k * 2) % scale.length], nt = lt - k * noteLen;
    const env = Math.exp(-nt * 3) * Math.min(1, nt * 60);
    const v = (Math.sin(2 * Math.PI * f * t) + .25 * Math.sin(4 * Math.PI * f * t)) * env * .35;
    dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
async function loadDemo() {
  const now = Date.now();
  await DB.put('songs', { id: 'demo_song', demo: true, title: '月亮代表我的心', artist: '邓丽君', version: '原版', key: 'E', link: '', status: 'practicing', fav: true, sheetFileIds: [], difficulties: [{ id: 'demo_d1', text: '副歌「我的情也真」气息不够', done: false, createdAt: nowISO() }],
    lyrics: '你问我爱你有多深\n我爱你有几分\n我的情也真\n我的爱也真\n月亮代表我的心\n\n你问我爱你有多深\n我爱你有几分\n我的情不移\n我的爱不变\n月亮代表我的心', chords: '', createdAt: nowISO(), updatedAt: nowISO() });
  { const ds = await DB.get('songs', 'demo_song'); const ls = songLines(ds); const blob = makeDemoSongWav(ls.length);
    await DB.put('files', { id: 'demo_audio', blob, name: '示例旋律.wav', type: 'audio/wav', size: blob.size, kind: 'audio', songId: 'demo_song', demo: true, createdAt: nowISO() });
    ds.audioFileId = 'demo_audio'; ds.timing = { sig: linesSig(ls), src: 'demo', starts: ls.map((l, i) => i * 3), at: nowISO() }; await DB.put('songs', ds); }
  LS.set('lastLearn', { type: 'song', id: 'demo_song', title: '月亮代表我的心', sub: '逐句学习 · 第 2 段第 3 句', line: '我的情不移', route: '#/learn/demo_song?tab=line&line=7', at: new Date(now - 3600e3).toISOString(), demo: true });
  const items = [['第 3 句 · 第二遍', 0.4], ['副歌 · 跟钢琴', 26], ['第 1 段完整', 50]];
  for (let i = 0; i < items.length; i++) await DB.put('works', { id: 'demo_work_' + i, demo: true, songId: 'demo_song', title: items[i][0], songTitle: '月亮代表我的心', dur: 3, blob: makeToneWav(3), createdAt: new Date(now - items[i][1] * 3600e3).toISOString() });
  toast('示例数据已载入'); location.hash = '#/home';
}
async function clearDemo() {
  const l = LS.get('lastLearn'); if (l && l.demo) LS.del('lastLearn');
  const ws = await DB.all('works'); for (const w of ws) if (w.demo) await DB.del('works', w.id);
  await DB.del('songs', 'demo_song'); await DB.del('trash', 'trash_demo_song'); await DB.del('trash', 'trash_songs_demo_song'); await DB.del('files', 'demo_audio'); LS.del('learnPos.demo_song');
  for (const r of await DB.all('records')) if (r.songId === 'demo_song') await DB.del('records', r.id);
  for (const w of await DB.all('works')) if (w.songId === 'demo_song') await DB.del('works', w.id);
  for (const x of await DB.all('notes')) if (x.songId === 'demo_song') await DB.del('notes', x.id);
  toast('示例数据已清除');
}

/* ---------- 启动 ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded || !navigator.serviceWorker.controller) return; reloaded = true; });
}
route();
