/* 阶段 2：我的歌曲 —— 添加歌曲、列表分类、收藏、学习状态、歌曲详情、笔记、难点清单 */
const STATUS = {
  none: { name: '未开始', cls: '' },
  viewed: { name: '已查看', cls: 'viewed', tip: '看过，还没练' },
  practicing: { name: '练习中', cls: 'practicing', tip: '已开始练习' },
  practiced: { name: '已练习', cls: 'practiced', tip: '至少练过一次' }
};
const KEYS = ['不确定', 'C', 'C#/D♭', 'D', 'D#/E♭', 'E', 'F', 'F#/G♭', 'G', 'G#/A♭', 'A', 'A#/B♭', 'B'];
const MAX_AUDIO = 200 * 1048576, MAX_IMG = 15 * 1048576;

const Songs = {
  async all() { return (await DB.all('songs')).filter(s => !s.deleted); },
  async get(id) { const s = await DB.get('songs', id); return s && !s.deleted ? s : null; },
  async save(s) { s.updatedAt = nowISO(); await DB.put('songs', s); return s; },
  async putFile(blob, name, kind, songId) {
    const id = uid('f'); await DB.put('files', { id, blob, name: name || '', type: blob.type || '', size: blob.size, kind, songId, createdAt: nowISO() }); return id;
  },
  async fileURL(id) { if (!id) return null; const f = await DB.get('files', id); return f && f.blob ? URL.createObjectURL(f.blob) : null; },
  completeness(s) {
    return [
      { k: 'lyrics', ok: !!(s.lyrics && s.lyrics.trim()), name: '歌词', gives: '可以分句、分段，逐句学习' },
      { k: 'audio', ok: !!s.audioFileId, name: '原唱音频', gives: '可以听原唱、跟唱录音' },
      { k: 'chords', ok: !!(s.chords && s.chords.trim()), name: '和弦', gives: '可以在弹唱空间对照和弦' },
      { k: 'key', ok: !!(s.key && s.key !== '不确定'), name: '调性', gives: '方便找合适的起始音' },
      { k: 'sheet', ok: !!(s.sheetFileIds && s.sheetFileIds.length), name: '乐谱', gives: '学习时可以对照查看' }
    ];
  }
};

function coverHTML(s, url, big) {
  const ch = esc((s.title || '♪').trim().slice(0, 1));
  return `<div class="cover${big ? ' big' : ''}">${url ? `<img src="${url}" alt="">` : ch}</div>`;
}
function statusChip(st) { const x = STATUS[st || 'none']; return `<span class="chip ${x.cls}">${x.name}</span>`; }
function parseHash() { const parts = location.hash.replace(/^#\//, '').split('?'); const seg = parts[0].split('/'); const q = new URLSearchParams(parts[1] || ''); return { name: seg[0] || 'home', id: seg[1] ? decodeURIComponent(seg[1]) : null, q }; }
const _urls = []; function trackURL(u) { if (u) _urls.push(u); return u; } function freeURLs() { while (_urls.length) URL.revokeObjectURL(_urls.pop()); }

/* ---------- 列表 ---------- */
async function renderSongs(v) {
  const tab = parseHash().q.get('tab') || LS.get('songsTab', 'all');
  const list = (await Songs.all()).sort((a, b) => (b.lastOpenAt || b.updatedAt || '').localeCompare(a.lastOpenAt || a.updatedAt || ''));
  const groups = {
    all: list, learning: list.filter(s => s.status === 'practicing'),
    learned: list.filter(s => s.status === 'practiced'), fav: list.filter(s => s.fav)
  };
  const names = { all: '全部歌曲', learning: '正在学习', learned: '已学过', fav: '收藏' };
  const cur = groups[tab] ? tab : 'all';
  const items = groups[cur];
  v.innerHTML = `
    <div class="tabs" id="songTabs">${Object.keys(names).map(k => `<button data-t="${k}" class="${k === cur ? 'on' : ''}">${names[k]}<i>${groups[k].length}</i></button>`).join('')}</div>
    <button class="add-song" id="addSongBtn" style="margin:0 0 16px"><span class="plus">+</span><span><b>添加歌曲</b><small>歌名歌手、链接、音频、歌词、乐谱</small></span></button>
    <section id="songList"></section>`;
  v.querySelectorAll('#songTabs button').forEach(b => b.onclick = () => { LS.set('songsTab', b.dataset.t); location.replace('#/songs?tab=' + b.dataset.t); });
  document.getElementById('addSongBtn').onclick = () => location.hash = '#/song-edit/new';
  const box = document.getElementById('songList');
  if (!items.length) {
    const tips = { all: ['还没有歌曲', '点上面的「添加歌曲」，从一首喜欢的歌开始。'], learning: ['没有练习中的歌', '开始练习一首歌后，它会出现在这里。'], learned: ['还没有练过的歌', '完成过一次练习的歌会出现在这里。'], fav: ['还没有收藏', '在歌曲详情里点 ☆ 就能收藏。'] }[cur];
    box.innerHTML = `<div class="empty"><b>${tips[0]}</b>${tips[1]}</div>`; return;
  }
  const covers = await Promise.all(items.map(s => Songs.fileURL(s.coverFileId)));
  covers.forEach(trackURL);
  box.innerHTML = `<div class="list">${items.map((s, i) => {
    const cp = Songs.completeness(s), n = cp.filter(x => x.ok).length;
    return `<a class="row" href="#/song/${encodeURIComponent(s.id)}">${coverHTML(s, covers[i])}
      <div class="grow"><div class="t">${s.fav ? '<span class="star">★</span> ' : ''}${esc(s.title)}</div>
      <div class="d">${esc(s.artist || '未填歌手')}${s.version ? ' · ' + esc(s.version) : ''}</div>
      <div style="margin-top:4px">${statusChip(s.status)} <span class="muted" style="font-size:.78rem">资料 ${n}/${cp.length}</span></div></div><span class="chev">›</span></a>`;
  }).join('')}</div>`;
}

/* ---------- 添加 / 编辑 ---------- */
async function renderSongEdit(v) {
  const { id, q } = parseHash();
  const isNew = !id || id === 'new';
  const s = isNew ? { id: uid('song'), title: '', artist: '', version: '', key: '不确定', link: '', lyrics: '', chords: '', status: 'none', fav: false, sheetFileIds: [], difficulties: [], createdAt: nowISO() } : await Songs.get(id);
  if (!s) { v.innerHTML = `<div class="empty"><b>找不到这首歌</b>可能已经删除。</div>`; return; }
  const pending = { cover: undefined, audio: undefined, sheetsAdd: [], sheetsRemove: [] };
  const coverURL = trackURL(await Songs.fileURL(s.coverFileId));
  const audioInfo = s.audioFileId ? await DB.get('files', s.audioFileId) : null;
  const focus = q.get('focus');
  v.innerHTML = `
    <div class="hello"><h1>${isNew ? '添加歌曲' : '编辑歌曲资料'}</h1><p>${isNew ? '先填歌名就能保存，其他资料以后随时补。' : '修改后点保存。'}</p></div>
    <div class="field"><label>歌名 <span class="req">*</span></label><input type="text" id="fTitle" maxlength="60" value="${esc(s.title)}" placeholder="例如：月亮代表我的心"></div>
    <div class="field"><label>歌手</label><input type="text" id="fArtist" maxlength="40" value="${esc(s.artist)}" placeholder="例如：邓丽君"></div>
    <div class="grid2">
      <div class="field"><label>版本<small>选填</small></label><input type="text" id="fVersion" maxlength="30" value="${esc(s.version || '')}" placeholder="原版 / 现场版"></div>
      <div class="field" id="keyField"><label>调性<small>选填</small></label><select id="fKey">${KEYS.map(k => `<option ${k === (s.key || '不确定') ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>歌曲链接<small>选填</small></label><input type="url" id="fLink" value="${esc(s.link || '')}" placeholder="粘贴音乐 App 或视频网站的分享链接">
      <p class="note" style="margin-top:6px">链接只做记录，方便你跳转去听；乐知不会从链接下载歌曲。</p></div>

    <div class="field"><label>封面<small>不传就用默认封面</small></label>
      <div class="file-pick"><span id="coverPrev">${coverHTML(s, coverURL)}</span><span class="grow" id="coverName">${s.coverFileId ? '已有自定义封面' : '默认封面'}</span>
        <label class="mini-btn" style="display:grid;place-items:center">选图片<input type="file" id="fCover" accept="image/*"></label>
        <button class="mini-btn danger" id="coverClear" ${s.coverFileId ? '' : 'hidden'}>用默认</button></div></div>

    <div class="field" id="audioField"><label>原唱音频<small>只上传你有权使用的音频；大文件会自动压缩</small></label>
      <div class="file-pick"><span class="grow" id="audioName">${audioInfo ? esc(audioInfo.name || '已上传音频') + '（' + fmtBytes(audioInfo.size) + '）' : '还没有音频'}</span>
        <label class="mini-btn" style="display:grid;place-items:center">选音频<input type="file" id="fAudio"></label>
        <button class="mini-btn danger" id="audioClear" ${s.audioFileId ? '' : 'hidden'}>移除</button></div></div>

    <div class="field" id="lyricsField"><label>歌词<small>一行一句，空一行分段</small></label>
      <textarea id="fLyrics" placeholder="把歌词粘贴到这里">${esc(s.lyrics || '')}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><label class="mini-btn" style="display:grid;place-items:center">从 txt / lrc 文件导入<input type="file" id="fLyricsFile" accept=".txt,.lrc,text/plain" style="display:none"></label>
        <button class="mini-btn" id="tidyBtn">整理格式</button></div>
      <div class="card" style="margin-top:10px;padding:14px;background:#FBFAFE">
        <b style="font-size:.95rem">让 AI 帮你整理歌词</b>
        <p class="muted" style="margin:4px 0 10px">复制提示词发给 AI（可以连同歌词截图或网页上复制的歌词一起发），再把 AI 的回答粘贴回来。</p>
        <div class="btn-row" style="margin-top:0"><button class="btn btn-soft" id="lyrPrompt">复制提示词</button><button class="btn btn-ghost" id="lyrPaste">粘贴 AI 整理的歌词</button></div>
      </div></div>

    <div class="field" id="chordsField"><label>和弦<small>选填，例如 C  Am  F  G</small></label><textarea id="fChords" style="min-height:96px" placeholder="可以按段落写和弦进行">${esc(s.chords || '')}</textarea>
      <div class="card" style="margin-top:10px;padding:14px;background:#FBFAFE">
        <b style="font-size:.95rem">让 AI 帮你整理和弦</b>
        <p class="muted" style="margin:4px 0 10px">复制提示词发给 AI（可以连同和弦谱、吉他谱截图一起发），再把 AI 的回答粘贴回来。</p>
        <div class="btn-row" style="margin-top:0"><button class="btn btn-soft" id="chdPrompt">复制提示词</button><button class="btn btn-ghost" id="chdPaste">粘贴 AI 整理的和弦</button></div>
      </div></div>

    <div class="field" id="sheetField"><label>乐谱<small>图片或 PDF，可多张</small></label>
      <div class="sheets" id="sheetBox"></div>
      <label class="mini-btn" style="display:inline-grid;place-items:center;margin-top:8px">添加乐谱<input type="file" id="fSheets" accept="image/*,application/pdf" multiple style="display:none"></label></div>

    <div class="form-actions"><button class="btn btn-ghost" id="cancelBtn">取消</button><button class="btn btn-primary" id="saveBtn">保存</button></div>`;
  const $ = x => document.getElementById(x);
  if (focus) setTimeout(() => { const el = $(focus + 'Field'); if (el) el.scrollIntoView({ block: 'center' }); }, 50);

  // 乐谱
  const sheetList = [...(s.sheetFileIds || [])];
  async function paintSheets() {
    const box = $('sheetBox'); const cells = [];
    for (const fid of sheetList) {
      if (pending.sheetsRemove.includes(fid)) continue;
      const f = await DB.get('files', fid); if (!f) continue;
      cells.push({ key: fid, name: f.name, type: f.type, url: trackURL(URL.createObjectURL(f.blob)) });
    }
    pending.sheetsAdd.forEach((f, i) => cells.push({ key: 'new' + i, name: f.name, type: f.type, url: trackURL(URL.createObjectURL(f)) }));
    box.innerHTML = cells.length ? cells.map(c => `<div style="position:relative">${c.type.startsWith('image/') ? `<img src="${c.url}" alt="">` : '📄<br>' + esc(c.name)}<button data-k="${c.key}" style="position:absolute;top:4px;right:4px;width:30px;height:30px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff">✕</button></div>`).join('') : '';
    box.style.display = cells.length ? '' : 'none';
    box.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; if (k.startsWith('new')) pending.sheetsAdd.splice(+k.slice(3), 1); else pending.sheetsRemove.push(k); paintSheets();
    });
  }
  paintSheets();
  $('fSheets').onchange = e => { for (const f of e.target.files) { if (f.size > MAX_IMG) { toast(f.name + ' 超过 15 MB'); continue; } pending.sheetsAdd.push(f); } e.target.value = ''; paintSheets(); };

  $('fCover').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > MAX_IMG) { toast('图片太大，请选 15 MB 以内的'); return; }
    pending.cover = f; $('coverPrev').innerHTML = coverHTML(s, trackURL(URL.createObjectURL(f))); $('coverName').textContent = f.name; $('coverClear').hidden = false;
  };
  $('coverClear').onclick = () => { pending.cover = null; $('coverPrev').innerHTML = coverHTML({ title: $('fTitle').value }, null); $('coverName').textContent = '默认封面'; $('coverClear').hidden = true; };
  $('fAudio').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (/^(qmc\w*|mflac|mgg\w*|kgm|kgma|vpr|ncm|kwm|tm\d|bkc\w*|uc!)$/.test(ext)) { openSheet(`<h3>这个文件是加密的会员下载格式</h3><p>「${esc(f.name)}」是音乐 App 的加密格式，只能在那个 App 里播放，乐知读不了。可以换成 mp3、m4a、wav、flac 等普通音频文件。</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); return; }
    const isAudio = (f.type || '').startsWith('audio/') || /^(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|wma|3gp|mp4|webm)$/.test(ext);
    if (!isAudio) { toast('这不是音频文件，请选 mp3、m4a、wav 等'); return; }
    if (f.size > MAX_AUDIO) { toast('音频超过 200 MB，请换一个小一些的文件'); return; }
    $('audioName').textContent = '正在检查能否播放…';
    const ok = await new Promise(res => { const a = new Audio(); const u = URL.createObjectURL(f); const done = v => { URL.revokeObjectURL(u); res(v); }; a.onloadedmetadata = () => done(true); a.onerror = () => done(false); setTimeout(() => done(null), 6000); a.preload = 'metadata'; a.src = u; });
    if (ok === false) { $('audioName').textContent = audioInfo ? esc(audioInfo.name) : '还没有音频'; openSheet(`<h3>这台手机播放不了这个文件</h3><p>「${esc(f.name)}」的格式手机浏览器不支持。建议换成 mp3 或 m4a 再上传。</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); return; }
    if (AudioCompress.needs(f)) {
      const sb = $('saveBtn'); sb.disabled = true; sb.textContent = '压缩中…';
      $('audioName').textContent = '正在压缩（' + fmtBytes(f.size) + '）… 0%';
      try {
        const r = await AudioCompress.run(f, p => { $('audioName').textContent = '正在压缩（' + fmtBytes(f.size) + '）… ' + Math.round(p * 100) + '%'; });
        pending.audio = r.file;
        $('audioName').textContent = r.compressed ? `${r.file.name}（${fmtBytes(r.before)} → ${fmtBytes(r.after)}）· 点保存后生效` : f.name + '（' + fmtBytes(f.size) + '）· 点保存后生效';
      } catch (err) {
        $('audioName').textContent = audioInfo ? esc(audioInfo.name) : '还没有音频';
        openSheet(`<h3>压缩没有成功</h3><p>${esc(err.message || err)}</p><button class="btn btn-primary btn-block" data-close>知道了</button>`);
        return;
      } finally { sb.disabled = false; sb.textContent = '保存'; }
    } else {
      pending.audio = f; $('audioName').textContent = f.name + '（' + fmtBytes(f.size) + '）· 点保存后生效';
    }
    $('audioClear').hidden = false;
  };
  $('audioClear').onclick = () => { pending.audio = null; $('audioName').textContent = '还没有音频'; $('audioClear').hidden = true; $('fAudio').value = ''; };
  $('fLyricsFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let t = await f.text(); const isLrc = /\[\d{1,2}:\d{2}/.test(t);
    if (isLrc) s.lrc = t;
    $('fLyrics').value = tidyLyrics(t); e.target.value = '';
    toast(isLrc ? '已导入，时间标记已去掉（原文件已保留）' : '已导入歌词');
  };
  $('lyrPrompt').onclick = async () => {
    const t = buildLyricsPrompt({ title: $('fTitle').value.trim(), artist: $('fArtist').value.trim(), version: $('fVersion').value.trim() });
    if (!$('fTitle').value.trim()) toast('先填歌名，AI 才知道是哪首歌');
    try { await navigator.clipboard.writeText(t); toast('提示词已复制，去 AI 那里粘贴吧'); } catch (e) { sheetText('歌词提示词', t); }
  };
  $('lyrPaste').onclick = () => openSheet(`<h3>粘贴 AI 整理的歌词</h3>
    <textarea id="lyrRaw" style="width:100%;min-height:170px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;font-size:.95rem" placeholder="把 AI 的完整回答粘贴到这里"></textarea>
    <div class="btn-row"><button class="btn btn-ghost" id="lyrClip">从剪贴板粘贴</button><button class="btn btn-primary" id="lyrCheck">检查</button></div>
    <div id="lyrPrev"></div>`, w => {
    const q = x => w.querySelector(x);
    q('#lyrClip').onclick = async () => { try { q('#lyrRaw').value = await navigator.clipboard.readText(); } catch (e) { toast('无法读取剪贴板，请长按输入框手动粘贴'); } };
    q('#lyrCheck').onclick = () => {
      let o; try { o = parseAIJSON(q('#lyrRaw').value); } catch (e) { q('#lyrPrev').innerHTML = `<p style="color:var(--danger);margin-top:12px">${esc(e.message)}</p>`; return; }
      if (o.lezhi !== 'lyrics') { q('#lyrPrev').innerHTML = `<p style="color:var(--danger);margin-top:12px">这不是歌词结果，请粘贴歌词提示词得到的回答。</p>`; return; }
      const secs = (Array.isArray(o.sections) ? o.sections : []).map(x => ({ name: String(x.name || '').trim(), lines: (Array.isArray(x.lines) ? x.lines : []).map(l => String(l).replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, '').trim()).filter(Boolean) })).filter(x => x.lines.length);
      if (o.found === false || !secs.length) { q('#lyrPrev').innerHTML = `<div class="card" style="margin-top:12px"><b>AI 没有找到可靠的歌词</b><p class="muted" style="margin:6px 0 0">${esc(o.note || '可以把歌词截图或网页上的歌词一起发给 AI，再试一次。')}</p></div>`; return; }
      const unc = new Set((Array.isArray(o.uncertain_lines) ? o.uncertain_lines : []).map(x => String(x).trim()));
      const text = secs.map(x => x.lines.join('\n')).join('\n\n');
      const total = secs.reduce((a, x) => a + x.lines.length, 0);
      const diff = (o.title && $('fTitle').value.trim() && String(o.title).trim() !== $('fTitle').value.trim()) ? `<p style="color:#A0722C">注意：AI 写的歌名是「${esc(o.title)}」，和你填的不一样，请确认是同一首歌。</p>` : '';
      q('#lyrPrev').innerHTML = `<div class="card" style="margin-top:12px">${diff}<b>${secs.length} 段 · ${total} 句</b>${o.source ? `<span class="muted"> · 来源：${esc(o.source)}</span>` : ''}
        <div style="max-height:300px;overflow:auto;margin-top:8px;line-height:1.8">${secs.map(x => `<div class="muted" style="margin-top:8px">${esc(x.name)}</div>` + x.lines.map(l => `<div${unc.has(l) ? ' style="background:#FBF1DC"' : ''}>${esc(l)}${unc.has(l) ? ' <span class="chip" style="background:#FBF1DC;color:#A0722C">不确定</span>' : ''}</div>`).join('')).join('')}</div>
        ${unc.size ? '<p class="note">标黄的句子 AI 不确定，导入后请对照原唱核对。</p>' : '<p class="note">AI 整理的歌词可能有错，导入后请对照原唱核对。</p>'}
        <button class="btn btn-primary btn-block" id="lyrUse" style="margin-top:10px">${$('fLyrics').value.trim() ? '替换现有歌词' : '填入歌词'}</button></div>`;
      q('#lyrUse').onclick = () => { $('fLyrics').value = text; closeSheet(); toast('歌词已填入，记得点保存'); $('fLyrics').scrollIntoView({ block: 'center' }); };
    };
  });
  $('chdPrompt').onclick = async () => {
    const t = buildChordsPrompt({ title: $('fTitle').value.trim(), artist: $('fArtist').value.trim(), version: $('fVersion').value.trim(), key: $('fKey').value, lyrics: $('fLyrics').value.trim() });
    if (!$('fTitle').value.trim()) toast('先填歌名，AI 才知道是哪首歌');
    try { await navigator.clipboard.writeText(t); toast('提示词已复制，去 AI 那里粘贴吧'); } catch (e) { sheetText('和弦提示词', t); }
  };
  $('chdPaste').onclick = () => openSheet(`<h3>粘贴 AI 整理的和弦</h3>
    <textarea id="chdRaw" style="width:100%;min-height:170px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;font-size:.95rem" placeholder="把 AI 的完整回答粘贴到这里"></textarea>
    <div class="btn-row"><button class="btn btn-ghost" id="chdClip">从剪贴板粘贴</button><button class="btn btn-primary" id="chdCheck">检查</button></div>
    <div id="chdPrev"></div>`, w => {
    const q = x => w.querySelector(x);
    q('#chdClip').onclick = async () => { try { q('#chdRaw').value = await navigator.clipboard.readText(); } catch (e) { toast('无法读取剪贴板，请长按输入框手动粘贴'); } };
    q('#chdCheck').onclick = () => {
      let o; try { o = parseAIJSON(q('#chdRaw').value); } catch (e) { q('#chdPrev').innerHTML = `<p style="color:var(--danger);margin-top:12px">${esc(e.message)}</p>`; return; }
      if (o.lezhi !== 'chords') { q('#chdPrev').innerHTML = `<p style="color:var(--danger);margin-top:12px">这不是和弦结果，请粘贴和弦提示词得到的回答。</p>`; return; }
      const S = v => String(v == null ? '' : v).trim();
      const secs = (Array.isArray(o.sections) ? o.sections : []).map(x => ({ name: S(x.name), prog: S(x.progression), lines: (Array.isArray(x.lines) ? x.lines : []).map(l => ({ lyric: S(l.lyric), chords: S(l.chords) })).filter(l => l.chords) })).filter(x => x.prog || x.lines.length);
      if (o.found === false || !secs.length) { q('#chdPrev').innerHTML = `<div class="card" style="margin-top:12px"><b>AI 没有找到可靠的和弦</b><p class="muted" style="margin:6px 0 0">${esc(o.note || '可以把和弦谱或吉他谱截图一起发给 AI，再试一次。')}</p></div>`; return; }
      const head = [S(o.key) ? '调：' + S(o.key) : '', S(o.capo) ? '变调夹：' + S(o.capo) : ''].filter(Boolean).join('　');
      const text = (head ? head + '\n\n' : '') + secs.map(x => `【${x.name || '段落'}】` + (x.prog ? ' ' + x.prog : '') + (x.lines.length ? '\n' + x.lines.map(l => l.chords + (l.lyric ? '　｜' + l.lyric : '')).join('\n') : '')).join('\n\n');
      const unc = (Array.isArray(o.uncertain) ? o.uncertain : []).map(S).filter(Boolean);
      const hit = S(o.key) ? matchKey(S(o.key)) : null;
      const curKey = $('fKey').value;
      q('#chdPrev').innerHTML = `<div class="card" style="margin-top:12px"><b>${secs.length} 段和弦</b>${head ? ' · ' + esc(head) : ''}${o.source ? `<span class="muted"> · 来源：${esc(o.source)}</span>` : ''}
        <pre style="white-space:pre-wrap;font-family:inherit;max-height:300px;overflow:auto;margin:8px 0 0;line-height:1.8">${esc(text)}</pre>
        ${unc.length ? `<p class="note">AI 不确定：${unc.map(esc).join('；')}</p>` : ''}
        ${hit && hit !== curKey ? `<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="chdKey" ${curKey === '不确定' ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--olive)">${curKey === '不确定' ? '同时把调性设为 ' + esc(hit) : '你填的调性是 ' + esc(curKey) + '，勾选改成 ' + esc(hit)}</label>` : ''}
        <p class="note">AI 整理的和弦可能有错，导入后请对照原谱核对。</p>
        <button class="btn btn-primary btn-block" id="chdUse" style="margin-top:10px">${$('fChords').value.trim() ? '替换现有和弦' : '填入和弦'}</button></div>`;
      q('#chdUse').onclick = () => { $('fChords').value = text; if (q('#chdKey')?.checked) $('fKey').value = hit; closeSheet(); toast('和弦已填入，记得点保存'); $('fChords').scrollIntoView({ block: 'center' }); };
    };
  });
  $('tidyBtn').onclick = () => { $('fLyrics').value = tidyLyrics($('fLyrics').value); toast('已整理：去掉多余空格和空行'); };
  $('fTitle').oninput = () => { if (!pending.cover && !s.coverFileId) $('coverPrev').innerHTML = coverHTML({ title: $('fTitle').value }, null); };
  $('cancelBtn').onclick = () => history.back();
  $('saveBtn').onclick = async () => {
    const title = $('fTitle').value.trim();
    if (!title) { toast('请先填写歌名'); $('fTitle').focus(); return; }
    const btn = $('saveBtn'); btn.disabled = true; btn.textContent = '保存中…';
    try {
      const need = (pending.audio ? pending.audio.size : 0) + (pending.cover ? pending.cover.size : 0) + pending.sheetsAdd.reduce((a, f) => a + f.size, 0);
      if (need && navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate(); if (e.quota && e.quota - e.usage < need * 1.2) { toast('手机给乐知的空间不够了，请先清理一些内容'); btn.disabled = false; btn.textContent = '保存'; return; }
      }
      Object.assign(s, { title, artist: $('fArtist').value.trim(), version: $('fVersion').value.trim(), key: $('fKey').value, link: $('fLink').value.trim(), lyrics: $('fLyrics').value.replace(/\s+$/, ''), chords: $('fChords').value.replace(/\s+$/, '') });
      if (pending.cover) { if (s.coverFileId) await DB.del('files', s.coverFileId); s.coverFileId = await Songs.putFile(compressible(pending.cover) ? await shrinkImage(pending.cover, 600) : pending.cover, pending.cover.name, 'cover', s.id); }
      else if (pending.cover === null && s.coverFileId) { await DB.del('files', s.coverFileId); s.coverFileId = null; }
      if (pending.audio) { if (s.audioFileId) await DB.del('files', s.audioFileId); s.audioFileId = await Songs.putFile(pending.audio, pending.audio.name, 'audio', s.id); }
      else if (pending.audio === null && s.audioFileId) { await DB.del('files', s.audioFileId); s.audioFileId = null; }
      for (const fid of pending.sheetsRemove) { await DB.del('files', fid); }
      s.sheetFileIds = sheetList.filter(x => !pending.sheetsRemove.includes(x));
      for (const f of pending.sheetsAdd) s.sheetFileIds.push(await Songs.putFile(f, f.name, 'sheet', s.id));
      await Songs.save(s);
      toast(isNew ? '已添加《' + title + '》' : '已保存');
      location.replace('#/song/' + encodeURIComponent(s.id));
    } catch (e) { toast('保存失败：' + (e.message || e)); btn.disabled = false; btn.textContent = '保存'; }
  };
}
function tidyLyrics(t) {
  return t.replace(/\r/g, '').split('\n')
    .map(l => l.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, '').replace(/^\[(ti|ar|al|by|offset|re|ve|length):.*\]$/i, '').replace(/[ \t\u3000]+/g, ' ').trim())
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function compressible(f) { return /^image\/(jpeg|png|webp)$/.test(f.type) && f.size > 300 * 1024; }
function shrinkImage(file, max) {
  return new Promise(res => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => res(b || file), 'image/jpeg', .86); };
    img.onerror = () => { URL.revokeObjectURL(u); res(file); };
    img.src = u;
  });
}

/* ---------- 详情 ---------- */
async function renderSongDetail(v) {
  const { id } = parseHash();
  const s = await Songs.get(id);
  if (!s) { v.innerHTML = `<div class="empty"><b>找不到这首歌</b>可能已经删除。</div><a class="btn btn-ghost btn-block" href="#/songs" style="margin-top:14px">回到我的歌曲</a>`; return; }
  // 浏览即「已查看」（不算练习）
  s.lastOpenAt = nowISO();
  if (!s.status || s.status === 'none') s.status = 'viewed';
  await DB.put('songs', s);
  { const tb = document.getElementById('topTitle').querySelector('button'); if (tb) tb.textContent = '‹ ' + s.title; }

  const coverURL = trackURL(await Songs.fileURL(s.coverFileId));
  const cp = Songs.completeness(s), n = cp.filter(x => x.ok).length;
  const notes = (await DB.all('notes')).filter(x => x.songId === s.id && !x.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const works = (await DB.all('works')).filter(w => w.songId === s.id && !w.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const diffs = s.difficulties || [];
  const lines = (s.lyrics || '').split('\n').filter(l => l.trim()).length;
  const paras = (s.lyrics || '').trim() ? (s.lyrics.trim().split(/\n\s*\n/).length) : 0;

  v.innerHTML = `
    <div class="song-head">${coverHTML(s, coverURL, true)}
      <div style="flex:1;min-width:0"><h1>${esc(s.title)}</h1><div class="meta">${esc(s.artist || '未填歌手')}${s.version ? ' · ' + esc(s.version) : ''}${s.key && s.key !== '不确定' ? ' · ' + esc(s.key) + ' 调' : ''}</div>
      <div style="margin-top:6px">${statusChip(s.status)}</div></div>
      <button class="icon-btn ${s.fav ? 'on' : ''}" id="favBtn" aria-label="收藏">${s.fav ? '<span class="star">★</span>' : '☆'}</button>
    </div>

    <div class="act-grid">
      <button class="act primary" id="learnBtn"><span class="ic">${ICON.mic}</span><b>歌曲学习</b><small>${s.lineState && Object.keys(s.lineState).length ? '继续上次的位置' : '分析 · 逐句 · 专项 · 完整演唱'}</small></button>
      <button class="act" id="playAlongBtn"><span class="ic">${ICON.piano}</span><b>弹唱学习</b><small>${s.chords ? '和弦已就绪' : '需要先补和弦'}</small></button>
    </div>

    ${s.audioFileId ? `<div class="card" style="margin-top:12px"><h3 class="ct">原唱音频</h3><audio id="origAudio" controls preload="metadata"></audio></div>` : ''}

    <div class="card" style="margin-top:12px">
      <h3 class="ct">学习进度</h3>
      <div class="status-seg" id="statusSeg">${['viewed', 'practicing', 'practiced'].map(k => `<button data-s="${k}" class="${s.status === k ? 'on' : ''}">${STATUS[k].name}<small>${STATUS[k].tip}</small></button>`).join('')}</div>
      <p class="note">开始练习后会自动更新，也可以自己点选修改。</p>
    </div>

    ${aiCardsHTML(s)}

    <div class="card">
      <h3 class="ct">歌曲资料 <button class="mini-btn" id="editBtn">编辑</button></h3>
      <div class="muted">资料完整度 ${n}/${cp.length}</div>
      <div class="bar"><i style="width:${n / cp.length * 100}%"></i></div>
      <div class="complete">${cp.map(x => `<div class="cp ${x.ok ? 'y' : 'n'}"><span class="mk">${x.ok ? '✓' : '+'}</span><div style="flex:1"><b>${x.name}${x.ok ? '' : '（未添加）'}</b><small>${x.ok ? x.gives : '补上后' + x.gives.replace(/^可以/, '就可以')}</small></div>${x.ok ? '' : `<button class="mini-btn" data-fill="${x.k}">补充</button>`}</div>`).join('')}
        <div class="cp n"><span class="mk">♪</span><div style="flex:1"><b>钢琴旋律示范</b><small>需要人工确认过的旋律数据，这首歌暂未开放</small></div></div>
      </div>
      ${s.link ? `<div style="margin-top:12px"><a class="mini-btn" style="display:inline-grid;place-items:center" href="${esc(s.link)}" target="_blank" rel="noopener">打开歌曲链接 ↗</a></div>` : ''}
    </div>

    ${s.lyrics ? `<div class="card"><h3 class="ct">歌词 <span class="muted">${paras} 段 · ${lines} 句</span></h3><div class="lyrics" id="lyricsBox">${esc(s.lyrics)}</div><button class="mini-btn" id="lyricsMore" style="margin-top:8px">展开全部</button></div>` : ''}

    ${s.sheetFileIds && s.sheetFileIds.length ? `<div class="card"><h3 class="ct">乐谱 <span class="muted">${s.sheetFileIds.length} 份</span></h3><div class="sheets" id="sheetView"></div></div>` : ''}

    <div class="card">
      <h3 class="ct">难点清单 <span class="muted">${diffs.filter(d => !d.done).length} 个待解决</span></h3>
      <div id="diffList">${diffs.length ? '' : '<div class="muted">唱着觉得难的地方记下来，例如「副歌高音上不去」。</div>'}</div>
      <div class="add-line"><input id="diffIn" maxlength="80" placeholder="记一个难点"><button class="btn btn-soft" id="diffAdd" style="min-height:50px;padding:0 18px">添加</button></div>
    </div>

    <div class="card">
      <h3 class="ct">歌曲笔记 <button class="mini-btn" id="noteAdd">+ 写笔记</button></h3>
      <div id="noteList">${notes.length ? '' : '<div class="muted">学这首歌的心得、老师的提醒，都可以写在这里。</div>'}</div>
    </div>

    <div class="card">
      <h3 class="ct">我的作品 <span class="muted">${works.length} 段</span></h3>
      <div id="workList">${works.length ? '' : '<div class="muted">在歌曲学习里录下的演唱会保存在这里。</div>'}</div>
    </div>

    <button class="btn btn-ghost btn-block" id="delSong" style="margin-top:20px;color:var(--danger)">删除这首歌</button>
    <p class="note" style="text-align:center">删除后放进回收站，30 天内可以恢复。</p>`;

  const $ = x => document.getElementById(x);
  // 原唱
  if (s.audioFileId) { const u = trackURL(await Songs.fileURL(s.audioFileId)); const au = $('origAudio'); if (u) { au.src = u; Sound.track(au); } else au.outerHTML = '<div class="muted">音频文件读取失败，请重新上传</div>'; }
  // 收藏
  $('favBtn').onclick = async () => { s.fav = !s.fav; await Songs.save(s); const b = $('favBtn'); b.classList.toggle('on', s.fav); b.innerHTML = s.fav ? '<span class="star">★</span>' : '☆'; toast(s.fav ? '已收藏' : '已取消收藏'); };
  // 状态
  $('statusSeg').querySelectorAll('button').forEach(b => b.onclick = async () => { s.status = b.dataset.s; await Songs.save(s); $('statusSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); document.querySelector('.song-head .chip').outerHTML = statusChip(s.status); toast('已改为「' + STATUS[s.status].name + '」'); });
  bindAICards(v, s);
  $('editBtn').onclick = () => location.hash = '#/song-edit/' + encodeURIComponent(s.id);
  v.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => location.hash = '#/song-edit/' + encodeURIComponent(s.id) + '?focus=' + ({ lyrics: 'lyrics', audio: 'audio', chords: 'chords', key: 'key', sheet: 'sheet' }[b.dataset.fill]));
  $('learnBtn').onclick = () => { location.hash = '#/learn/' + encodeURIComponent(s.id); };
  $('playAlongBtn').onclick = () => openSheet(`<h3>弹唱学习</h3><p>虚拟钢琴、和弦和节拍器在阶段 5 完成。${s.chords ? '' : '先在「编辑」里补上和弦，到时就能直接用。'}</p><button class="btn btn-primary btn-block" data-close>知道了</button>`);
  if ($('lyricsMore')) { const box = $('lyricsBox'); if (box.scrollHeight <= 262) { $('lyricsMore').hidden = true; box.classList.add('open'); } $('lyricsMore').onclick = () => { box.classList.toggle('open'); $('lyricsMore').textContent = box.classList.contains('open') ? '收起' : '展开全部'; }; }
  if ($('sheetView')) {
    const cells = [];
    for (const fid of s.sheetFileIds) { const f = await DB.get('files', fid); if (!f) continue; const u = trackURL(URL.createObjectURL(f.blob)); cells.push(`<a href="${u}" target="_blank" rel="noopener">${f.type.startsWith('image/') ? `<img src="${u}" alt="">` : '📄<br>' + esc(f.name)}</a>`); }
    $('sheetView').innerHTML = cells.join('');
  }

  // 难点清单
  function paintDiffs() {
    const box = $('diffList');
    if (!s.difficulties.length) { box.innerHTML = '<div class="muted">唱着觉得难的地方记下来，例如「副歌高音上不去」。</div>'; return; }
    const sorted = [...s.difficulties].sort((a, b) => (a.done - b.done) || b.createdAt.localeCompare(a.createdAt));
    box.innerHTML = sorted.map(d => `<div class="item ${d.done ? 'done' : ''}"><button class="check ${d.done ? 'on' : ''}" data-tg="${d.id}" aria-label="标记解决">${d.done ? '✓' : ''}</button><div class="grow">${esc(d.text)}${d.tip ? `<span class="when">提示：${esc(d.tip)}</span>` : ''}<span class="when">${d.done ? '已解决' : (d.source === 'ai' ? 'AI 建议 · ' : '记于 ') + fmtWhen(d.createdAt)}</span></div><button class="mini-btn danger" data-dl="${d.id}">删除</button></div>`).join('');
    box.querySelectorAll('[data-tg]').forEach(b => b.onclick = async () => { const d = s.difficulties.find(x => x.id === b.dataset.tg); d.done = !d.done; await Songs.save(s); paintDiffs(); });
    box.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => { s.difficulties = s.difficulties.filter(x => x.id !== b.dataset.dl); await Songs.save(s); paintDiffs(); });
    document.querySelector('#diffList').closest('.card').querySelector('.ct .muted').textContent = s.difficulties.filter(d => !d.done).length + ' 个待解决';
  }
  s.difficulties = s.difficulties || [];
  paintDiffs();
  const addDiff = async () => { const t = $('diffIn').value.trim(); if (!t) return; s.difficulties.push({ id: uid('d'), text: t, done: false, createdAt: nowISO() }); await Songs.save(s); $('diffIn').value = ''; paintDiffs(); };
  $('diffAdd').onclick = addDiff; $('diffIn').onkeydown = e => { if (e.key === 'Enter') addDiff(); };

  // 笔记
  function paintNotes() {
    const box = $('noteList');
    if (!notes.length) { box.innerHTML = '<div class="muted">学这首歌的心得、老师的提醒，都可以写在这里。</div>'; return; }
    box.innerHTML = notes.map(nn => `<div class="item"><div class="grow">${esc(nn.text)}<span class="when">${fmtWhen(nn.updatedAt || nn.createdAt)}</span></div><button class="mini-btn" data-ed="${nn.id}">编辑</button></div>`).join('');
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => noteSheet(notes.find(x => x.id === b.dataset.ed)));
  }
  function noteSheet(nn) {
    openSheet(`<h3>${nn ? '编辑笔记' : '写笔记'}</h3><textarea id="noteTx" style="width:100%;min-height:180px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;font-size:1rem;line-height:1.7" placeholder="例如：第二段换气放在「深」字后面">${esc(nn ? nn.text : '')}</textarea>
      <div class="btn-row">${nn ? '<button class="btn btn-danger" id="noteDel">删除</button>' : '<button class="btn btn-ghost" data-close>取消</button>'}<button class="btn btn-primary" id="noteSave">保存</button></div>`, w => {
      w.querySelector('#noteSave').onclick = async () => {
        const t = w.querySelector('#noteTx').value.trim(); if (!t) { toast('笔记还是空的'); return; }
        if (nn) { nn.text = t; nn.updatedAt = nowISO(); await DB.put('notes', nn); }
        else { const x = { id: uid('note'), songId: s.id, text: t, createdAt: nowISO(), updatedAt: nowISO() }; await DB.put('notes', x); notes.unshift(x); }
        closeSheet(); paintNotes(); toast('笔记已保存');
      };
      const del = w.querySelector('#noteDel');
      if (del) del.onclick = async () => { if (!confirm('删除这条笔记？')) return; await DB.del('notes', nn.id); notes.splice(notes.indexOf(nn), 1); closeSheet(); paintNotes(); toast('已删除'); };
      setTimeout(() => w.querySelector('#noteTx').focus(), 200);
    });
  }
  paintNotes();
  $('noteAdd').onclick = () => noteSheet(null);

  // 作品
  if (works.length) {
    $('workList').innerHTML = works.slice(0, 20).map(w => `<div class="item"><button class="play-round" data-wp="${w.id}" aria-label="播放">${ICON.play}</button><div class="grow">${esc(w.title || '我的演唱')}<span class="when">${w.lineText ? '「' + esc(w.lineText) + '」 · ' : ''}${fmtDur(w.dur)} · ${fmtWhen(w.createdAt)}${w.note ? ' · ' + esc(w.note) : ''}</span></div></div>`).join('');
    let wa = null; const wstop = () => { if (wa) { wa.pause(); URL.revokeObjectURL(wa.src); wa = null; } $('workList').querySelectorAll('[data-wp]').forEach(b => b.innerHTML = ICON.play); };
    Sound.onStop(wstop);
    $('workList').querySelectorAll('[data-wp]').forEach(b => b.onclick = () => { const on = wa && wa._id === b.dataset.wp; Sound.stopAll(); wstop(); if (on) return; const w = works.find(x => x.id === b.dataset.wp); if (!w || !w.blob) { toast('这段录音的音频不在本机'); return; } wa = Sound.track(new Audio(URL.createObjectURL(w.blob))); wa._id = w.id; b.innerHTML = ICON.pause; wa.onended = wstop; wa.play().catch(() => { wstop(); toast('无法播放'); }); });
  }

  // 删除 → 回收站
  $('delSong').onclick = () => openSheet(`<h3>删除《${esc(s.title)}》？</h3><p>歌曲会放进回收站，30 天内可以恢复。这首歌的录音作品不会被删除。</p>
    <div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-danger" id="confirmDel">删除</button></div>`, w => {
    w.querySelector('#confirmDel').onclick = async () => {
      s.deleted = true; s.deletedAt = nowISO(); await DB.put('songs', s);
      await DB.put('trash', { id: 'trash_' + s.id, kind: 'song', refId: s.id, title: s.title, deletedAt: s.deletedAt, expireAt: new Date(Date.now() + 30 * 864e5).toISOString(), createdAt: s.deletedAt });
      const last = LS.get('lastLearn'); if (last && last.id === s.id) LS.del('lastLearn');
      closeSheet(); toast('已移到回收站'); location.replace('#/songs');
    };
  });
}
