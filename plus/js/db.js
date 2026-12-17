// Growth 2.0 Plus · 数据层（IndexedDB 保存业务数据，localStorage 保存轻量设置）
const DB_NAME = 'growth-plus';
const DB_VERSION = 5;
const STORES = ['goals','links','outcomes','acceptances','progress','plans','tasks','events','temps','focus','notes','collabs','cards','clozes','subjects','sources','reviews','scores','reports','memories','tickets','prizes','draws','rmeta','snapshots'];
const BACKUP_STORES = STORES.filter(s => s !== 'snapshots');
let _db = null;

function openDB(){
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, DB_VERSION);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      STORES.forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, {keyPath:'id'}); });
    };
    rq.onsuccess = () => { _db = rq.result; res(_db); };
    rq.onerror = () => rej(rq.error);
  });
}
function txDone(tx){ return new Promise((res, rej) => { tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('事务中断')); }); }
async function dbAll(store){
  const db = await openDB();
  return new Promise((res, rej) => { const rq = db.transaction(store).objectStore(store).getAll(); rq.onsuccess = () => res(rq.result || []); rq.onerror = () => rej(rq.error); });
}
async function dbGet(store, id){
  const db = await openDB();
  return new Promise((res, rej) => { const rq = db.transaction(store).objectStore(store).get(id); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
}
// 一次写入多条，要么全部成功，要么全部失败
async function dbPutMany(items){ // items: [[store, obj], ...]
  const db = await openDB();
  const stores = [...new Set(items.map(i => i[0]))];
  const tx = db.transaction(stores, 'readwrite');
  items.forEach(([s, o]) => tx.objectStore(s).put(o));
  return txDone(tx);
}
async function dbPut(store, obj){ return dbPutMany([[store, obj]]); }
async function dbDelete(store, id){ const db = await openDB(); const tx = db.transaction(store,'readwrite'); tx.objectStore(store).delete(id); return txDone(tx); }
async function dbDeleteMany(items){ const db = await openDB(); const stores = [...new Set(items.map(i => i[0]))]; const tx = db.transaction(stores, 'readwrite'); items.forEach(([s, id]) => tx.objectStore(s).delete(id)); return txDone(tx); }
async function dbDump(stores = BACKUP_STORES){ const out = {}; for (const s of stores) out[s] = await dbAll(s); return out; }
async function dbReplaceAll(data){
  const db = await openDB();
  const tx = db.transaction(BACKUP_STORES, 'readwrite');
  BACKUP_STORES.forEach(s => { const os = tx.objectStore(s); os.clear(); (data[s] || []).forEach(o => os.put(o)); });
  return txDone(tx);
}

const LS = {
  get(k, d){ try { const v = localStorage.getItem('gp:' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('gp:' + k, JSON.stringify(v)); } catch(e){} }
};
