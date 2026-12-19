/* 阶段 6：我的 —— 我的作品 · 学习记录（含 App 外练习）· 回收站（30 天）· 备份与恢复（JSON 普通备份 / ZIP 完整备份，自写打包，无第三方库） */

/* ---------- 统一回收站 ---------- */
const Trash = {
  storeOf(t) { return t.store || ({ song: 'songs', work: 'works', note: 'notes', record: 'records' })[t.kind] || t.kind; },
  async put(store, item, title) {
    item.deleted = true; item.deletedAt = nowISO(); await DB.put(store, item);
    await DB.put('trash', { id: 'trash_' + store + '_' + item.id, store, kind: store, refId: item.id, title: title || item.title || '', deletedAt: item.deletedAt, expireAt: new Date(Date.now() + 30 * 864e5).toISOString(), createdAt: item.deletedAt });
  },
  async restore(t) {
    const store = this.storeOf(t), it = await DB.get(store, t.refId);
    if (it) { delete it.deleted; delete it.deletedAt; await DB.put(store, it); }
    await DB.del('trash', t.id);
  },
  async purge(t) {
    const store = this.storeOf(t), it = await DB.get(store, t.refId);
    if (store === 'songs' && it) { for (const f of [it.audioFileId, it.coverFileId, ...(it.sheetFileIds || [])]) if (f) await DB.del('files', f); }
    await DB.del(store, t.refId); await DB.del('trash', t.id);
  },
  async sweep() { try { const now = nowISO(); for (const t of await DB.all('trash')) if (t.expireAt && t.expireAt < now) await this.purge(t); } catch (e) {} }
};
const TRASH_KIND = { songs: '歌曲', works: '录音作品', notes: '笔记', records: '学习记录' };

/* ---------- 我的作品 ---------- */
const WORK_KIND = { full: '完整演唱', piano: '弹唱 / 钢琴', line: '单句录音' };
async function renderWorks(v) {
  const f = parseHash().q.get('k') || 'all';
  const all = (await DB.all('works')).filter(w => !w.deleted).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const ws = f === 'all' ? all : all.filter(w => (w.kind || 'full') === f);
  const kinds = ['all', ...Object.keys(WORK_KIND).filter(k => all.some(w => (w.kind || 'full') === k))];
  v.innerHTML = `<div class="hello"><h1>我的作品</h1><p>${all.length ? `一共 ${all.length} 段录音，${fmtBytes(all.reduce((n, w) => n + (w.blob ? w.blob.size : 0), 0))}。` : '在完整演唱或弹唱空间录下来的声音，都会放在这里。'}</p></div>
    ${kinds.length > 2 ? `<div class="chips-row">${kinds.map(k => `<a class="fchip ${k === f ? 'on' : ''}" href="#/works?k=${k}">${k === 'all' ? '全部' : WORK_KIND[k]}</a>`).join('')}</div>` : ''}
    <div class="card" id="wl">${ws.length ? ws.map(w => `<div class="item"><button class="play-round" data-p="${w.id}" aria-label="播放">${ICON.play}</button><div class="grow"><b>${esc(w.songTitle ? '《' + w.songTitle + '》' : w.title || '我的演唱')}</b><span class="when">${WORK_KIND[w.kind || 'full'] || ''}${w.mode === 'acc' ? ' · 带伴奏' : w.mode === 'quiet' ? ' · 清唱' : ''} · ${fmtDur(w.dur)} · ${fmtWhen(w.createdAt)}${w.note ? '<br>' + esc(w.note) : ''}</span></div><button class="mini-btn" data-m="${w.id}">更多</button></div>`).join('') : '<div class="empty">还没有录音作品。</div>'}</div>`;
  const find = id => ws.find(x => x.id === id);
  v.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const w = find(b.dataset.p); Mini.play(w.blob, (w.songTitle ? '《' + w.songTitle + '》' : '') + (w.title || '我的演唱')); });
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const w = find(b.dataset.m);
    openSheet(`<h3>${esc(w.songTitle ? '《' + w.songTitle + '》' : w.title || '录音')}</h3><p class="muted">${fmtWhen(w.createdAt)} · ${fmtDur(w.dur)}${w.blob ? ' · ' + fmtBytes(w.blob.size) : ''}</p>
      <label class="muted">备注</label><input id="wn" maxlength="60" value="${esc(w.note || '')}" placeholder="例如：副歌稳多了" style="width:100%;min-height:50px;border:1px solid #D9D6E3;border-radius:14px;padding:0 12px;margin:6px 0 4px">
      <div class="btn-row"><button class="btn btn-primary" id="wSave">保存备注</button><button class="btn btn-ghost" id="wDown">存到手机</button></div>
      <div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost" id="wDel" style="color:var(--danger)">删除（放进回收站）</button></div>`, sw => {
      sw.querySelector('#wSave').onclick = async () => { w.note = sw.querySelector('#wn').value.trim(); await DB.put('works', w); closeSheet(); toast('已保存'); route(); };
      sw.querySelector('#wDown').onclick = () => { if (!w.blob) { toast('音频不在本机'); return; } downloadBlob(w.blob, `乐知-${(w.songTitle || w.title || '录音').replace(/[\\/:*?"<>|]/g, '')}-${(w.createdAt || '').slice(0, 10)}.${extOf(w.blob.type)}`); };
      sw.querySelector('#wDel').onclick = async () => { Mini.stop(); await Trash.put('works', w, (w.songTitle ? '《' + w.songTitle + '》' : '') + (w.title || '录音')); closeSheet(); toast('已放进回收站，30 天内可恢复'); route(); };
    });
  });
}
function extOf(type) { return /mp4|aac|m4a/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : /mpeg|mp3/.test(type) ? 'mp3' : /wav/.test(type) ? 'wav' : 'webm'; }
function downloadBlob(blob, name) { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

/* ---------- 学习记录 ---------- */
const REC_KIND = { song: '歌曲', course: '基础课', practice: '随心练习', piano: '弹唱', offline: 'App 外' };
function recStartAt(r) { return r.startedAt || r.startAt || r.createdAt; }
function recEnd(r) { const s = new Date(recStartAt(r)).getTime(); const e = new Date(r.endedAt || r.updatedAt || r.createdAt).getTime(); return new Date(e > s + 1000 ? e : s + (r.seconds || 0) * 1000); }
function recTitle(r) { return r.kind === 'song' ? '《' + (r.songTitle || '歌曲') + '》' : r.kind === 'offline' ? (r.title || 'App 外练习') : (r.title || REC_KIND[r.kind] || '练习'); }
function hm(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function fmtMin(sec) { const m = Math.round((sec || 0) / 60); return m < 60 ? m + ' 分钟' : Math.floor(m / 60) + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分' : ''); }
async function renderRecords(v) {
  const recs = (await DB.all('records')).filter(r => !r.deleted && recStartAt(r)).sort((a, b) => recStartAt(b).localeCompare(recStartAt(a)));
  const now = new Date(), wd = (now.getDay() + 6) % 7, wk0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd);
  const week = recs.filter(r => new Date(recStartAt(r)) >= wk0), wkSec = week.reduce((n, r) => n + (r.seconds || 0), 0);
  const wkDays = new Set(week.map(r => recStartAt(r).slice(0, 10))).size, total = recs.reduce((n, r) => n + (r.seconds || 0), 0);
  const groups = []; recs.forEach(r => { const d = new Date(recStartAt(r)); const key = d.toDateString(); let g = groups.find(x => x.key === key); if (!g) { g = { key, d, items: [] }; groups.push(g); } g.items.push(r); });
  const dayName = d => { const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()), x = new Date(d.getFullYear(), d.getMonth(), d.getDate()), diff = Math.round((t - x) / 864e5); return diff === 0 ? '今天' : diff === 1 ? '昨天' : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + '周' + '日一二三四五六'[d.getDay()]; };
  v.innerHTML = `<div class="hello"><h1>学习记录</h1><p>只记你练了什么、练了多久，不打分。</p></div>
    <div class="stat3"><div><b>${fmtMin(wkSec)}</b><span>本周练习</span></div><div><b>${wkDays} 天</b><span>本周练过</span></div><div><b>${fmtMin(total)}</b><span>累计</span></div></div>
    <button class="btn btn-soft btn-block" id="addOff" style="margin-top:12px">+ 补充 App 外的练习</button>
    ${groups.length ? groups.slice(0, 60).map(g => `<div class="sec-title"><h2>${dayName(g.d)}</h2><span class="muted" style="font-size:.85rem">${fmtMin(g.items.reduce((n, r) => n + (r.seconds || 0), 0))}</span></div><div class="card">${g.items.map(r => `<button class="item rec-item" data-r="${r.id}"><span class="chip">${REC_KIND[r.kind] || '练习'}</span><div class="grow"><b>${esc(recTitle(r))}</b><span class="when">${hm(new Date(recStartAt(r)))}–${hm(recEnd(r))} · 练了 ${fmtMin(r.seconds)}${r.note ? ' · ' + esc(r.note) : ''}</span></div></button>`).join('')}</div>`).join('') : '<div class="card" style="margin-top:14px"><div class="empty">还没有学习记录。学歌、上课、做练习都会自动记下来（超过 15 秒才记）。</div></div>'}`;
  document.getElementById('addOff').onclick = () => offlineSheet();
  v.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    const r = recs.find(x => x.id === b.dataset.r);
    const extra = r.kind === 'song' ? `<p>练了 ${(r.lines || []).length} 句 · 听了 ${r.plays || 0} 遍 · 录了 ${r.recs || 0} 次</p>` : '';
    openSheet(`<h3>${esc(recTitle(r))}</h3><p class="muted">${REC_KIND[r.kind] || ''} · ${dayName(new Date(recStartAt(r)))} ${hm(new Date(recStartAt(r)))}–${hm(recEnd(r))} · ${fmtMin(r.seconds)}</p>${extra}
      <label class="muted">备注</label><input id="rn" maxlength="80" value="${esc(r.note || '')}" style="width:100%;min-height:50px;border:1px solid #D9D6E3;border-radius:14px;padding:0 12px;margin:6px 0 4px">
      <div class="btn-row"><button class="btn btn-primary" id="rSave">保存</button><button class="btn btn-ghost" id="rDel" style="color:var(--danger)">删除</button></div>`, sw => {
      sw.querySelector('#rSave').onclick = async () => { r.note = sw.querySelector('#rn').value.trim(); await DB.put('records', r); closeSheet(); toast('已保存'); route(); };
      sw.querySelector('#rDel').onclick = async () => { await Trash.put('records', r, recTitle(r) + ' 的学习记录'); closeSheet(); toast('已放进回收站'); route(); };
    });
  });
}
function offlineSheet() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const inp = 'width:100%;min-height:50px;border:1px solid #D9D6E3;border-radius:14px;padding:0 12px;margin:6px 0 10px;background:#fff';
  openSheet(`<h3>补充 App 外的练习</h3><p class="muted">比如去 KTV、上声乐课、自己在家唱。</p>
    <label class="muted">练了什么</label><input id="oT" maxlength="30" placeholder="例如：声乐课 / KTV 唱了 5 首" style="${inp}">
    <div style="display:flex;gap:10px"><div style="flex:1"><label class="muted">日期</label><input id="oD" type="date" value="${today}" max="${today}" style="${inp}"></div><div style="flex:1"><label class="muted">开始时间</label><input id="oS" type="time" value="${pad(d.getHours())}:00" style="${inp}"></div></div>
    <label class="muted">练了多久（分钟）</label><input id="oM" type="number" min="1" max="600" value="30" inputmode="numeric" style="${inp}">
    <label class="muted">备注（可不填）</label><input id="oN" maxlength="80" style="${inp}">
    <div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="oSave">保存</button></div>`, w => {
    w.querySelector('#oSave').onclick = async () => {
      const t = w.querySelector('#oT').value.trim(), m = +w.querySelector('#oM').value;
      if (!t) { toast('写一下练了什么'); return; } if (!(m > 0 && m <= 600)) { toast('时长填 1 到 600 分钟'); return; }
      const st = new Date(w.querySelector('#oD').value + 'T' + (w.querySelector('#oS').value || '00:00'));
      if (isNaN(st)) { toast('日期或时间不对'); return; }
      const iso = st.toISOString(), end = new Date(st.getTime() + m * 60000).toISOString();
      await DB.put('records', { id: uid('rec'), kind: 'offline', title: t, note: w.querySelector('#oN').value.trim(), seconds: m * 60, startedAt: iso, endedAt: end, createdAt: iso, updatedAt: end, manual: true });
      closeSheet(); toast('已记下'); route();
    };
  });
}

/* ---------- 回收站 ---------- */
async function renderTrash(v) {
  const ts = (await DB.all('trash')).sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  const left = t => Math.max(0, Math.ceil((new Date(t.expireAt) - Date.now()) / 864e5));
  v.innerHTML = `<div class="hello"><h1>回收站</h1><p>删除的内容在这里保留 30 天，到期自动清除。</p></div>
    <div class="card">${ts.length ? ts.map(t => `<div class="item"><span class="chip">${TRASH_KIND[Trash.storeOf(t)] || '内容'}</span><div class="grow"><b>${esc(t.title || '未命名')}</b><span class="when">${fmtWhen(t.deletedAt)} 删除 · 还剩 ${left(t)} 天</span></div><button class="mini-btn" data-rs="${t.id}">恢复</button></div>`).join('') : '<div class="empty">回收站是空的。</div>'}</div>
    ${ts.length ? '<button class="btn btn-ghost btn-block" id="tClear" style="margin-top:14px;color:var(--danger)">清空回收站</button><p class="note" style="text-align:center">点某一条可以永久删除。</p>' : ''}`;
  v.querySelectorAll('[data-rs]').forEach(b => b.onclick = async e => { e.stopPropagation(); await Trash.restore(ts.find(t => t.id === b.dataset.rs)); toast('已恢复'); route(); });
  v.querySelectorAll('.item').forEach((it, i) => it.querySelector('.grow').onclick = () => {
    const t = ts[i];
    openSheet(`<h3>永久删除？</h3><p>「${esc(t.title)}」删除后不能再恢复。</p><div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-danger" id="pDel">永久删除</button></div>`, w => { w.querySelector('#pDel').onclick = async () => { await Trash.purge(t); closeSheet(); toast('已永久删除'); route(); }; });
  });
  const c = document.getElementById('tClear');
  if (c) c.onclick = () => openSheet(`<h3>清空回收站？</h3><p>里面的 ${ts.length} 项会永久删除，不能恢复。</p><div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-danger" id="cAll">清空</button></div>`, w => { w.querySelector('#cAll').onclick = async () => { for (const t of ts) await Trash.purge(t); closeSheet(); toast('回收站已清空'); route(); }; });
}

/* ---------- ZIP：自写，只用「存储」方式打包（录音本来就是压缩格式），读取时也支持 deflate ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8, c = 0xFFFFFFFF) { for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return c; }
async function makeZip(entries, onProg) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0, i = 0;
  const dt = new Date(), dosT = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), dosD = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
  for (const e of entries) {
    const name = enc.encode(e.name), blob = e.data instanceof Blob ? e.data : new Blob([e.data]);
    const u8 = new Uint8Array(await blob.arrayBuffer()), crc = (crc32(u8) ^ 0xFFFFFFFF) >>> 0, size = u8.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true);
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, name, blob);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dosT, true); c.setUint16(14, dosD, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, name);
    off += 30 + name.length + size; i++; onProg && onProg(i, entries.length);
  }
  const cdSize = central.reduce((n, p) => n + (p.byteLength ?? p.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
async function readZip(file) {
  const tailLen = Math.min(file.size, 65557), tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let p = -1; for (let k = tailLen - 22; k >= 0; k--) if (tail.getUint32(k, true) === 0x06054b50) { p = k; break; }
  if (p < 0) throw new Error('这不是一个有效的 ZIP 文件');
  const n = tail.getUint16(p + 10, true), cdSize = tail.getUint32(p + 12, true), cdOff = tail.getUint32(p + 16, true);
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), dec = new TextDecoder(), out = {};
  let q = 0;
  for (let k = 0; k < n; k++) {
    if (cd.getUint32(q, true) !== 0x02014b50) throw new Error('ZIP 文件已损坏');
    const method = cd.getUint16(q + 10, true), csize = cd.getUint32(q + 20, true), nl = cd.getUint16(q + 28, true), xl = cd.getUint16(q + 30, true), cl = cd.getUint16(q + 32, true), lo = cd.getUint32(q + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, q + 46, nl)); q += 46 + nl + xl + cl;
    out[name] = async () => {
      const lh = new DataView(await file.slice(lo, lo + 30).arrayBuffer()); const start = lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      const raw = file.slice(start, start + csize);
      if (method === 0) return raw;
      if (method === 8 && window.DecompressionStream) return await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      throw new Error('不支持这种压缩方式');
    };
  }
  return out;
}

/* ---------- 备份与恢复 ---------- */
const BK_STORES = ['songs', 'works', 'records', 'notes', 'trash', 'ai', 'files'];
function lsDump() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('lezhi.')) o[k.slice(6)] = localStorage.getItem(k); } return o; }
async function buildBackup(full, onProg) {
  const data = { app: '乐知', format: 'lezhi-backup', version: 1, appVer: APP_VER, full, createdAt: nowISO(), settings: lsDump(), stores: {} }, media = [];
  for (const st of BK_STORES) {
    const items = await DB.all(st);
    data.stores[st] = items.map(x => {
      const c = Object.assign({}, x);
      if (c.blob instanceof Blob) { if (full) { const fn = `media/${st}/${c.id}.${extOf(c.blob.type || c.type || c.mime || '')}`; media.push({ name: fn, data: c.blob }); c.blobFile = fn; c.blobType = c.blob.type; } c.blobSize = c.blob.size; delete c.blob; c.blobMissing = !full; }
      return c;
    });
  }
  if (!full) delete data.stores.files;
  const json = JSON.stringify(data);
  if (!full) return { blob: new Blob([json], { type: 'application/json' }), data, media };
  const zip = await makeZip([{ name: 'lezhi-backup.json', data: new TextEncoder().encode(json) }, ...media], onProg);
  return { blob: zip, data, media };
}
async function parseBackup(file) {
  let data, zip = null;
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) { zip = await readZip(file); if (!zip['lezhi-backup.json']) throw new Error('这个 ZIP 不是乐知的完整备份'); data = JSON.parse(await (await zip['lezhi-backup.json']()).text()); }
  else data = JSON.parse(await file.text());
  if (!data || data.format !== 'lezhi-backup' || !data.stores) throw new Error('这不是乐知的备份文件');
  return { data, zip };
}
async function restoreBackup({ data, zip }, mode, onProg) {
  if (mode === 'replace') { for (const st of BK_STORES) for (const x of await DB.all(st)) await DB.del(st, x.id); }
  let n = 0, skipped = 0; const total = Object.values(data.stores).reduce((a, b) => a + b.length, 0);
  for (const [st, items] of Object.entries(data.stores)) {
    if (!BK_STORES.includes(st)) continue;
    for (const x of items) {
      n++; onProg && onProg(n, total);
      if (mode === 'merge') { const old = await DB.get(st, x.id); if (old && (old.updatedAt || old.createdAt || '') >= (x.updatedAt || x.createdAt || '')) { skipped++; continue; } }
      const c = Object.assign({}, x);
      if (c.blobFile) { if (zip && zip[c.blobFile]) { const b = await zip[c.blobFile](); c.blob = new Blob([b], { type: c.blobType || '' }); } }
      delete c.blobFile; delete c.blobType; delete c.blobMissing; delete c.blobSize;
      if (st === 'works' && !c.blob && mode === 'merge') { const old = await DB.get(st, x.id); if (old && old.blob) c.blob = old.blob; }
      await DB.put(st, c);
    }
  }
  if (mode === 'replace') { Object.keys(lsDump()).forEach(k => LS.del(k)); }
  Object.entries(data.settings || {}).forEach(([k, val]) => { if (mode === 'replace' || localStorage.getItem('lezhi.' + k) === null) localStorage.setItem('lezhi.' + k, val); });
  return { n, skipped };
}
function backupSummary(d) {
  const s = d.stores, c = k => (s[k] || []).filter(x => !x.deleted).length;
  return [['歌曲', c('songs')], ['录音作品', c('works')], ['学习记录', c('records')], ['笔记', c('notes')], ['AI 记录', c('ai')], ['回收站', (s.trash || []).length]];
}

async function renderBackup(v) {
  let usage = '', quota = '', persisted = false;
  try { const e = await navigator.storage.estimate(); usage = fmtBytes(e.usage); quota = fmtBytes(e.quota); persisted = await navigator.storage.persisted(); } catch (e) {}
  const works = (await DB.all('works')).filter(w => w.blob), files = await DB.all('files');
  const mediaSize = works.reduce((n, w) => n + w.blob.size, 0) + files.reduce((n, f) => n + (f.blob ? f.blob.size : 0), 0);
  const last = LS.get('lastBackup', null);
  v.innerHTML = `<div class="hello"><h1>备份与恢复</h1><p>数据只存在这台手机上。换手机、清理浏览器数据前，先备份一份。</p></div>
    <div class="card"><div class="opt" style="margin-top:0"><span>已用空间</span><b>${usage || '—'}${quota ? ` <small class="muted">/ 约 ${quota} 可用</small>` : ''}</b></div>
      <div class="opt"><span>防止被系统清理</span>${persisted ? '<b style="color:var(--ok)">已开启</b>' : '<button class="mini-btn" id="persistBtn">开启</button>'}</div>
      <div class="opt"><span>上次备份</span><b>${last ? fmtWhen(last.at) + ' · ' + (last.full ? '完整' : '普通') : '还没有备份过'}</b></div></div>
    <div class="sec-title"><h2>备份</h2></div>
    <div class="card">
      <div class="bk-opt"><div class="grow"><b>完整备份（ZIP）</b><p>歌曲、录音、导入的原唱音频和图片、学习记录、笔记、设置，全部打包。约 ${fmtBytes(mediaSize)}。</p></div><button class="btn btn-primary" id="bkFull">备份</button></div>
      <div class="bk-opt"><div class="grow"><b>普通备份（JSON）</b><p>只有文字资料：歌曲信息、歌词和弦、学习记录、笔记、设置。不含录音和音频，文件很小。</p></div><button class="btn btn-soft" id="bkJson">备份</button></div>
      <div id="bkProg" class="muted" style="min-height:1.4em"></div>
      <p class="note">备份文件会保存到手机的「下载」文件夹，建议再传到网盘或电脑保存一份。</p>
    </div>
    <div class="sec-title"><h2>恢复</h2></div>
    <div class="card"><p class="muted" style="margin-top:0">选择之前备份的 .zip 或 .json 文件，乐知会先检查并给你看里面有什么，确认后才导入。</p>
      <label class="btn btn-ghost btn-block" style="display:flex">选择备份文件<input type="file" id="rsFile" accept=".zip,.json,application/zip,application/json" hidden></label></div>
    <div class="sec-title"><h2>回收站</h2></div>
    <div class="list"><a class="row" href="#/trash"><div class="grow"><div class="t">回收站</div><div class="d">删除的内容保留 30 天</div></div><span class="chev">›</span></a></div>`;
  const $ = x => document.getElementById(x);
  const doBk = async full => {
    const btns = [$('bkFull'), $('bkJson')]; btns.forEach(b => b.disabled = true);
    $('bkProg').textContent = '正在整理…';
    try {
      const r = await buildBackup(full, (i, n) => { $('bkProg').textContent = `正在打包 ${i} / ${n}`; });
      const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      downloadBlob(r.blob, `乐知备份-${full ? '完整' : '普通'}-${stamp}.${full ? 'zip' : 'json'}`);
      LS.set('lastBackup', { at: nowISO(), full, size: r.blob.size });
      $('bkProg').textContent = `已生成 ${fmtBytes(r.blob.size)}，请在通知栏或「下载」里查看。`;
    } catch (e) { $('bkProg').textContent = '备份失败：' + (e.message || e); }
    btns.forEach(b => b.disabled = false);
  };
  if ($('persistBtn')) $('persistBtn').onclick = async () => { let ok = false; try { ok = await navigator.storage.persist(); } catch (e) {} toast(ok ? '已开启，系统不会自动清理乐知的数据' : '浏览器暂时没同意。把乐知安装到桌面并常用，之后会更容易开启'); route(); };
  $('bkFull').onclick = () => doBk(true); $('bkJson').onclick = () => doBk(false);
  $('rsFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let pk; try { toast('正在检查…'); pk = await parseBackup(f); } catch (err) { openSheet(`<h3>没法导入</h3><p>${esc(err.message || err)}</p><button class="btn btn-primary btn-block" data-close>知道了</button>`); return; }
    const d = pk.data, sm = backupSummary(d), noMedia = !d.full;
    openSheet(`<h3>检查通过</h3><p class="muted">${fmtWhen(d.createdAt)} 备份 · ${d.full ? '完整备份' : '普通备份'} · 乐知 ${esc(d.appVer || '')}</p>
      <div class="bk-sum">${sm.map(([k, n]) => `<div><b>${n}</b><span>${k}</span></div>`).join('')}</div>
      ${noMedia ? '<p class="note">普通备份里没有录音和音频：已有的录音会保留，没有的只恢复文字信息。</p>' : ''}
      <div class="opt col"><span>导入方式</span><div class="seg small" id="rsMode"><button data-m="merge" class="on">合并（推荐）</button><button data-m="replace">全部替换</button></div></div>
      <p class="note" id="rsTip">合并：保留手机上现有内容，备份里更新的覆盖旧的。</p>
      <div id="rsProg" class="muted" style="min-height:1.4em"></div>
      <div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="rsGo">确认导入</button></div>`, w => {
      let mode = 'merge';
      w.querySelectorAll('#rsMode button').forEach(b => b.onclick = () => { mode = b.dataset.m; w.querySelectorAll('#rsMode button').forEach(x => x.classList.toggle('on', x === b)); w.querySelector('#rsTip').textContent = mode === 'merge' ? '合并：保留手机上现有内容，备份里更新的覆盖旧的。' : '全部替换：先清空手机上乐知的所有内容和设置，再导入备份。不能撤销。'; w.querySelector('#rsTip').style.color = mode === 'replace' ? 'var(--danger)' : ''; });
      w.querySelector('#rsGo').onclick = async () => {
        if (mode === 'replace' && !confirm('确定清空现有内容并用备份替换？')) return;
        w.querySelector('#rsGo').disabled = true;
        try { const r = await restoreBackup(pk, mode, (i, n) => { w.querySelector('#rsProg').textContent = `正在导入 ${i} / ${n}`; }); closeSheet(); applyFontSize(); toast(`导入完成${r.skipped ? `，${r.skipped} 项手机上的更新，已保留` : ''}`); route(); }
        catch (err) { w.querySelector('#rsProg').textContent = '导入失败：' + (err.message || err); w.querySelector('#rsGo').disabled = false; }
      };
    });
  };
}

/* ---------- 使用说明 ---------- */
const HELP = [
  ['把乐知装到手机桌面', '用 Chrome 打开乐知，点右上角「⋮」→「添加到主屏幕」或「安装应用」。以后从桌面图标打开，像普通 App 一样全屏使用，没网也能打开。'],
  ['学一首歌的完整流程', '1. 「我的歌曲」→「添加并学习新歌」，填歌名，贴上歌词，上传原唱音频。<br>2. 打开歌曲，进入「歌曲学习」：先在「歌曲分析」完整听几遍。<br>3. 「逐句学习」一句一句听、跟唱，难句打开单句循环、放慢速度。<br>4. 「专项练习」单独练难点。<br>5. 「完整演唱」从头唱一遍并录下来，回放听听，写一句笔记。'],
  ['歌词怎么和音频对上', '第一次逐句学习时，乐知会让你跟着原唱，每句刚开始唱时点一下「这一句开始了」，对好一次就记住了。如果歌词是带时间的 LRC 格式，会自动对齐。某句不准可以点「这句时间不准？」微调。'],
  ['AI 乐知怎么用', '乐知不直接联网问 AI。点「AI 乐知」选一个任务，点「复制提示词」，发给你常用的 AI（如豆包、Kimi、DeepSeek），把 AI 的回答整段复制，回到乐知点「从剪贴板粘贴」，再点「检查结果」，确认后导入。AI 没把握的地方会标出来。'],
  ['弹唱空间', '在歌曲详情点「弹唱学习」，或首页进入。钢琴只能横屏使用，从桌面图标打开时会自动横过来；没转就点「横屏全屏」。上方显示当前和弦，点它就弹；右上角菜单里有伴奏、节拍器、音量和录音。'],
  ['录音和作品', '完整演唱和弹唱空间都能录音，保存后放在「我的」→「我的作品」。播放作品时下方会出现小播放条，换页面也能继续听。'],
  ['数据保存在哪里', '所有歌曲、录音、记录只保存在这台手机的乐知里，不上传。换手机、清理浏览器数据、卸载前，一定先到「我的」→「备份与恢复」做一次完整备份，并把备份文件另存到网盘或电脑。'],
  ['删错了怎么办', '删除的歌曲、录音、笔记和学习记录会先放进「回收站」，30 天内都可以恢复。'],
  ['没有声音', '检查手机是不是静音、媒体音量是不是太小；连着蓝牙耳机时声音会从耳机出来。还不行就到「我的」→「设备功能检测」试一下。'],
  ['录不了音', '第一次录音时浏览器会问能不能用麦克风，要选「允许」。选错了：Chrome 地址栏左边的图标 →「权限」→ 麦克风改成允许。'],
  ['节奏总是偏晚', '蓝牙耳机有延迟，节奏练习和弹唱时建议用手机外放或有线耳机。'],
  ['怎么更新乐知', '有网时打开乐知会自动更新。也可以在「我的」→「检查更新」手动更新，数据不会丢。']
];
function renderHelp(v) {
  v.innerHTML = `<div class="hello"><h1>使用说明</h1><p>常用操作和常见问题，点开就能看。</p></div>
    <div class="card help">${HELP.map(([q, a], i) => `<details ${i === 0 && !matchMedia('(display-mode: standalone)').matches ? 'open' : ''}><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
    <p class="note" style="text-align:center;margin-top:16px">乐知 ${APP_VER}</p>`;
}
