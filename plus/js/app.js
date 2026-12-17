// Growth 2.0 Plus · 路由与启动
const APP_VER = 'v20';
const NAV = [['home','🏠','首页'],['goals','🎯','目标'],['plans','🗓️','计划'],['growth','📈','成长档案'],['me','🌱','我的']];
let _lastRoute = '', _scroll = {};
function parseRoute(){
  const raw = (location.hash || '#/home').slice(2); const [path, qs] = raw.split('?');
  const parts = path.split('/'); const q = {}; (qs||'').split('&').filter(Boolean).forEach(kv => { const [k,v] = kv.split('='); q[k] = decodeURIComponent(v||''); });
  return {name: parts[0] || 'home', a: parts[1], b: parts[2], q, key: raw};
}
function render(){
  const r = parseRoute(); const app = $('#app');
  if (_lastRoute && _lastRoute !== r.key) _scroll[_lastRoute] = window.scrollY;
  let html = '';
  try {
    html = r.name === 'goals' ? viewGoals() : r.name === 'goal' ? viewGoal(r.a, r.b) : r.name === 'plans' ? viewPlans(r.q) : r.name === 'plan' ? viewPlan(r.a) : r.name === 'me' ? viewMe() : r.name === 'backup' ? viewBackup() : r.name === 'ai' ? viewAI(r.q) : r.name === 'kb' ? viewKB(r.q, r.a) : r.name === 'growth' ? viewGrowth(r.q) : r.name === 'reward' ? viewReward(r.q) : r.name === 'card' ? viewCard(r.a) : viewHome();
  } catch(e){ console.error(e); html = '<div class="alert danger">页面出错了：' + esc(e.message) + '</div>'; }
  app.innerHTML = html;
  const top = r.name === 'kb' ? (r.q.g ? 'goals' : 'me') : r.name === 'card' ? (KBF.goal ? 'goals' : 'me') : ({goal:'goals', plan:'plans', backup:'me', ai:'me', reward:'me'}[r.name] || r.name);
  $('#nav').innerHTML = '<div class="nav-in">' + NAV.map(([k,ic,l]) => '<a href="#/' + k + '" class="' + (top === k ? 'on' : '') + '"><span class="ic">' + ic + '</span>' + l + '</a>').join('') + '</div>';
  $('#fab').style.display = (r.name === 'home') ? '' : 'none';
  const tb = $('.tabs .on'); if (tb) tb.scrollIntoView({inline:'center', block:'nearest'});
  if (_lastRoute !== r.key){ window.scrollTo(0, _scroll[r.key] || 0); _lastRoute = r.key; }
}
function fabMenu(){
  const box = sheet('<h3>快速添加</h3><div class="btns" style="flex-direction:column"><button class="btn block" data-k="temp">＋ 临时任务</button><button class="btn block" data-k="goal">＋ 新目标</button><button class="btn block" data-k="plan">＋ 新计划草案</button><button class="btn block" data-k="note">＋ 快速记录</button><button class="btn block ghost" data-k="x">关闭</button></div>');
  box.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; closeSheet(); await new Promise(r => setTimeout(r, 60));
    if (k === 'temp'){ const v = await promptBox('临时任务', '计划之外要做的事'); if (v) act(() => commit([['temps', {id: uid('tp'), title: v, date: today(), done: false, createdAt: nowISO()}]]), '已添加临时任务'); }
    if (k === 'goal') goalCreate(); if (k === 'plan') planNewPick(); if (k === 'note') quickNote('idea'); });
}
window.addEventListener('hashchange', render);
let _day = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== _day){ _day = today(); autoBackup().then(render); } });
(async function init(){
  try {
    applySkin(curSkin());
    await openDB(); await loadAll();
  } catch(e){ $('#app').innerHTML = '<div class="alert danger">无法打开本地数据库：' + esc(e.message) + '。请确认浏览器没有处于无痕模式。</div>'; return; }
  render();
  if (navigator.storage && navigator.storage.persist){ try { const p = await navigator.storage.persisted() || await navigator.storage.persist(); LS.set('persisted', !!p); } catch(e){} }
  try { await rewardSettle(); } catch(e){ console.error(e); }
  await autoBackup(); render();
  if ('serviceWorker' in navigator){
    // 有新版本时自动切换并刷新一次
    let reloaded = false; const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded){ reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).then(r => r.update()).catch(() => {});
  }
})();
