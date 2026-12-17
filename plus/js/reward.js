// Growth 2.0 Plus · 第五阶段：奖励屋（精简版）
// 抽奖券只能靠成长表现获得；奖池 = 实物奖励 + 普通皮肤 + 年度稀有皮肤
const RW_W = {physical: 49, skin: 43, rare: 8}; // 内部概率，界面不显示；12 月稀有保底
const SKINS = [
  {id:'s01', m:1,  name:'雪松灰蓝', sub:'雪松灰蓝 × 雾白', p:'#3D5A73', bg:'#F4F6F8'},
  {id:'s02', m:2,  name:'梅子红',   sub:'梅子红 × 米白',   p:'#8A3B4E', bg:'#FBF5F4'},
  {id:'s03', m:3,  name:'春日浅蓝', sub:'清透浅蓝 × 奶油白', p:'#3B6E96', bg:'#F6F9FC'},
  {id:'s04', m:4,  name:'樱花粉',   sub:'樱花粉 × 花瓣白', p:'#9A4A63', bg:'#FDF6F8', pat:'dots'},
  {id:'s05', m:5,  name:'薄荷绿',   sub:'薄荷绿 × 清水白', p:'#2E6B5E', bg:'#F3FAF7'},
  {id:'s06', m:6,  name:'柠檬夏日', sub:'柠檬黄 × 奶油白', p:'#76600F', bg:'#FFFCEF'},
  {id:'s07', m:7,  name:'海盐蓝',   sub:'海盐蓝 × 浪花白', p:'#22617A', bg:'#F1F8FA', pat:'wave'},
  {id:'s08', m:8,  name:'向日葵',   sub:'向日葵 × 麦穗黄', p:'#86561A', bg:'#FFF8EC'},
  {id:'s09', m:9,  name:'桂花金',   sub:'桂花金 × 月白',   p:'#76611F', bg:'#FBF8EE'},
  {id:'s10', m:10, name:'枫叶橙',   sub:'枫叶橙 × 燕麦白', p:'#9A4A22', bg:'#FCF5EF'},
  {id:'s11', m:11, name:'燕麦咖啡', sub:'咖啡棕 × 燕麦色', p:'#6B5444', bg:'#F7F3EE'},
  {id:'s12', m:12, name:'松林初雪', sub:'松林绿 × 雪白',   p:'#2F5446', bg:'#F5F7F6', pat:'snow'}
];
// 年度稀有皮肤：设计还没定，先留 6 个空位（用户 2026-12-17 定为每年 6 款）。设计好后在这里填入 {n, name, p(主色), bg(背景), pat(花纹)}，并把 RARE_READY 改为 true
const RARE_READY = false;
const RARE_N = 6; // 每年稀有皮肤数量
const RARE = Array.from({length: RARE_N}, (_, i) => ({n: String(i + 1).padStart(2, '0'), name: '稀有皮肤 ' + String(i + 1).padStart(2, '0'), p: '#9A7420', bg: '#FBF6EA'}));
const DEFAULT_SKIN = {id:'default', name:'森林绿', sub:'默认主题', p:'#2F5D46', bg:'#FAF7F0'};
const rareOf = y => RARE.map(r => Object.assign({}, r, {id: 'r' + y + '-' + r.n, year: y, rare: true, sub: y + ' 年度稀有 ' + r.n + '/' + RARE_N}));
function skinById(id){ if (!id || id === 'default') return DEFAULT_SKIN; const s = SKINS.find(x => x.id === id); if (s) return s; const m = /^r(\d{4})-(\d\d)$/.exec(id); if (m) return rareOf(+m[1]).find(x => x.n === m[2]); return DEFAULT_SKIN; }

/* ---------- 颜色计算：由主色和背景色推出整套变量 ---------- */
function hex2rgb(h){ h = h.replace('#',''); return [0,2,4].map(i => parseInt(h.substr(i,2),16)); }
function rgb2hex(a){ return '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2,'0')).join(''); }
function mix(a, b, t){ const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v,i) => v + (y[i] - v) * t)); }
function lum(h){ return hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [.2126,.7152,.0722][i], 0); }
function contrast(a, b){ const x = lum(a), y = lum(b); return (Math.max(x,y) + .05) / (Math.min(x,y) + .05); }
function skinVars(s){
  return {'--forest': s.p, '--forest2': mix(s.p, '#FFFFFF', .12), '--sage': mix(s.p, '#FFFFFF', .45), '--leaf': mix(s.p, '#FFFFFF', .80), '--leaf2': mix(s.p, '#FFFFFF', .90),
    '--cream': s.bg, '--oat': mix(s.bg, s.p, .12), '--line': mix(s.bg, '#8A8A80', .14), '--shadow': '0 6px 22px ' + s.p + '12'};
}
function patternCSS(s){
  const c = mix(s.p, s.bg, .82);
  return ({
    dots: 'radial-gradient(' + c + ' 1.2px, transparent 1.6px) 0 0/20px 20px',
    snow: 'radial-gradient(' + c + ' 1.6px, transparent 2px) 0 0/34px 34px, radial-gradient(' + c + ' 1px, transparent 1.4px) 17px 17px/34px 34px',
    star: 'radial-gradient(' + c + ' 1.4px, transparent 1.8px) 0 0/46px 46px, radial-gradient(' + c + ' 1px, transparent 1.3px) 23px 11px/46px 46px, radial-gradient(' + c + ' .8px, transparent 1.1px) 9px 31px/46px 46px',
    wave: 'repeating-linear-gradient(170deg, transparent 0 22px, ' + c + ' 22px 23px)',
    grid: 'linear-gradient(' + c + ' 1px, transparent 1px) 0 0/28px 28px, linear-gradient(90deg, ' + c + ' 1px, transparent 1px) 0 0/28px 28px',
    petal: 'radial-gradient(ellipse 3px 1.8px, ' + c + ' 90%, transparent) 0 0/38px 38px, radial-gradient(ellipse 2px 3px, ' + c + ' 90%, transparent) 19px 21px/38px 38px'
  })[s.pat] || '';
}
function applySkin(id){
  const s = skinById(id), root = document.documentElement.style, v = skinVars(s);
  Object.entries(v).forEach(([k, x]) => root.setProperty(k, x));
  document.body.style.background = s.pat ? patternCSS(s) + ', ' + s.bg : s.bg;
  document.body.style.backgroundAttachment = 'fixed';
  document.body.classList.toggle('rare-skin', !!s.rare);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = s.bg;
}
const curSkin = () => LS.get('skin', 'default');

/* ---------- 学习日与抽奖券结算 ---------- */
function studied(d){
  return S.tasks.some(t => t.status === 'done' && t.doneAt && dkey(t.doneAt) === d) || S.reviews.some(r => r.day === d && r.result !== 'skip')
    || S.notes.some(n => n.type === 'review' && n.date === d) || S.temps.some(t => t.done && t.date === d);
}
function weekRules(from){
  const p = {from, to: addDays(from, 6)}, m = metrics(p);
  let days = 0; for (let i = 0; i < 7; i++) if (studied(addDays(from, i))) days++;
  const ch = byId('rmeta', 'ch-' + from);
  return [
    {k:'plan', name:'正式计划完成率达到 80%', ok: m.planned > 0 && m.planRate >= 80, now: m.planned ? m.planRate + '%（' + m.done + '/' + m.planned + '）' : '本周没有正式任务'},
    {k:'acc', name:'复习正确率达到 80%', ok: m.reviews > 0 && m.acc >= 80, now: m.reviews ? m.acc + '%（' + m.reviews + ' 题）' : '本周还没有复习'},
    {k:'streak', name:'连续学习 7 天', ok: days === 7, now: '已学习 ' + days + '/7 天'},
    {k:'challenge', name:'完成每周自选挑战', ok: !!(ch && ch.done), now: ch ? (ch.done ? '已完成：' : '进行中：') + ch.text : '还没有设置挑战', manual: true}
  ];
}
const RULE_N = {plan:'计划完成率 ≥ 80%', acc:'复习正确率 ≥ 80%', streak:'连续学习 7 天', challenge:'完成每周挑战'};
const ticketBalance = () => S.tickets.reduce((s, t) => s + (t.delta||0), 0);
async function rewardSettle(){
  let meta = byId('rmeta', 'meta');
  const thisWeek = weekStart(today());
  if (!meta){ meta = {id:'meta', start: addDays(thisWeek, -7), settled: addDays(thisWeek, -14), createdAt: nowISO()}; await commit([['rmeta', meta]]); }
  const items = []; let w = addDays(meta.settled, 7), got = 0;
  while (w < thisWeek){
    if (w >= meta.start) weekRules(w).filter(r => r.ok && r.k !== 'challenge').forEach(r => { const id = 'tk-' + w + '-' + r.k; if (!byId('tickets', id)){ items.push(['tickets', {id, delta: 1, week: w, rule: r.k, text: fmtD(w) + ' 那周 · ' + RULE_N[r.k], at: nowISO()}]); got++; } });
    meta = Object.assign({}, meta, {settled: w}); w = addDays(w, 7);
  }
  if (meta.settled !== (byId('rmeta','meta')||{}).settled) items.push(['rmeta', meta]);
  if (items.length){ await commit(items); if (got) toast('每周结算：获得 ' + got + ' 张抽奖券 🎟️'); }
}

/* ---------- 抽奖 ---------- */
const ownedSkins = () => new Set(S.draws.filter(d => d.skinId).map(d => d.skinId));
function poolNow(){
  const own = ownedSkins(), y = +today().slice(0,4);
  return {
    physical: S.prizes.filter(p => p.active && (p.qty == null || p.qty === '' || +p.qty > 0)),
    skin: SKINS.filter(s => !own.has(s.id)),
    rare: RARE_READY ? rareOf(y).filter(s => !own.has(s.id)) : []
  };
}
function pickKind(pool){
  if (RARE_READY && today().slice(5,7) === '12' && pool.rare.length) return 'rare'; // 12 月保底
  const ks = Object.keys(RW_W).filter(k => pool[k].length); if (!ks.length) return null;
  const tot = ks.reduce((s, k) => s + RW_W[k], 0); let r = Math.random() * tot;
  for (const k of ks){ if ((r -= RW_W[k]) < 0) return k; } return ks[ks.length - 1];
}
const pickOne = a => a[Math.floor(Math.random() * a.length)];
async function drawOnce(){
  if (_drawing) return;
  if (ticketBalance() < 1) return toast('还没有抽奖券。完成本周的成长目标就能获得。', true);
  const pool = poolNow(), kind = pickKind(pool);
  if (!kind) return toast('奖池空了，先在「奖品」里添加一个实物奖励吧', true);
  const id = uid('dr'), at = nowISO();
  let rec = {id, at, kind, seen: false};
  const items = [];
  if (kind === 'physical'){
    const p = pickOne(pool.physical);
    rec = Object.assign(rec, {prizeId: p.id, snap: {name: p.name, desc: p.desc||'', how: p.how||'', img: p.img||''}, status: 'pending'});
    if (p.qty != null && p.qty !== ''){ const q = +p.qty - 1; items.push(['prizes', Object.assign({}, p, {qty: q, active: q > 0 ? p.active : false})]); }
  } else { const s = pickOne(pool[kind]); rec.skinId = s.id; }
  items.push(['draws', rec], ['tickets', {id: uid('tk'), delta: -1, drawId: id, text: '抽奖 · ' + drawTitle(rec), at}]);
  _drawing = true;
  try { await commit(items); } catch(e){ _drawing = false; return toast('保存失败，没有扣券：' + ((e && e.message) || '未知错误'), true); }
  playGacha(rec);
}
let _drawing = false;
function drawTitle(d){ return d.kind === 'physical' ? d.snap.name : skinById(d.skinId).name + (d.kind === 'rare' ? '（稀有）' : ''); }
function skinSwatch(s, size){ size = size || 44; return '<span class="swatch" style="width:' + size + 'px;height:' + size + 'px;background:' + (s.pat ? patternCSS(s) + ',' : '') + s.bg + '"><i style="background:' + s.p + '"></i></span>'; }

function playGacha(rec){
  const rare = rec.kind === 'rare';
  const balls = ['#E9B949','#8FB4D8','#E59AA8','#9CC7A4','#C9A7E0','#F2C09B'].map((c, i) => '<i class="gb" style="background:' + c + ';left:' + (14 + (i % 3) * 26) + '%;top:' + (34 + Math.floor(i / 3) * 26) + '%"></i>').join('');
  const m = document.createElement('div'); m.className = 'gacha-mask' + (rare ? ' rare' : '');
  m.innerHTML = '<div class="gacha"><div class="gm"><div class="dome">' + balls + '</div><div class="gbody"><span class="knob"></span><span class="slot"></span></div></div><div class="cap' + (rare ? ' gold' : '') + '"><b class="top"></b><b class="bot"></b></div><div class="small" style="position:fixed;left:0;right:0;bottom:48px;color:#fff;opacity:.7">点击任意处跳过</div></div>';
  document.body.appendChild(m);
  let done = false; const finish = () => { if (done) return; done = true; m.remove(); _drawing = false; showResult(rec, true); };
  m.addEventListener('click', finish);
  setTimeout(finish, rare ? 3300 : 2700);
}
function confetti(){ let s = ''; for (let i = 0; i < 26; i++) s += '<i style="left:' + (Math.random() * 100) + '%;background:' + ['#E9B949','#F2D38A','#ffffff','#E59AA8','#8FB4D8'][i % 5] + ';animation-delay:' + (Math.random() * .6).toFixed(2) + 's;transform:rotate(' + (Math.random() * 360 | 0) + 'deg)"></i>'; return '<div class="confetti">' + s + '</div>'; }
async function showResult(rec, fresh){
  if (!rec.seen){ try { await commit([['draws', Object.assign({}, rec, {seen: true})]]); } catch(e){} }
  let h;
  if (rec.kind === 'physical') h = '<div class="small muted">实物奖励</div><h3 style="margin:4px 0">🎁 ' + esc(rec.snap.name) + '</h3>' + (rec.snap.img ? '<img src="' + rec.snap.img + '" style="width:100%;max-height:220px;object-fit:cover;border-radius:14px;margin:6px 0">' : '') + (rec.snap.desc ? '<div class="small">' + esc(rec.snap.desc) + '</div>' : '') + (rec.snap.how ? '<div class="small muted">兑换方式：' + esc(rec.snap.how) + '</div>' : '') + '<div class="alert info" style="margin-top:8px">已放进收藏册，状态为「待兑换」。拿到后记得去标记已兑换。</div><div class="btns"><button class="btn primary block" onclick="closeSheet()">好的</button></div>';
  else { const s = skinById(rec.skinId); h = (rec.kind === 'rare' ? confetti() + '<div class="small" style="color:#B08A2A;font-weight:700">✦ 年度稀有皮肤 ' + s.n + '/' + RARE_N + '</div>' : '<div class="small muted">新皮肤已生成</div>') + '<h3 style="margin:4px 0">' + esc(s.name) + '</h3><div class="small muted">' + esc(s.sub) + '</div>' + skinPreview(s) + '<div class="small muted" style="text-align:center">永久解锁，可以先预览完整主题再决定是否应用。</div><div class="btns"><button class="btn grow" onclick="closeSheet();skinTry(\'' + s.id + '\')">预览</button><button class="btn primary grow" onclick="closeSheet();skinApply(\'' + s.id + '\')">立即应用</button></div><div class="btns" style="margin-top:4px"><button class="btn block" onclick="closeSheet()">稍后再说</button></div>'; }
  sheet('<div class="' + (rec.kind === 'rare' ? 'rare-res' : '') + '" style="position:relative">' + h + '</div>');
  render();
}
function skinPreview(s){
  const v = skinVars(s);
  return '<div class="skin-pv" style="background:' + (s.pat ? patternCSS(s) + ',' : '') + s.bg + '"><div style="font-weight:700;color:' + s.p + ';font-size:15px">今天也向前一步</div><div class="pv-card"><div style="font-size:11px;color:#7D857E">计划完成率</div><b style="color:' + s.p + ';font-size:20px">86%</b><div style="height:6px;border-radius:9px;background:' + v['--leaf2'] + ';margin-top:6px"><i style="display:block;height:6px;width:70%;border-radius:9px;background:' + s.p + '"></i></div></div><div class="pv-card" style="display:flex;gap:6px;align-items:center"><span style="width:16px;height:16px;border-radius:5px;border:2px solid ' + v['--sage'] + '"></span><span style="font-size:12px">复习今天的挖空题</span><span style="margin-left:auto;font-size:10px;padding:2px 7px;border-radius:9px;background:' + v['--leaf'] + ';color:' + s.p + '">学习</span></div><div style="display:flex;gap:6px"><span class="pv-btn" style="background:' + s.p + '">开始</span><span class="pv-btn" style="background:#fff;color:' + s.p + ';border:1px solid ' + v['--line'] + '">稍后</span></div></div>';
}

/* ---------- 皮肤预览 / 应用 ---------- */
let _try = null;
function skinTry(id){
  _try = id; applySkin(id); $$('.try-bar').forEach(x => x.remove());
  const s = skinById(id), b = document.createElement('div'); b.className = 'try-bar';
  b.innerHTML = '<span class="grow">预览中：' + esc(s.name) + '</span><button class="btn sm" data-c>取消</button><button class="btn primary sm" data-a>应用</button>';
  document.body.appendChild(b);
  $('[data-c]', b).onclick = () => { _try = null; b.remove(); applySkin(curSkin()); };
  $('[data-a]', b).onclick = () => { b.remove(); skinApply(id); };
}
function skinApply(id){ _try = null; $$('.try-bar').forEach(x => x.remove()); LS.set('skin', id); applySkin(id); toast('已应用「' + skinById(id).name + '」'); render(); }

/* ---------- 页面 ---------- */
const RTAB = {gacha:'扭蛋', album:'收藏册', skins:'皮肤', prizes:'奖品', log:'记录'};
function viewReward(q){
  const tab = RTAB[q.t] ? q.t : 'gacha';
  let h = '<div class="topbar"><h1>奖励屋</h1><span class="tag" style="font-size:13px">🎟️ ' + ticketBalance() + ' 张</span></div>';
  h += '<div class="tabs">' + Object.entries(RTAB).map(([k, v]) => '<button class="' + (k === tab ? 'on' : '') + '" onclick="location.hash=\'#/reward?t=' + k + '\'">' + v + '</button>').join('') + '</div>';
  return h + ({gacha: rvGacha, album: rvAlbum, skins: rvSkins, prizes: rvPrizes, log: rvLog})[tab](q);
}
function rvGacha(){
  const n = ticketBalance(), pool = poolNow(), y = +today().slice(0,4), own = ownedSkins();
  const unseen = S.draws.filter(d => !d.seen).sort((a,b) => b.at.localeCompare(a.at))[0];
  let h = '';
  if (unseen) h += '<div class="alert info" style="cursor:pointer" onclick="showResult(byId(\'draws\',\'' + unseen.id + '\'))">上次的奖品还没看：' + esc(drawTitle(unseen)) + '，点这里查看</div>';
  h += '<div class="card" style="text-align:center;padding:22px 16px"><div class="gm static"><div class="dome">' + ['#E9B949','#8FB4D8','#E59AA8','#9CC7A4','#C9A7E0','#F2C09B'].map((c, i) => '<i class="gb" style="background:' + c + ';left:' + (14 + (i % 3) * 26) + '%;top:' + (34 + Math.floor(i / 3) * 26) + '%"></i>').join('') + '</div><div class="gbody"><span class="knob"></span><span class="slot"></span></div></div>'
    + '<div style="margin:14px 0 4px;font-size:15px">现在有 <b style="color:var(--forest);font-size:22px">' + n + '</b> 张抽奖券</div>'
    + '<button class="btn primary block" style="font-size:16px;padding:13px" onclick="drawOnce()"' + (n < 1 ? ' disabled style="opacity:.5;font-size:16px;padding:13px"' : '') + '>🎰 抽一次</button>'
    + (!pool.physical.length ? '<div class="small muted" style="margin-top:8px">还没有可抽的实物奖励，<a href="#/reward?t=prizes">去添加</a>。</div>' : '') + '</div>';
  const w = weekStart(today()), rs = weekRules(w), ch = byId('rmeta', 'ch-' + w);
  h += '<div class="card"><div class="row"><b class="grow" style="font-size:14.5px">本周进度</b><span class="small muted">' + fmtD(w) + ' – ' + fmtD(addDays(w, 6)) + '</span></div>' + rs.map(r => '<div class="item"><span style="font-size:18px">' + (r.ok ? '✅' : '⬜') + '</span><div class="grow"><div class="t small">' + r.name + '（1 张）</div><div class="m">' + esc(r.now) + '</div></div></div>').join('')
    + '<div class="btns">' + (!ch ? '<button class="btn block sm" onclick="challengeSet()">＋ 设置本周挑战</button>' : !ch.done ? '<button class="btn sm grow" onclick="challengeSet()">修改挑战</button><button class="btn primary sm grow" onclick="challengeDone()">我完成了</button>' : '') + '</div><div class="small muted" style="margin-top:6px">前三项每周一自动结算；挑战由你自己确认，确认后马上发券。</div></div>';
  const rr = rareOf(y), got = rr.filter(s => own.has(s.id)).length;
  h += '<div class="card"><div class="row"><b class="grow" style="font-size:14.5px">' + y + ' 年度稀有皮肤</b><span class="small" style="color:#B08A2A;font-weight:700">' + got + '/12</span></div><div class="rare-grid">' + rr.map(s => own.has(s.id) ? '<div onclick="skinTry(\'' + s.id + '\')" style="cursor:pointer">' + skinSwatch(s, 46) + '<div class="small">' + s.n + '</div></div>' : '<div><span class="swatch locked">?</span><div class="small muted">' + s.n + '</div></div>').join('') + '</div>' + (!RARE_READY ? '<div class="small muted" style="margin-top:6px">稀有皮肤正在设计中，设计好后开放。</div>' : today().slice(5,7) === '12' && got < RARE_N ? '<div class="small" style="color:#B08A2A;margin-top:6px">12 月保底：集齐前每次都会抽到一款还没有的稀有皮肤。</div>' : '') + '</div>';
  return h;
}
function challengeSet(){
  const w = weekStart(today()), ch = byId('rmeta', 'ch-' + w) || {};
  promptBox('本周挑战', '写一个这周想完成的小挑战，比如：每天背 20 个单词', ch.text || '').then(v => { if (v === null) return; if (!v.trim()) return toast('挑战内容不能为空', true); act(() => commit([['rmeta', Object.assign({id: 'ch-' + w, week: w, done: false, at: nowISO()}, ch, {text: v.trim()})]]), '挑战已设置'); });
}
async function challengeDone(){
  const w = weekStart(today()), ch = byId('rmeta', 'ch-' + w); if (!ch) return;
  if (!await confirmBox('确认完成挑战？', '「' + ch.text + '」\n确认后获得 1 张抽奖券，不能撤回。', '确认完成')) return;
  const id = 'tk-' + w + '-challenge';
  act(() => commit([['rmeta', Object.assign({}, ch, {done: true, doneAt: nowISO()})]].concat(byId('tickets', id) ? [] : [['tickets', {id, delta: 1, week: w, rule: 'challenge', text: fmtD(w) + ' 那周 · 完成挑战：' + ch.text, at: nowISO()}]])), '挑战完成，获得 1 张抽奖券 🎟️');
}
let RA = 'all';
function rvAlbum(){
  const ds = S.draws.slice().sort((a,b) => b.at.localeCompare(a.at)).filter(d => RA === 'all' || (RA === 'physical' ? d.kind === 'physical' : d.kind !== 'physical'));
  let h = '<div class="seg" style="margin:4px 0 10px">' + [['all','全部'],['physical','实物'],['skin','皮肤']].map(([k, v]) => '<button class="' + (RA === k ? 'on' : '') + '" onclick="RA=\'' + k + '\';render()">' + v + '</button>').join('') + '</div>';
  if (!ds.length) return h + '<div class="card"><div class="empty">还没有奖品。抽到的每一个奖励都会留在这里。</div></div>';
  let last = '';
  h += '<div class="timeline">' + ds.map(d => { const mo = d.at.slice(0,7); const head = mo !== last ? '<div class="group-h">' + mo.slice(0,4) + ' 年 ' + (+mo.slice(5)) + ' 月</div>' : ''; last = mo;
    const thumb = d.kind === 'physical' ? ((d.photo || d.snap.img) ? '<img src="' + (d.photo || d.snap.img) + '" class="thumb">' : '<span class="thumb" style="display:grid;place-items:center;font-size:22px;background:var(--leaf2)">🎁</span>') : skinSwatch(skinById(d.skinId), 52);
    const st = d.kind === 'physical' ? '<span class="tag ' + (d.status === 'redeemed' ? '' : 'warn') + '">' + (d.status === 'redeemed' ? '已兑换' : '待兑换') + '</span>' : d.kind === 'rare' ? '<span class="tag" style="background:#FBF1DE;color:#9A7420">✦ 稀有</span>' : '';
    return head + '<div class="card row" style="padding:10px 12px;cursor:pointer" onclick="drawOpen(\'' + d.id + '\')">' + thumb + '<div class="grow"><div class="t" style="font-size:14.5px">' + esc(drawTitle(d)) + '</div><div class="small muted">' + fmtT(d.at) + (d.memo ? ' · ' + esc(d.memo.length > 24 ? d.memo.slice(0, 24) + '…' : d.memo) : '') + '</div></div>' + st + '</div>'; }).join('') + '</div>';
  return h;
}
function drawOpen(id){
  const d = byId('draws', id); if (!d) return;
  if (d.kind !== 'physical'){
    const s = skinById(d.skinId);
    return sheet('<h3>' + esc(s.name) + '</h3><div class="small muted">' + esc(s.sub) + ' · ' + fmtT(d.at) + ' 获得</div>' + skinPreview(s) + memoField(d) + '<div class="btns"><button class="btn grow" onclick="closeSheet();skinTry(\'' + s.id + '\')">预览</button><button class="btn primary grow" onclick="closeSheet();skinApply(\'' + s.id + '\')">应用</button></div>', box => memoBind(box, d));
  }
  const box = sheet('<h3>🎁 ' + esc(d.snap.name) + '</h3><div class="small muted">' + fmtT(d.at) + ' 抽中 · ' + (d.status === 'redeemed' ? '已兑换（' + fmtT(d.redeemedAt) + '）' : '待兑换') + '</div>' + (d.snap.desc ? '<div class="small" style="margin-top:6px">' + esc(d.snap.desc) + '</div>' : '') + (d.snap.how ? '<div class="small muted">兑换方式：' + esc(d.snap.how) + '</div>' : '')
    + (d.photo ? '<img src="' + d.photo + '" style="width:100%;border-radius:14px;margin-top:8px">' : '')
    + '<label class="btn block sm" style="text-align:center;margin-top:8px">' + (d.photo ? '更换照片' : '📷 上传实物照片（选填）') + '<input type="file" accept="image/*" style="display:none" data-ph></label>'
    + memoField(d) + '<div class="btns">' + (d.status !== 'redeemed' ? '<button class="btn primary block" data-r>标记为已兑换</button>' : '') + '</div>', b => memoBind(b, d));
  $('[data-ph]', box).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const url = await shrinkImage(f, 800); closeSheet(); await act(() => commit([['draws', Object.assign({}, byId('draws', id), {photo: url})]]), '照片已保存'); setTimeout(() => drawOpen(id), 80); } catch(err){ toast('照片处理失败：' + err.message, true); } };
  const r = $('[data-r]', box); if (r) r.onclick = () => { closeSheet(); act(() => commit([['draws', Object.assign({}, byId('draws', id), {status: 'redeemed', redeemedAt: nowISO()})]]), '已兑换 🎉'); };
}
function memoField(d){ return '<label class="f">纪念备注（选填）</label><textarea class="i" data-memo style="min-height:56px" placeholder="这次奖励想记住什么">' + esc(d.memo||'') + '</textarea>'; }
function memoBind(box, d){ const t = $('[data-memo]', box); t.addEventListener('change', () => commit([['draws', Object.assign({}, byId('draws', d.id), {memo: t.value})]]).then(() => toast('备注已保存')).catch(e => toast('保存失败：' + e.message, true))); }
function shrinkImage(file, max){
  return new Promise((ok, no) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .78)); };
    img.onerror = () => no(new Error('无法读取图片')); img.src = u; });
}
function rvSkins(){
  const own = ownedSkins(), cur = curSkin(), y = +today().slice(0,4);
  const card = (s, has) => '<div class="skin-cell' + (s.id === cur ? ' on' : '') + '"' + (has ? ' onclick="skinOpen(\'' + s.id + '\')"' : '') + '>' + (has ? skinSwatch(s, 54) : '<span class="swatch locked" style="width:54px;height:54px">?</span>') + '<div class="small" style="margin-top:4px">' + (has ? esc(s.name) : (s.rare ? s.n + '/12' : s.m + ' 月')) + '</div>' + (s.id === cur ? '<div class="small" style="color:var(--forest);font-weight:700">使用中</div>' : '') + '</div>';
  let h = '<div class="small muted" style="margin:2px 0 8px">皮肤只改变颜色和背景花纹，不会改变功能、数据和布局。已获得 ' + (SKINS.filter(s => own.has(s.id)).length + rareOf(y).filter(s => own.has(s.id)).length) + ' 款。</div>';
  h += '<div class="card"><b style="font-size:14.5px">默认</b><div class="skin-grid">' + card(DEFAULT_SKIN, true) + '</div></div>';
  h += '<div class="card"><b style="font-size:14.5px">月份皮肤</b><div class="skin-grid">' + SKINS.map(s => card(s, own.has(s.id))).join('') + '</div></div>';
  h += '<div class="card"><b style="font-size:14.5px;color:#9A7420">✦ ' + y + ' 年度稀有</b>' + (RARE_READY ? '' : '<div class="small muted">正在设计中，设计好后开放。</div>') + '<div class="skin-grid">' + rareOf(y).map(s => card(s, own.has(s.id))).join('') + '</div></div>';
  const past = [...new Set(S.draws.filter(d => /^r\d{4}/.test(d.skinId||'')).map(d => +d.skinId.slice(1,5)))].filter(x => x < y).sort((a,b) => b - a);
  past.forEach(py => { h += '<div class="card"><b style="font-size:14.5px">' + py + ' 年度纪念档案</b><div class="small muted">没解锁的已留作纪念，不会进入之后的奖池。</div><div class="skin-grid">' + rareOf(py).map(s => card(s, own.has(s.id))).join('') + '</div></div>'; });
  return h;
}
function skinOpen(id){ const s = skinById(id); sheet('<h3>' + esc(s.name) + '</h3><div class="small muted">' + esc(s.sub) + '</div>' + skinPreview(s) + '<div class="btns"><button class="btn grow" onclick="closeSheet();skinTry(\'' + id + '\')">预览整个 App</button><button class="btn primary grow" onclick="closeSheet();skinApply(\'' + id + '\')"' + (id === curSkin() ? ' disabled' : '') + '>' + (id === curSkin() ? '使用中' : '应用') + '</button></div>'); }
function rvPrizes(){
  const ps = S.prizes.slice().sort((a,b) => (b.active - a.active) || (a.createdAt||'').localeCompare(b.createdAt||''));
  let h = '<div class="btns" style="margin-top:0"><button class="btn primary block" onclick="prizeEdit()">＋ 添加实物奖励</button></div><div class="small muted" style="margin-bottom:6px">实物奖励由你自己设定，比如一杯奶茶、一本想买的书。停用后不会被抽到，以前的中奖记录会保留。</div>';
  h += ps.length ? ps.map(p => '<div class="card row" style="padding:10px 12px;' + (p.active ? '' : 'opacity:.55') + '">' + (p.img ? '<img src="' + p.img + '" class="thumb">' : '<span class="thumb" style="display:grid;place-items:center;font-size:22px;background:var(--leaf2)">🎁</span>') + '<div class="grow" style="cursor:pointer" onclick="prizeEdit(\'' + p.id + '\')"><div class="t" style="font-size:14.5px">' + esc(p.name) + '</div><div class="small muted">' + (p.qty === '' || p.qty == null ? '数量不限' : '剩 ' + p.qty + ' 份') + (p.how ? ' · ' + esc(p.how) : '') + '</div></div><button class="btn sm" onclick="prizeToggle(\'' + p.id + '\')">' + (p.active ? '停用' : '启用') + '</button></div>').join('') : '<div class="card"><div class="empty">还没有实物奖励。</div></div>';
  return h;
}
function prizeEdit(id){
  const p = id ? byId('prizes', id) : {active: true, qty: ''}; let img = p.img || '';
  const box = sheet('<h3>' + (id ? '编辑奖励' : '添加实物奖励') + '</h3><label class="f">名称</label><input class="i" name="name" value="' + esc(p.name||'') + '" placeholder="比如：周末看一场电影">'
    + '<label class="f">图片（选填）</label><div class="row"><span id="pimg">' + (img ? '<img src="' + img + '" class="thumb">' : '') + '</span><label class="btn sm">选择图片<input type="file" accept="image/*" style="display:none" data-im></label></div>'
    + '<label class="f">描述（选填）</label><input class="i" name="desc" value="' + esc(p.desc||'') + '"><label class="f">兑换方式（选填）</label><input class="i" name="how" value="' + esc(p.how||'') + '" placeholder="比如：自己去买 / 找家人兑换">'
    + '<label class="f">可兑换数量（选填，不填 = 不限）</label><input class="i" type="number" min="0" name="qty" value="' + esc(p.qty ?? '') + '">'
    + '<div class="small muted">修改不会影响已经抽中的记录，它们保存的是当时的奖品信息。</div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-im]', box).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { img = await shrinkImage(f, 600); $('#pimg', box).innerHTML = '<img src="' + img + '" class="thumb">'; } catch(err){ toast(err.message, true); } };
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const v = formVals(box); if (!v.name) return toast('请填写名称', true); const q = v.qty === '' ? '' : Math.max(0, parseInt(v.qty) || 0);
    closeSheet(); act(() => commit([['prizes', Object.assign({}, p, {id: p.id || uid('pz'), name: v.name, desc: v.desc, how: v.how, qty: q, img, active: q === 0 ? false : p.active, createdAt: p.createdAt || nowISO(), updatedAt: nowISO()})]]), '已保存'); };
}
function prizeToggle(id){ const p = byId('prizes', id); if (!p.active && p.qty === 0) return toast('数量已用完，请先编辑增加数量', true); act(() => commit([['prizes', Object.assign({}, p, {active: !p.active})]]), p.active ? '已停用' : '已启用'); }
function rvLog(){
  const ts = S.tickets.slice().sort((a,b) => b.at.localeCompare(a.at));
  let h = '<div class="card" style="padding:4px 14px">' + (ts.length ? ts.map(t => '<div class="item"><div class="grow"><div class="t small">' + esc(t.text) + '</div><div class="m">' + fmtT(t.at) + '</div></div><b style="color:' + (t.delta > 0 ? 'var(--forest)' : 'var(--muted)') + '">' + (t.delta > 0 ? '+' : '') + t.delta + '</b></div>').join('') : '<div class="empty">还没有抽奖券记录。</div>') + '</div>';
  h += '<div class="card small" style="line-height:1.8"><b>抽奖规则</b><br>· 每周（周一到周日）达成一项得 1 张：正式计划完成率 ≥ 80%、复习正确率 ≥ 80%、7 天都有学习、完成自选挑战。<br>· 当天完成任务、做过复习或写了复盘，就算学习了一天。<br>· 每周一自动结算上周；周一没打开，下次打开时补结算。<br>· 抽奖券不能购买，永久有效，抽奖次数不限。<br>· 奖池：你添加的实物奖励、月份皮肤' + (RARE_READY ? '、年度稀有皮肤。每年 12 月，没集齐的稀有皮肤优先抽到。' : '。年度稀有皮肤设计中，之后开放。') + '<br>· 抽奖结果先保存再揭晓，保存失败不会扣券。记录不能删除或修改。</div>';
  return h;
}
