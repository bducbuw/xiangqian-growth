/* 乐知 本地存储层
 * localStorage：少量设置和结构化信息（键名统一加前缀 lezhi.，与同域其他应用隔离）
 * IndexedDB（库名 lezhi-db）：歌曲、作品录音、音频等大型资料
 */
const LZ_PREFIX = 'lezhi.';
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem(LZ_PREFIX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(LZ_PREFIX + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { localStorage.removeItem(LZ_PREFIX + k); }
};

const DB_NAME = 'lezhi-db';
const DB_VER = 2;
// songs 歌曲 · works 作品录音 · records 学习记录 · notes 笔记 · files 导入音频/图片等大文件 · trash 回收站 · diag 设备检测 · ai AI 乐知记录
const STORES = ['songs', 'works', 'records', 'notes', 'files', 'trash', 'diag', 'ai'];
let _dbp = null;
function openDB() {
  if (_dbp) return _dbp;
  _dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('浏览器不支持 IndexedDB'));
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      STORES.forEach(s => {
        if (!db.objectStoreNames.contains(s)) {
          const os = db.createObjectStore(s, { keyPath: 'id' });
          if (s !== 'diag') os.createIndex('createdAt', 'createdAt');
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('数据库被占用，请关闭其他乐知页面后重试'));
  });
  return _dbp;
}
const DB = {
  async tx(store, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode); const os = t.objectStore(store);
      let out; const r = fn(os);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  },
  put(store, obj) { return this.tx(store, 'readwrite', os => os.put(obj)); },
  get(store, id) { return this.tx(store, 'readonly', os => os.get(id)); },
  all(store) { return this.tx(store, 'readonly', os => os.getAll()); },
  del(store, id) { return this.tx(store, 'readwrite', os => os.delete(id)); },
  count(store) { return this.tx(store, 'readonly', os => os.count()); }
};

function uid(p = 'id') { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function nowISO() { return new Date().toISOString(); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtBytes(n) { if (!n && n !== 0) return '—'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return n.toFixed(i ? 1 : 0) + ' ' + u[i]; }
function fmtDur(sec) { sec = Math.max(0, Math.round(sec || 0)); const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + String(s).padStart(2, '0'); }
function fmtWhen(iso) {
  if (!iso) return ''; const d = new Date(iso), n = new Date();
  const day = 86400000, d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const diff = Math.round((n0 - d0) / day), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (diff === 0) return '今天 ' + hm; if (diff === 1) return '昨天 ' + hm;
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

/* 全局声音管理：一键停止全部声音；离开 App / 锁屏时自动停止（不做后台播放） */
const Sound = {
  els: new Set(), stops: new Set(),
  track(el) { this.els.add(el); return el; },
  onStop(fn) { this.stops.add(fn); return () => this.stops.delete(fn); },
  stopAll(reason) {
    this.els.forEach(el => { try { el.pause(); } catch (e) {} });
    this.stops.forEach(fn => { try { fn(reason); } catch (e) {} });
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.stopAll(); });
window.addEventListener('pagehide', () => Sound.stopAll());
