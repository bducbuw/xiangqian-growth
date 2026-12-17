// Growth 2.0 Plus · 通用界面组件
const $ = (sel, el) => (el||document).querySelector(sel);
const $$ = (sel, el) => [...(el||document).querySelectorAll(sel)];
function toast(msg, err){ $$('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), err ? 3600 : 2200); }
// 包装写操作：成功给出提示，失败显示真实原因
async function act(fn, okMsg){
  try { const r = await fn(); if (okMsg) toast(okMsg); render(); return r; }
  catch(e){ console.error(e); toast('保存失败：' + ((e && e.message) || '未知错误'), true); render(); }
}
let _sheetStack = [];
function sheet(html, onMount){
  const m = document.createElement('div'); m.className = 'mask';
  m.innerHTML = '<div class="sheet" role="dialog"><div class="grab"></div>' + html + '</div>';
  m.addEventListener('click', e => { if (e.target === m) closeSheet(); });
  document.body.appendChild(m); _sheetStack.push(m);
  history.pushState({sheet: true}, '');
  const box = $('.sheet', m);
  // 输入时不让键盘挡住内容
  box.addEventListener('focusin', e => setTimeout(() => e.target.scrollIntoView({block:'center', behavior:'smooth'}), 250));
  if (onMount) onMount(box);
  return box;
}
let _ignorePop = 0;
function closeSheet(){ const m = _sheetStack.pop(); if (!m) return; m.remove(); _ignorePop++; history.back(); }
// 手机返回键：先关闭弹窗，不离开当前页面
window.addEventListener('popstate', () => { if (_ignorePop){ _ignorePop--; return; } if (_sheetStack.length){ const m = _sheetStack.pop(); m.remove(); } });
function confirmBox(title, text, okText, danger){
  return new Promise(res => {
    const box = sheet('<h3>' + esc(title) + '</h3><p class="muted">' + esc(text) + '</p><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn grow ' + (danger ? 'danger' : 'primary') + '" data-ok>' + esc(okText||'确定') + '</button></div>');
    $('[data-x]', box).onclick = () => { closeSheet(); res(false); };
    $('[data-ok]', box).onclick = () => { closeSheet(); res(true); };
  });
}
function promptBox(title, label, val, multi){
  return new Promise(res => {
    const box = sheet('<h3>' + esc(title) + '</h3><label class="f">' + esc(label) + '</label>' + (multi ? '<textarea class="i" data-v>' + esc(val||'') + '</textarea>' : '<input class="i" data-v value="' + esc(val||'') + '">') + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn grow primary" data-ok>确定</button></div>');
    $('[data-x]', box).onclick = () => { closeSheet(); res(null); };
    $('[data-ok]', box).onclick = () => { const v = $('[data-v]', box).value.trim(); closeSheet(); res(v); };
    setTimeout(() => $('[data-v]', box).focus(), 100);
  });
}
// 可折叠区域，折叠状态会被记住
function section(key, title, body, opts){
  opts = opts || {}; const closed = LS.get('fold', {})[key] ?? !!opts.closed;
  return '<div class="sec' + (closed ? ' closed' : '') + '" data-fold="' + key + '"><div class="sec-h"><h3>' + title + '</h3><span class="cnt">' + (opts.count ?? '') + '</span><span class="chev">▾</span></div><div class="sec-b">' + body + '</div></div>';
}
document.addEventListener('click', e => {
  const h = e.target.closest('.sec-h'); if (!h || e.target.closest('button')) return;
  const sec = h.parentElement, key = sec.dataset.fold; sec.classList.toggle('closed');
  const f = LS.get('fold', {}); f[key] = sec.classList.contains('closed'); LS.set('fold', f);
});
const bar = p => '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>';
function opt(map, cur){ return Object.entries(map).map(([k,v]) => '<option value="' + k + '"' + (String(cur) === String(k) ? ' selected' : '') + '>' + esc(v) + '</option>').join(''); }
function formVals(box){ const o = {}; $$('[name]', box).forEach(el => { o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); }); return o; }
function goalOptions(cur, filter){ return S.goals.filter(filter || (() => true)).map(g => '<option value="' + g.id + '"' + (g.id === cur ? ' selected' : '') + '>' + esc(g.name) + '</option>').join(''); }
