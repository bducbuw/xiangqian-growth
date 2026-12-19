// Growth 3.0 · 第二阶段：知识库与复习
const MASTERY = {new:'未学习', learning:'学习中', mastered:'已掌握', weak:'待巩固'};
const MASTERY_TAG = {new:'gray', learning:'info', mastered:'', weak:'warn'};
const DEFAULT_TAGS = ['重点','高频考点','易错','难点','需要理解','记忆困难'];
const REL_KIND = {related:'相关知识', pre:'前置知识', ext:'延伸知识', confuse:'容易混淆'};
const INTERVALS = [1, 3, 7, 15, 30, 60, 90]; // 第 n 阶段答对后，下次在多少天后
const CARD_F = [['core','核心内容'],['keyPoints','重点'],['difficulties','难点'],['examples','例子'],['pitfalls','易错点']];
const SRC_F = [['url','网址'],['book','书名'],['author','作者'],['publisher','出版社'],['chapter','章节'],['page','页码'],['note','简短笔记']];

const allTags = () => [...new Set(DEFAULT_TAGS.concat(LS.get('tags', []), ...S.cards.map(c => c.tags||[])))];
const liveCards = () => S.cards.filter(c => !c.archived);
const clozesOf = cid => S.clozes.filter(z => z.cardId === cid);
const subjName = id => (byId('subjects', id)||{}).name || '';
const reviewLimit = () => +LS.get('reviewLimit', 10) || 10;
const normAns = s => String(s||'').normalize('NFKC').replace(/\s+/g, '').replace(/[。．.，,；;：:！!？?"'“”‘’]/g, '').toLowerCase();

/* ---------- 今日复习队列 ---------- */
// 当天第一次打开时生成，当天内保持稳定；逾期题优先，超出每日数量的顺延
function reviewQueue(){
  const d = today(); let q = LS.get('reviewDay', null);
  const due = S.clozes.filter(z => !z.archived && z.next && z.next <= d && (byId('cards', z.cardId) && !byId('cards', z.cardId).archived));
  if (!q || q.day !== d){
    const pick = due.sort((a,b) => a.next.localeCompare(b.next) || (a.stage||0) - (b.stage||0)).slice(0, reviewLimit()).map(z => z.id);
    q = {day: d, ids: pick}; LS.set('reviewDay', q);
  } else {
    // 当天新增到期题且还有空位时补进来
    const room = reviewLimit() - q.ids.length;
    if (room > 0){ const add = due.filter(z => !q.ids.includes(z.id)).sort((a,b) => a.next.localeCompare(b.next)).slice(0, room).map(z => z.id); if (add.length){ q.ids = q.ids.concat(add); LS.set('reviewDay', q); } }
  }
  const ids = q.ids.filter(id => byId('clozes', id));
  const doneIds = new Set(S.reviews.filter(r => r.day === d && r.mode !== 'random' && r.result !== 'skip').map(r => r.clozeId));
  const skipIds = new Set(S.reviews.filter(r => r.day === d && r.mode !== 'random' && r.result === 'skip').map(r => r.clozeId));
  return {ids, done: ids.filter(id => doneIds.has(id)), todo: ids.filter(id => !doneIds.has(id) && !skipIds.has(id)), skipped: ids.filter(id => skipIds.has(id) && !doneIds.has(id)), waiting: Math.max(0, due.length - ids.filter(id => !doneIds.has(id)).length)};
}
function homeReviewStat(){
  const q = reviewQueue();
  if (!q.ids.length) return '<button class="stat" onclick="location.hash=\'#/kb\'"><small>今日复习</small><b class="soft">今日无需复习</b><span>&nbsp;</span></button>';
  return '<button class="stat" onclick="reviewStart()"><small>今日复习</small><b>' + q.done.length + '/' + q.ids.length + '</b><span>' + (q.todo.length ? '道题' : '已完成') + '</span></button>';
}
function homeReviewSection(){
  const q = reviewQueue();
  if (!q.ids.length) return section('review', '今日复习', '<div class="empty">今日无需复习。</div><div class="btns"><button class="btn sm" onclick="location.hash=\'#/kb\'">📚 打开知识库</button></div>', {closed: true});
  const p = Math.round(q.done.length / q.ids.length * 100);
  let b = '<div class="row small"><span class="grow">已完成 ' + q.done.length + ' / ' + q.ids.length + ' 道</span><span class="muted">' + p + '%</span></div>' + bar(p);
  b += '<details style="margin-top:8px"><summary class="small muted" style="cursor:pointer;padding:4px 0">展开今天的题目</summary>' + q.ids.map(id => { const z = byId('clozes', id), c = byId('cards', z.cardId) || {}; const dn = q.done.includes(id); return '<div class="item ' + (dn ? 'done' : '') + '"><div class="grow"><div class="t">' + esc(c.title) + '</div><div class="m">' + (z.next < today() ? '逾期 · ' : '') + '第 ' + ((z.stage||0)+1) + ' 阶段' + (q.skipped.includes(id) ? ' · 已跳过' : '') + '</div></div>' + (dn ? '<span class="tag">✓</span>' : '') + '</div>'; }).join('') + '</details>';
  b += '<div class="btns">' + (q.todo.length || q.skipped.length ? '<button class="btn primary grow" onclick="reviewStart()">' + (q.done.length ? '继续复习' : '开始复习') + '</button>' : '<span class="small muted grow">今天的复习完成了 🌱</span>') + '<button class="btn sm" onclick="location.hash=\'#/kb\'">知识库</button></div>';
  if (q.waiting && !q.todo.length) b += '<div class="small muted" style="margin-top:6px">还有 ' + q.waiting + ' 道到期题顺延到之后，可以在知识库里多练。</div>';
  return section('review', '今日复习', b, {count: q.done.length + '/' + q.ids.length});
}

/* ---------- 知识库首页 ---------- */
let KBF = {q:'', subj:'', tag:'', st:'', fav:false, arch:false, tab:'cards'};
const kbScope = () => KBF.goal || '';
const scopeCards = () => liveCards().filter(c => !kbScope() || (c.goalIds||[]).includes(kbScope()));
const kbQS = () => kbScope() ? '?g=' + kbScope() : '';
function scopeQueue(){
  const q = reviewQueue(), g = kbScope(); if (!g) return q;
  const ok = id => { const z = byId('clozes', id), c = z && byId('cards', z.cardId); return c && (c.goalIds||[]).includes(g); };
  return {ids: q.ids.filter(ok), done: q.done.filter(ok), todo: q.todo.filter(ok), skipped: q.skipped.filter(ok), waiting: 0};
}
function viewKB(q, sub){
  KBF.goal = (q && q.g) || '';
  return sub === 'list' ? kbListView() : kbHub();
}
// 知识库主页：总知识库和每个目标的知识库共用
function kbHub(){
  const g = kbScope(), goal = g && byId('goals', g);
  const cs = scopeCards(), st = {}; cs.forEach(c => st[c.mastery||'new'] = (st[c.mastery||'new']||0) + 1);
  const rq = scopeQueue();
  const subs = S.subjects.filter(sj => !g || cs.some(c => (c.subjectIds||[]).includes(sj.id)));
  const tags = new Set(); cs.forEach(c => (c.tags||[]).forEach(t => tags.add(t)));
  const tile = (ic, name, num, sub, click, badge) => '<div class="card gtile" onclick="' + click + '">' + (badge ? '<span class="gbadge">' + badge + '</span>' : '') + '<div class="gtile-i">' + ic + '</div><div style="min-width:0"><div class="gtile-n">' + name + '</div><div class="gtile-v">' + num + '</div><div class="small muted">' + sub + '</div></div></div>';
  const back = g ? '#/goal/' + g : '#/me';
  let h = '<div class="topbar"><button class="iconbtn" onclick="location.hash=\'' + back + '\'">‹</button><h1>' + (goal ? '知识与资料' : '知识库') + '</h1></div>';
  if (goal) h += '<div class="small muted" style="margin:-4px 2px 8px">只显示「' + esc(goal.name) + '」相关的知识</div>';
  h += '<input class="i" id="kbq" placeholder="搜索知识点名称、关键词、标签、题目" value="' + esc(KBF.q) + '" oninput="KBF.q=this.value;kbHubSearch()">';
  h += '<div id="kbhs"></div><div id="kbtiles"><div class="gtiles">'
    + tile('📇', '知识卡片', cs.length + ' 张', '已掌握 ' + (st.mastered||0) + ' · 待巩固 ' + (st.weak||0), 'location.hash=\'#/kb/list' + kbQS() + '\'')
    + tile('🔁', '今日复习', rq.ids.length ? rq.done.length + ' / ' + rq.ids.length : '—', rq.ids.length ? (rq.todo.length || rq.skipped.length ? '点开始复习' : '今天已完成') : '今日无需复习', 'reviewStart(kbScope())', rq.todo.length || '')
    + tile('➕', '新建与导入', '添加知识', '新建卡片 · 导入 JSON', 'kbAdd()')
    + tile('🤖', 'AI 整理', '学习资料', '提示词 · 导出给 AI', 'kbAI()')
    + tile('🗂️', '科目分类', subs.length + ' 个', g ? '这个目标用到的' : '一张卡可属于多个', 'subjManage()')
    + tile('🏷️', '标签', tags.size + ' 个', '在用的标签', 'tagManage()')
    + tile('📊', '统计', (st.mastered||0) + ' 张已掌握', '掌握情况与正确率', 'kbStats(kbScope())')
    + tile('⚙️', '复习设置', '每天 ' + reviewLimit() + ' 道', '所有目标共用', 'kbLimit()')
    + '</div><button class="btn primary block" style="margin:10px 0" onclick="randomTest(kbScope())">🎲 随机测试</button>';
  if (g){
    const ts = S.tasks.filter(t => t.goalId === g && t.learnState && t.learnState !== 'imported');
    if (ts.length) h += '<div class="card"><h4>学习整理状态</h4>' + ts.map(t => '<div class="item"><div class="grow"><div class="t">' + esc(t.title) + '</div><div class="m">' + LEARN_STATE[t.learnState] + '</div></div><button class="btn sm" onclick="learnToKB(\'' + t.id + '\')">' + (t.learnJson ? '继续导入' : '去整理') + '</button></div>').join('') + '</div>';
  }
  h += '</div>';
  if (KBF.q) setTimeout(kbHubSearch, 0);
  return h;
}
function kbHubSearch(){
  const box = $('#kbhs'), tiles = $('#kbtiles'); if (!box) return;
  if (!KBF.q.trim()){ box.innerHTML = ''; tiles.style.display = ''; return; }
  tiles.style.display = 'none'; box.innerHTML = '<div id="kbres"></div>';
  const keep = {subj: KBF.subj, st: KBF.st, tag: KBF.tag, fav: KBF.fav, arch: KBF.arch};
  Object.assign(KBF, {subj:'', st:'', tag:'', fav:false, arch:false}); kbList(); Object.assign(KBF, keep);
}
function kbAdd(){
  const g = kbScope();
  const box = sheet('<h3>添加知识</h3><div class="btns" style="flex-direction:column"><button class="btn block primary" data-k="new">＋ 新建知识卡片</button><button class="btn block" data-k="imp">📥 导入 JSON</button><button class="btn block ghost" data-k="x">关闭</button></div>');
  box.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); await new Promise(r => setTimeout(r, 60));
    if (b.dataset.k === 'new') cardEdit(null, g ? {goalIds:[g]} : undefined);
    if (b.dataset.k === 'imp') kbImport('', g ? {goalId: g, after: () => render()} : undefined); });
}
function kbAI(){
  const g = kbScope();
  const box = sheet('<h3>让 AI 帮你整理</h3><div class="small muted">把课本、笔记交给外部 AI，整理成知识卡片和挖空题，再导入回来。</div><div class="btns" style="flex-direction:column"><button class="btn block" data-k="pr">📋 复制 AI 提示词</button><button class="btn block" data-k="ai">🤖 导出资料包（AI 协作）</button><button class="btn block ghost" data-k="x">关闭</button></div>');
  box.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); await new Promise(r => setTimeout(r, 60));
    if (b.dataset.k === 'pr') kbPrompts(); if (b.dataset.k === 'ai') aiExport(g ? {type:'knowledge', goalId: g} : {type:'knowledge'}); });
}
async function kbLimit(){
  const v = await promptBox('每天复习题数', '所有目标共用。题目过多时会顺延到之后，逾期题优先', String(reviewLimit())); if (v === null) return;
  const n = parseInt(v); if (!(n > 0 && n <= 200)) return toast('请输入 1 到 200 之间的数字', true);
  LS.set('reviewLimit', n); const q = LS.get('reviewDay', null);
  if (q && q.day === today() && q.ids.length > n){ const dn = new Set(S.reviews.filter(r => r.day === today() && r.mode !== 'random').map(r => r.clozeId)); q.ids = q.ids.filter(id => dn.has(id)).concat(q.ids.filter(id => !dn.has(id))).slice(0, Math.max(n, q.ids.filter(id => dn.has(id)).length)); LS.set('reviewDay', q); }
  toast('已设为每天 ' + n + ' 道'); render();
}
// 卡片列表页
function kbListView(){
  const g = kbScope();
  let h = '<div class="topbar"><button class="iconbtn" onclick="location.hash=\'#/kb' + kbQS() + '\'">‹</button><h1>知识卡片</h1></div>';
  h += '<input class="i" id="kbq" placeholder="搜索知识点名称、关键词、标签" value="' + esc(KBF.q) + '" oninput="KBF.q=this.value;kbList()">';
  const cs = scopeCards();
  const subs = S.subjects.slice().sort((a,b) => (a.order||0) - (b.order||0)).filter(sj => !g || cs.some(c => (c.subjectIds||[]).includes(sj.id)));
  h += '<div class="tabs" style="margin-top:10px"><button class="' + (!KBF.subj ? 'on' : '') + '" onclick="KBF.subj=\'\';render()">全部</button>' + subs.map(s => '<button class="' + (KBF.subj === s.id ? 'on' : '') + '" onclick="KBF.subj=\'' + s.id + '\';render()">' + esc(s.name) + '</button>').join('') + '<button onclick="subjManage()">＋ 分类</button></div>';
  h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:4px"><select class="i" style="width:auto;padding:6px 10px;font-size:13px" onchange="KBF.st=this.value;render()"><option value="">全部状态</option>' + opt(MASTERY, KBF.st) + '</select><select class="i" style="width:auto;padding:6px 10px;font-size:13px" onchange="KBF.tag=this.value;render()"><option value="">全部标签</option>' + allTags().map(t => '<option' + (KBF.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select><button class="btn sm' + (KBF.fav ? ' primary' : '') + '" onclick="KBF.fav=!KBF.fav;render()">★ 收藏</button><button class="btn sm' + (KBF.arch ? ' primary' : '') + '" onclick="KBF.arch=!KBF.arch;render()">归档</button></div>';
  h += '<div id="kbres"></div><div class="btns"><button class="btn primary grow" onclick="cardEdit(null' + (g ? ', {goalIds:[\'' + g + '\']}' : '') + ')">＋ 新建知识卡片</button><button class="btn grow" onclick="kbAdd()">📥 导入 JSON</button></div>';
  setTimeout(kbList, 0);
  return h;
}
function kbList(){
  const el = $('#kbres'); if (!el) return;
  const kw = KBF.q.trim().toLowerCase();
  let cs = S.cards.filter(c => KBF.arch ? c.archived : !c.archived);
  if (KBF.subj) cs = cs.filter(c => (c.subjectIds||[]).includes(KBF.subj));
  if (KBF.st) cs = cs.filter(c => (c.mastery||'new') === KBF.st);
  if (KBF.tag) cs = cs.filter(c => (c.tags||[]).includes(KBF.tag));
  if (KBF.fav) cs = cs.filter(c => c.fav);
  if (KBF.goal) cs = cs.filter(c => (c.goalIds||[]).includes(KBF.goal));
  let h = '';
  if (kw){
    const hit = c => [c.title, c.keywords, (c.tags||[]).join(' ')].join(' ').toLowerCase().includes(kw);
    const cards = cs.filter(hit);
    const zs = S.clozes.filter(z => { const c = byId('cards', z.cardId); return c && (KBF.arch ? c.archived : !c.archived) && (!KBF.goal || (c.goalIds||[]).includes(KBF.goal)) && [z.question, (z.answers||[]).join(' ')].join(' ').toLowerCase().includes(kw); });
    h += '<div class="group-h">知识卡片 · ' + cards.length + '</div>' + (cards.length ? cards.map(cardRow).join('') : '<div class="empty">没有匹配的卡片。</div>');
    h += '<div class="group-h">挖空题 · ' + zs.length + '</div>' + (zs.length ? '<div class="card" style="padding:4px 14px">' + zs.slice(0, 30).map(z => '<div class="item" style="cursor:pointer" onclick="location.hash=\'#/card/' + z.cardId + '\'"><div class="grow"><div class="t small">' + esc(z.question) + '</div><div class="m">' + esc((byId('cards', z.cardId)||{}).title) + '</div></div></div>').join('') + '</div>' : '<div class="empty">没有匹配的题目。</div>');
  } else {
    cs.sort((a,b) => (b.fav?1:0) - (a.fav?1:0) || (b.updatedAt||'').localeCompare(a.updatedAt||''));
    h += cs.length ? cs.map(cardRow).join('') : '<div class="card"><div class="empty">' + (S.cards.length ? '没有符合条件的卡片。' : '知识库还是空的。可以新建卡片，或导入外部 AI 整理好的 JSON。') + '</div></div>';
  }
  el.innerHTML = h;
}
function cardRow(c){
  const zs = clozesOf(c.id), due = zs.filter(z => z.next && z.next <= today()).length;
  return '<div class="card" style="cursor:pointer;padding:12px 14px" onclick="location.hash=\'#/card/' + c.id + '\'"><div class="row"><b class="grow" style="font-size:15px">' + (c.fav ? '★ ' : '') + esc(c.title) + '</b><span class="tag ' + MASTERY_TAG[c.mastery||'new'] + '">' + MASTERY[c.mastery||'new'] + '</span></div>'
    + '<div class="small muted" style="margin:3px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(c.core) + '</div>'
    + '<div>' + (c.subjectIds||[]).map(id => '<span class="tag gray">' + esc(subjName(id)) + '</span>').join('') + (c.tags||[]).map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '<span class="small muted">' + zs.length + ' 道题' + (due ? ' · ' + due + ' 道到期' : '') + '</span></div></div>';
}
function srcRow(s){ return '<div class="item"><div class="grow"><div class="t small">' + esc(srcTitle(s)) + '</div><div class="m">' + esc([s.author, s.publisher, s.chapter, s.page ? '第 ' + s.page + ' 页' : ''].filter(Boolean).join(' · ')) + (s.note ? '<br>' + esc(s.note) : '') + '</div>' + (s.url ? '<a class="small" href="' + esc(s.url) + '" target="_blank" rel="noopener">打开网址</a>' : '') + '</div></div>'; }
const srcTitle = s => s.book || s.url || s.note || '未命名资料';
function kbMore(){
  const box = sheet('<h3>知识库</h3><div class="btns" style="flex-direction:column"><button class="btn block" data-k="pr">📋 AI 提示词</button><button class="btn block" data-k="stats">📊 知识库统计</button><button class="btn block" data-k="subj">🗂️ 管理科目分类</button><button class="btn block" data-k="tags">🏷️ 管理标签</button><button class="btn block" data-k="lim">⚙️ 每天复习题数（现在 ' + reviewLimit() + ' 道）</button><button class="btn block" data-k="ai">🤖 让 AI 整理学习资料</button></div>');
  box.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; closeSheet(); await new Promise(r => setTimeout(r, 60));
    if (k === 'pr') kbPrompts(); if (k === 'stats') kbStats(); if (k === 'subj') subjManage(); if (k === 'tags') tagManage(); if (k === 'src') srcList();
    if (k === 'ai') aiExport({type:'knowledge'});
    if (k === 'lim'){ const v = await promptBox('每天复习题数', '题目过多时会顺延到之后，逾期题优先', String(reviewLimit())); if (v !== null){ const n = parseInt(v); if (!(n > 0 && n <= 200)) return toast('请输入 1 到 200 之间的数字', true); LS.set('reviewLimit', n); const q = LS.get('reviewDay', null); if (q && q.day === today() && q.ids.length > n){ const dn = new Set(S.reviews.filter(r => r.day === today() && r.mode !== 'random').map(r => r.clozeId)); q.ids = q.ids.filter(id => dn.has(id)).concat(q.ids.filter(id => !dn.has(id))).slice(0, Math.max(n, q.ids.filter(id => dn.has(id)).length)); LS.set('reviewDay', q); } toast('已设为每天 ' + n + ' 道'); render(); } }
  });
}
function kbStats(g){
  const cs = g ? liveCards().filter(c => (c.goalIds||[]).includes(g)) : liveCards(), st = {}, cid = new Set(cs.map(c => c.id)); cs.forEach(c => st[c.mastery||'new'] = (st[c.mastery||'new']||0) + 1);
  const since = addDays(today(), -6), rs = S.reviews.filter(r => r.day >= since && r.result !== 'skip' && (!g || cid.has(r.cardId)));
  const ok = rs.filter(r => r.result === 'right').length;
  const zs = S.clozes.filter(z => cid.has(z.cardId));
  sheet('<h3>' + (g ? '这个目标的知识统计' : '知识库统计') + '</h3><dl class="kv"><dt>知识卡片</dt><dd>' + cs.length + ' 张' + (g ? '' : '（归档 ' + S.cards.filter(c => c.archived).length + ' 张）') + '</dd>' + Object.keys(MASTERY).map(k => '<dt>' + MASTERY[k] + '</dt><dd>' + (st[k]||0) + ' 张</dd>').join('') + '<dt>挖空题</dt><dd>' + zs.length + ' 道</dd><dt>当前到期</dt><dd>' + zs.filter(z => z.next && z.next <= today()).length + ' 道</dd><dt>近 7 天复习</dt><dd>' + rs.length + ' 次，正确率 ' + (rs.length ? Math.round(ok / rs.length * 100) + '%' : '—') + '</dd><dt>累计复习</dt><dd>' + S.reviews.filter(r => r.result !== 'skip' && (!g || cid.has(r.cardId))).length + ' 次</dd></dl><div class="btns"><button class="btn block" onclick="closeSheet()">关闭</button></div>');
}

/* ---------- 科目分类与标签 ---------- */
function subjManage(){
  const list = S.subjects.slice().sort((a,b) => (a.order||0) - (b.order||0));
  const box = sheet('<h3>科目分类</h3><div class="small muted">一个知识点可以同时属于多个分类。删除分类不会删除卡片。</div>' + (list.length ? list.map((s, i) => '<div class="item"><div class="grow t">' + esc(s.name) + ' <span class="small muted">' + S.cards.filter(c => (c.subjectIds||[]).includes(s.id)).length + ' 张</span></div><button class="mini" data-up="' + s.id + '"' + (i ? '' : ' disabled') + '>↑</button><button class="mini" data-rn="' + s.id + '">改名</button><button class="mini" data-del="' + s.id + '">删除</button></div>').join('') : '<div class="empty">还没有分类。</div>') + '<div class="btns"><button class="btn primary block" data-add>＋ 新建分类</button></div>');
  box.addEventListener('click', async e => {
    const t = e.target;
    if (t.dataset.add !== undefined){ const v = await promptBox('新建分类', '分类名称，比如「兽医药理学」'); if (v){ await act(() => commit([['subjects', {id: uid('sj'), name: v, order: S.subjects.length, createdAt: nowISO()}]]), '已添加'); closeSheet(); setTimeout(subjManage, 60); } }
    if (t.dataset.rn){ const s = byId('subjects', t.dataset.rn); const v = await promptBox('修改分类名称', '名称', s.name); if (v){ await act(() => commit([['subjects', Object.assign({}, s, {name: v})]]), '已修改'); closeSheet(); setTimeout(subjManage, 60); } }
    if (t.dataset.up){ const i = list.findIndex(s => s.id === t.dataset.up); const a = list[i-1], b = list[i]; const items = list.map((s, j) => ['subjects', Object.assign({}, s, {order: s === a ? i : s === b ? i-1 : j})]); await act(() => commit(items)); closeSheet(); setTimeout(subjManage, 60); }
    if (t.dataset.del){ const s = byId('subjects', t.dataset.del); if (!await confirmBox('删除分类「' + s.name + '」？', '卡片会保留，只是不再属于这个分类。', '删除', true)) return; const items = S.cards.filter(c => (c.subjectIds||[]).includes(s.id)).map(c => ['cards', Object.assign({}, c, {subjectIds: c.subjectIds.filter(x => x !== s.id)})]); await act(async () => { if (items.length) await commit(items); await dbDelete('subjects', s.id); S.subjects = S.subjects.filter(x => x.id !== s.id); }, '分类已删除'); if (KBF.subj === s.id) KBF.subj = ''; closeSheet(); setTimeout(subjManage, 60); }
  });
}
function tagManage(){
  const custom = LS.get('tags', []);
  const box = sheet('<h3>标签</h3><div class="small muted">删除标签只会从卡片上去掉它，不会删除卡片。</div><div style="margin:8px 0">' + allTags().map(t => '<span class="tag' + (DEFAULT_TAGS.includes(t) ? '' : ' info') + '" style="font-size:13px;padding:4px 10px;margin:3px">' + esc(t) + (DEFAULT_TAGS.includes(t) ? '' : ' <b data-del="' + esc(t) + '" style="cursor:pointer">✕</b>') + '</span>').join('') + '</div><div class="btns"><button class="btn primary block" data-add>＋ 新建标签</button></div>');
  box.addEventListener('click', async e => {
    if (e.target.dataset.add !== undefined){ const v = await promptBox('新建标签', '标签名称'); if (v){ LS.set('tags', [...new Set(custom.concat(v))]); closeSheet(); setTimeout(tagManage, 60); } }
    const d = e.target.dataset.del; if (d){ if (!await confirmBox('删除标签「' + d + '」？', '卡片不会被删除。', '删除', true)) return; LS.set('tags', custom.filter(x => x !== d)); const items = S.cards.filter(c => (c.tags||[]).includes(d)).map(c => ['cards', Object.assign({}, c, {tags: c.tags.filter(x => x !== d)})]); if (items.length) await act(() => commit(items)); closeSheet(); setTimeout(tagManage, 60); }
  });
}
function srcList(){
  const box = sheet('<h3>资料索引</h3><div class="small muted">暂不支持上传 PDF 和图片，先记录资料出处。</div>' + (S.sources.length ? S.sources.map(s => srcRow(s).replace('</div></div>', '</div><button class="mini" data-e="' + s.id + '">编辑</button></div>')).join('') : '<div class="empty">还没有资料。</div>') + '<div class="btns"><button class="btn primary block" data-add>＋ 添加资料</button></div>');
  box.addEventListener('click', async e => { if (e.target.dataset.add !== undefined){ closeSheet(); setTimeout(() => srcEdit(), 60); } if (e.target.dataset.e){ closeSheet(); setTimeout(() => srcEdit(e.target.dataset.e), 60); } });
}
function srcEdit(id, cb){
  const s = id ? byId('sources', id) : {};
  const box = sheet('<h3>' + (id ? '编辑资料' : '添加资料') + '</h3>' + SRC_F.map(([k, l]) => '<label class="f">' + l + '</label>' + (k === 'note' ? '<textarea class="i" name="' + k + '">' + esc(s[k]||'') + '</textarea>' : '<input class="i" name="' + k + '" value="' + esc(s[k]||'') + '">')).join('') + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => { const v = formVals(box); if (!SRC_F.some(([k]) => v[k])) return toast('至少填写一项', true); const o = Object.assign({}, s, v, {id: s.id || uid('src'), updatedAt: nowISO(), createdAt: s.createdAt || nowISO()}); closeSheet(); await act(() => commit([['sources', o]]), '资料已保存'); if (cb) cb(o.id); };
}

/* ---------- 卡片详情 ---------- */
function viewCard(id){
  const c = byId('cards', id); if (!c) return '<div class="topbar"><button class="iconbtn" onclick="history.back()">‹</button><h1>卡片不存在</h1></div><div class="empty">这张卡片可能已被删除。</div>';
  const zs = clozesOf(c.id), src = c.sourceId && byId('sources', c.sourceId), sug = masterySuggest(c);
  let h = '<div class="topbar"><button class="iconbtn" onclick="history.back()">‹</button><h1>知识卡片</h1><button class="iconbtn" onclick="cardMore(\'' + c.id + '\')">⋯</button></div>';
  if (c.archived) h += '<div class="alert warn">这张卡片已归档，不会出现在复习里。<button class="btn ghost sm" onclick="cardArchive(\'' + c.id + '\', false)">恢复</button></div>';
  h += '<div class="card"><div class="row"><span class="tag ' + MASTERY_TAG[c.mastery||'new'] + '" style="cursor:pointer" onclick="cardMastery(\'' + c.id + '\')">' + MASTERY[c.mastery||'new'] + ' ▾</span><span class="grow"></span><button class="iconbtn" style="width:34px;height:34px;color:' + (c.fav ? 'var(--warn)' : 'var(--muted)') + '" onclick="cardFav(\'' + c.id + '\')">' + (c.fav ? '★' : '☆') + '</button></div>'
    + '<h2 style="margin:8px 0 4px;font-size:21px;color:var(--forest)">' + esc(c.title) + '</h2><div class="small muted">' + [(c.subjectIds||[]).map(subjName).filter(Boolean).join('、'), (c.tags||[]).join(' · ')].filter(Boolean).join(' · ') + '</div>'
    + (c.keywords ? '<div class="small muted">关键词：' + esc(c.keywords) + '</div>' : '') + '</div>';
  if (sug) h += '<div class="alert info">' + esc(sug.text) + '<div class="btns"><button class="btn sm primary" onclick="cardSetMastery(\'' + c.id + '\',\'' + sug.to + '\',\'采纳系统建议\')">改为「' + MASTERY[sug.to] + '」</button><button class="btn sm ghost" onclick="cardDismissSug(\'' + c.id + '\',\'' + sug.to + '\')">保持现状</button></div></div>';
  CARD_F.forEach(([k, l]) => { if (c[k]) h += '<div class="card"><div class="small" style="color:var(--forest);font-weight:600;margin-bottom:4px">' + l + '</div><div style="white-space:pre-wrap">' + esc(c[k]) + '</div></div>'; });
  (c.custom||[]).forEach(m => { if (m.name || m.text) h += '<div class="card"><div class="small" style="color:var(--forest);font-weight:600;margin-bottom:4px">' + esc(m.name) + '</div><div style="white-space:pre-wrap">' + esc(m.text) + '</div></div>'; });
  // 关联知识
  const rel = (c.rel||[]).map(r => ({r, card: byId('cards', r.id)})).filter(x => x.card);
  const back = S.cards.filter(x => x.id !== c.id && (x.rel||[]).some(r => r.id === c.id) && !(c.rel||[]).some(r => r.id === x.id));
  h += '<div class="card"><div class="row"><b class="grow small" style="color:var(--forest)">关联知识</b><button class="btn sm" onclick="cardRel(\'' + c.id + '\')">＋ 关联</button></div>' + (rel.length || back.length ? rel.map(({r, card}) => '<div class="item"><span class="tag gray">' + REL_KIND[r.kind] + '</span><div class="grow t" style="cursor:pointer;color:var(--forest)" onclick="location.hash=\'#/card/' + card.id + '\'">' + esc(card.title) + '</div><button class="mini" onclick="cardUnrel(\'' + c.id + '\',\'' + card.id + '\')">✕</button></div>').join('') + back.map(x => '<div class="item"><span class="tag gray">被关联</span><div class="grow t" style="cursor:pointer;color:var(--forest)" onclick="location.hash=\'#/card/' + x.id + '\'">' + esc(x.title) + '</div></div>').join('') : '<div class="empty">还没有关联其他知识点。</div>') + '</div>';
  if (src) h += '<div class="card"><b class="small" style="color:var(--forest)">来源资料</b>' + srcRow(src) + '</div>';
  if ((c.goalIds||[]).length) h += '<div class="small muted" style="margin:4px 2px">关联目标：' + c.goalIds.map(g => byId('goals', g)).filter(Boolean).map(g => '<a href="#/goal/' + g.id + '/know">' + esc(g.name) + '</a>').join('、') + '</div>';
  // 挖空题
  h += '<div class="group-h" style="margin-top:14px">挖空题 · ' + zs.length + ' 道</div>';
  h += zs.length ? '<div class="card" style="padding:4px 14px">' + zs.map(z => '<div class="item"><div class="grow"><div class="t small">' + esc(z.question) + '</div><div class="m">答案：' + esc((z.answers||[]).join(' / ')) + ' · 第 ' + ((z.stage||0)+1) + ' 阶段 · 下次 ' + (z.next ? fmtD(z.next) : '—') + ' · 已复习 ' + (z.count||0) + ' 次</div></div><button class="mini" onclick="clozeEdit(\'' + c.id + '\',\'' + z.id + '\')">改</button></div>').join('') + '</div>' : '<div class="card"><div class="empty">还没有挖空题。加上题目后才会进入复习。</div></div>';
  h += '<div class="btns"><button class="btn grow" onclick="clozeEdit(\'' + c.id + '\')">＋ 添加挖空题</button>' + (zs.length ? '<button class="btn primary grow" onclick="practiceStart([' + zs.map(z => '\'' + z.id + '\'').join(',') + '], \'card\')">练习这张卡</button>' : '') + '</div>';
  h += '<div class="foot-note">创建于 ' + fmtT(c.createdAt) + (c.updatedAt ? ' · 更新于 ' + fmtT(c.updatedAt) : '') + '</div>';
  return h;
}
function masterySuggest(c){
  const zs = clozesOf(c.id); if (!zs.length) return null;
  const logs = S.reviews.filter(r => r.cardId === c.id && r.result !== 'skip').sort((a,b) => b.at.localeCompare(a.at));
  if (!logs.length) return null;
  const m = c.mastery || 'new', dis = c.sugDismissed || {};
  const recentWrong = logs.slice(0, 3).filter(r => r.result === 'wrong').length;
  let to = null, text = '';
  if (recentWrong >= 2 && m !== 'weak'){ to = 'weak'; text = '最近 3 次复习里错了 ' + recentWrong + ' 次，建议标为「待巩固」。'; }
  else if (zs.every(z => (z.stage||0) >= 4) && !recentWrong && m !== 'mastered'){ to = 'mastered'; text = '这张卡的题目都已经连续答对到 30 天阶段，建议标为「已掌握」。'; }
  else if ((m === 'new') && logs.length){ to = 'learning'; text = '已经开始复习这张卡，建议标为「学习中」。'; }
  if (!to || dis[to] === logs.length) return null;
  return {to, text};
}

/* ---------- 卡片编辑 ---------- */
function cardEdit(id, pre){
  const c = id ? byId('cards', id) : Object.assign({mastery:'new', tags:[], subjectIds: KBF.subj ? [KBF.subj] : [], goalIds: [], custom:[]}, pre||{});
  const subs = S.subjects.slice().sort((a,b) => (a.order||0) - (b.order||0));
  const box = sheet('<h3>' + (id ? '编辑知识卡片' : '新建知识卡片') + '</h3>'
    + '<label class="f">知识点名称 *</label><input class="i" name="title" value="' + esc(c.title||'') + '">'
    + '<label class="f">核心内容 *</label><textarea class="i" name="core">' + esc(c.core||'') + '</textarea>'
    + CARD_F.slice(1).map(([k, l]) => '<label class="f">' + l + '（选填）</label><textarea class="i" name="' + k + '" style="min-height:56px">' + esc(c[k]||'') + '</textarea>').join('')
    + '<label class="f">关键词（选填，方便搜索）</label><input class="i" name="keywords" value="' + esc(c.keywords||'') + '">'
    + '<div id="cust"></div><button class="btn sm" data-addc style="margin-top:6px">＋ 自定义模块</button>'
    + '<label class="f">科目分类</label><div>' + (subs.length ? subs.map(s => '<label class="tag gray" style="font-size:13px;padding:4px 10px;margin:3px;cursor:pointer"><input type="checkbox" data-sj="' + s.id + '"' + ((c.subjectIds||[]).includes(s.id) ? ' checked' : '') + ' style="width:14px;height:14px;vertical-align:-2px"> ' + esc(s.name) + '</label>').join('') : '<span class="small muted">还没有分类，可在知识库顶部「＋ 分类」添加。</span>') + '</div>'
    + '<label class="f">标签</label><div>' + allTags().map(t => '<label class="tag" style="font-size:13px;padding:4px 10px;margin:3px;cursor:pointer"><input type="checkbox" data-tg="' + esc(t) + '"' + ((c.tags||[]).includes(t) ? ' checked' : '') + ' style="width:14px;height:14px;vertical-align:-2px"> ' + esc(t) + '</label>').join('') + '</div>'
    + '<label class="f">关联目标</label><div>' + (S.goals.length ? S.goals.filter(g => g.status !== 'dropped').map(g => '<label class="tag info" style="font-size:13px;padding:4px 10px;margin:3px;cursor:pointer"><input type="checkbox" data-gl="' + g.id + '"' + ((c.goalIds||[]).includes(g.id) ? ' checked' : '') + ' style="width:14px;height:14px;vertical-align:-2px"> ' + esc(g.name) + '</label>').join('') : '<span class="small muted">还没有目标。</span>') + '</div>'
    + '<label class="f">来源资料</label><div class="row"><select class="i grow" name="sourceId"><option value="">不关联</option>' + S.sources.map(s => '<option value="' + s.id + '"' + (c.sourceId === s.id ? ' selected' : '') + '>' + esc(srcTitle(s)) + '</option>').join('') + '</select><button class="btn sm" data-src>＋ 新资料</button></div>'
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  let custom = (c.custom||[]).map(m => Object.assign({}, m));
  const drawC = () => { $('#cust', box).innerHTML = custom.map((m, i) => '<div class="card" style="box-shadow:none;padding:10px;margin:8px 0"><div class="row"><input class="i grow" data-cn="' + i + '" placeholder="模块名称，比如「记忆口诀」" value="' + esc(m.name) + '"><button class="mini" data-cd="' + i + '">✕</button></div><textarea class="i" data-ct="' + i + '" style="min-height:50px;margin-top:6px">' + esc(m.text) + '</textarea></div>').join(''); };
  drawC();
  box.addEventListener('input', e => { const t = e.target; if (t.dataset.cn) custom[t.dataset.cn].name = t.value; if (t.dataset.ct) custom[t.dataset.ct].text = t.value; });
  box.addEventListener('click', e => { const t = e.target; if (t.dataset.cd){ custom.splice(+t.dataset.cd, 1); drawC(); } });
  $('[data-addc]', box).onclick = () => { custom.push({name:'', text:''}); drawC(); };
  $('[data-src]', box).onclick = () => srcEdit(null, nid => { const sel = $('[name=sourceId]', box); sel.insertAdjacentHTML('beforeend', '<option value="' + nid + '" selected>' + esc(srcTitle(byId('sources', nid))) + '</option>'); });
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); ['title','core'].forEach(k => v[k] = (v[k]||'').trim());
    if (!v.title || !v.core) return toast('知识点名称和核心内容必填', true);
    Object.keys(v).forEach(k => { if (k.startsWith('sj') || k.startsWith('tg')) delete v[k]; });
    const o = Object.assign({}, c, v, {
      id: c.id || uid('cd'), subjectIds: $$('[data-sj]', box).filter(x => x.checked).map(x => x.dataset.sj), tags: $$('[data-tg]', box).filter(x => x.checked).map(x => x.dataset.tg),
      goalIds: $$('[data-gl]', box).filter(x => x.checked).map(x => x.dataset.gl), custom: custom.filter(m => m.name || m.text), updatedAt: nowISO(), createdAt: c.createdAt || nowISO(), mastery: c.mastery || 'new', rel: c.rel || []
    });
    closeSheet();
    await act(() => commit([['cards', o], ev('kb', (id ? '修改' : '新建') + '知识卡片「' + o.title + '」', {cardId: o.id})]), '已保存');
    if (!id) location.hash = '#/card/' + o.id;
  };
}
function cardMore(id){
  const c = byId('cards', id);
  const box = sheet('<h3>' + esc(c.title) + '</h3><div class="btns" style="flex-direction:column"><button class="btn block" data-k="edit">✏️ 编辑卡片</button><button class="btn block" data-k="ai">🤖 让 AI 补充挖空题</button><button class="btn block" data-k="arch">' + (c.archived ? '♻️ 恢复' : '🗄️ 归档') + '</button><button class="btn block danger" data-k="del">彻底删除</button></div>');
  box.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; closeSheet(); await new Promise(r => setTimeout(r, 60));
    if (k === 'edit') cardEdit(id);
    if (k === 'arch') cardArchive(id, !c.archived);
    if (k === 'ai') aiExport({type:'knowledge', goalId: (c.goalIds||[])[0], content: c.title + '：' + c.core});
    if (k === 'del') cardDelete(id);
  });
}
function cardArchive(id, on){ const c = byId('cards', id); act(() => commit([['cards', Object.assign({}, c, {archived: on, archivedAt: on ? nowISO() : null})], ev('kb', (on ? '归档' : '恢复') + '知识卡片「' + c.title + '」', {cardId: id})]), on ? '已归档，可以随时恢复' : '已恢复'); }
async function cardDelete(id){
  const c = byId('cards', id), zs = clozesOf(id);
  if (!await confirmBox('彻底删除「' + c.title + '」？', '会同时删除它的 ' + zs.length + ' 道挖空题和复习记录，删除后无法恢复。只是暂时不用的话，建议改用归档。', '继续', true)) return;
  if (!await confirmBox('再确认一次', '确定彻底删除这张卡片吗？', '彻底删除', true)) return;
  const rel = S.cards.filter(x => (x.rel||[]).some(r => r.id === id)).map(x => ['cards', Object.assign({}, x, {rel: x.rel.filter(r => r.id !== id)})]);
  await act(async () => {
    if (rel.length) await commit(rel);
    await dbDeleteMany([['cards', id], ...zs.map(z => ['clozes', z.id]), ...S.reviews.filter(r => r.cardId === id).map(r => ['reviews', r.id])]);
    S.cards = S.cards.filter(x => x.id !== id); S.clozes = S.clozes.filter(z => z.cardId !== id); S.reviews = S.reviews.filter(r => r.cardId !== id);
    await commit([ev('kb', '彻底删除知识卡片「' + c.title + '」')]);
  }, '已删除');
  location.hash = '#/kb/list' + kbQS();
}
function cardFav(id){ const c = byId('cards', id); act(() => commit([['cards', Object.assign({}, c, {fav: !c.fav})]]), c.fav ? '已取消收藏' : '已收藏'); }
function cardMastery(id){
  const c = byId('cards', id);
  const box = sheet('<h3>掌握状态</h3><div class="small muted">状态由你决定，系统只会给出建议。</div><div class="btns" style="flex-direction:column">' + Object.entries(MASTERY).map(([k, v]) => '<button class="btn block' + ((c.mastery||'new') === k ? ' primary' : '') + '" data-m="' + k + '">' + v + '</button>').join('') + '</div>');
  box.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; closeSheet(); cardSetMastery(id, m, '手动修改'); });
}
function cardSetMastery(id, m, how){ const c = byId('cards', id); act(() => commit([['cards', Object.assign({}, c, {mastery: m, updatedAt: nowISO()})], ev('kb', '「' + c.title + '」掌握状态：' + MASTERY[c.mastery||'new'] + ' → ' + MASTERY[m] + '（' + how + '）', {cardId: id})]), '已更新'); }
function cardDismissSug(id, to){ const c = byId('cards', id); const n = S.reviews.filter(r => r.cardId === id && r.result !== 'skip').length; act(() => commit([['cards', Object.assign({}, c, {sugDismissed: Object.assign({}, c.sugDismissed, {[to]: n})})]])); }
function cardRel(id){
  const others = S.cards.filter(x => x.id !== id && !x.archived);
  if (!others.length) return toast('还没有其他卡片可以关联', true);
  const box = sheet('<h3>关联知识</h3><label class="f">关系</label><select class="i" name="kind">' + opt(REL_KIND, 'related') + '</select><label class="f">选择知识点</label><input class="i" id="rq" placeholder="搜索"><div id="rl" style="max-height:40vh;overflow:auto"></div>');
  const draw = () => { const kw = $('#rq', box).value.trim().toLowerCase(); $('#rl', box).innerHTML = others.filter(x => !kw || x.title.toLowerCase().includes(kw)).slice(0, 50).map(x => '<div class="item" style="cursor:pointer" data-id="' + x.id + '"><div class="grow t">' + esc(x.title) + '</div><span class="muted">＋</span></div>').join(''); };
  $('#rq', box).oninput = draw; draw();
  $('#rl', box).onclick = e => { const it = e.target.closest('[data-id]'); if (!it) return; const c = byId('cards', id); const rel = (c.rel||[]).filter(r => r.id !== it.dataset.id).concat([{id: it.dataset.id, kind: $('[name=kind]', box).value}]); closeSheet(); act(() => commit([['cards', Object.assign({}, c, {rel})]]), '已关联'); };
}
function cardUnrel(id, oid){ const c = byId('cards', id); act(() => commit([['cards', Object.assign({}, c, {rel: (c.rel||[]).filter(r => r.id !== oid)})]]), '已解除关联'); }

/* ---------- 挖空题编辑 ---------- */
function clozeEdit(cardId, zid){
  const c = byId('cards', cardId), z = zid ? byId('clozes', zid) : {};
  const box = sheet('<h3>' + (zid ? '修改挖空题' : '添加挖空题') + '</h3><div class="small muted">先写完整句子，再选中要挖空的词点「挖空选中部分」；也可以直接用 ____ 表示空格。</div>'
    + '<label class="f">题目</label><textarea class="i" name="question">' + esc(z.question || c.core || '') + '</textarea><div class="btns" style="margin-top:6px"><button class="btn sm" data-hole>✂️ 挖空选中部分</button></div>'
    + '<label class="f">正确答案（可接受的多个答案用「/」分开）</label><input class="i" name="answers" value="' + esc((z.answers||[]).join(' / ')) + '">'
    + '<label class="f">解析（选填）</label><textarea class="i" name="explanation" style="min-height:56px">' + esc(z.explanation||'') + '</textarea>'
    + '<div class="btns">' + (zid ? '<button class="btn danger" data-del>删除</button>' : '') + '<button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  const ta = $('[name=question]', box);
  $('[data-hole]', box).onclick = () => {
    const s = ta.selectionStart, e = ta.selectionEnd; if (s === e) return toast('请先在题目里选中要挖空的词', true);
    const word = ta.value.slice(s, e); ta.value = ta.value.slice(0, s) + '____' + ta.value.slice(e);
    const ans = $('[name=answers]', box); const cur = ans.value.split('/').map(x => x.trim()).filter(Boolean); if (!cur.includes(word.trim())) ans.value = cur.concat(word.trim()).join(' / ');
  };
  $('[data-x]', box).onclick = () => closeSheet();
  const del = $('[data-del]', box); if (del) del.onclick = async () => { if (!await confirmBox('删除这道题？', '它的复习安排也会一起删除，答题历史会保留在卡片的复习记录中。', '删除', true)) return; closeSheet(); await act(async () => { await dbDelete('clozes', zid); S.clozes = S.clozes.filter(x => x.id !== zid); }, '已删除'); };
  $('[data-ok]', box).onclick = () => {
    const v = formVals(box), answers = v.answers.split('/').map(x => x.trim()).filter(Boolean);
    if (!v.question) return toast('请填写题目', true);
    if (!v.question.includes('__')) return toast('题目里还没有挖空（____）', true);
    if (!answers.length) return toast('请填写正确答案', true);
    const o = Object.assign({}, newCloze(cardId), z, {question: v.question, answers, explanation: v.explanation, updatedAt: nowISO()});
    closeSheet(); act(() => commit([['clozes', o]]), '已保存');
  };
}
function newCloze(cardId){ return {id: uid('cz'), cardId, stage: 0, next: addDays(today(), INTERVALS[0]), firstAt: nowISO(), count: 0, createdAt: nowISO()}; }

/* ---------- 随机测试 ---------- */
// 从当前范围（总知识库或某个目标）随机抽题；只记录结果，不改复习安排
function randomPool(g, range){
  let cs = liveCards().filter(c => !g || (c.goalIds||[]).includes(g));
  if (range.startsWith('s:')) cs = cs.filter(c => (c.subjectIds||[]).includes(range.slice(2)));
  if (range.startsWith('t:')) cs = cs.filter(c => (c.tags||[]).includes(range.slice(2)));
  const ok = new Set(cs.map(c => c.id));
  let zs = S.clozes.filter(z => ok.has(z.cardId));
  if (range === 'weak') zs = zs.filter(z => { const c = byId('cards', z.cardId) || {}; return z.lastResult === 'wrong' || c.mastery === 'weak' || (c.tags||[]).includes('易错'); });
  return zs;
}
function randomTest(g){
  g = g || '';
  const cs = liveCards().filter(c => !g || (c.goalIds||[]).includes(g));
  if (!randomPool(g, 'all').length) return toast('这里还没有挖空题，先添加或导入知识卡片', true);
  const subs = S.subjects.filter(sj => cs.some(c => (c.subjectIds||[]).includes(sj.id)));
  const tags = [...new Set([].concat(...cs.map(c => c.tags||[])))];
  const goal = g && byId('goals', g);
  const box = sheet('<h3>🎲 随机测试</h3><div class="small muted">' + (goal ? '从「' + esc(goal.name) + '」的知识里抽题。' : '从整个知识库里抽题。') + '只当自测，不会改变复习安排。</div>'
    + '<label class="f">抽多少题</label><select class="i" name="n"><option value="5">5 题</option><option value="10" selected>10 题</option><option value="20">20 题</option><option value="0">全部</option></select>'
    + '<label class="f">范围</label><select class="i" name="range"><option value="all">全部</option><option value="weak">只抽易错（答错过、待巩固、标了易错）</option>'
    + (subs.length ? '<optgroup label="科目">' + subs.map(sj => '<option value="s:' + sj.id + '">' + esc(sj.name) + '</option>').join('') + '</optgroup>' : '')
    + (tags.length ? '<optgroup label="标签">' + tags.map(t => '<option value="t:' + esc(t) + '">' + esc(t) + '</option>').join('') + '</optgroup>' : '') + '</select>'
    + '<div class="small muted" id="rcount" style="margin-top:6px"></div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>开始</button></div>');
  const cnt = () => { const k = randomPool(g, $('[name=range]', box).value).length; $('#rcount', box).textContent = '这个范围共有 ' + k + ' 道题' + (k ? '，一轮里不会重复。' : '。'); };
  $('[name=range]', box).onchange = cnt; cnt();
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => {
    const pool = randomPool(g, $('[name=range]', box).value).map(z => z.id);
    if (!pool.length) return toast('这个范围没有题目，换一个试试', true);
    for (let i = pool.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = +$('[name=n]', box).value; closeSheet();
    setTimeout(() => practiceStart(n ? pool.slice(0, n) : pool, 'random'), 60);
  };
}
function randomEnd(){
  const r = PR.res, n = r.right + r.wrong, wrong = [...new Set(PR.wrong)]; PR = null;
  const tm = addDays(today(), 1);
  const add = wrong.filter(id => { const z = byId('clozes', id); return z && !(z.next && z.next <= tm); });
  const box = sheet('<h3>随机测试完成</h3><div class="stats" style="margin:10px 0"><div class="stat"><small>答对</small><b>' + r.right + '</b></div><div class="stat"><small>答错 / 不会</small><b>' + r.wrong + '</b></div><div class="stat"><small>跳过</small><b>' + r.skip + '</b></div></div>'
    + (n ? '<div class="small">正确率 ' + Math.round(r.right / n * 100) + '%。</div>' : '')
    + (wrong.length ? '<div class="group-h">错题</div>' + wrong.map(id => { const z = byId('clozes', id) || {}; const c = byId('cards', z.cardId) || {}; return '<div class="item"><div class="grow"><div class="m">' + esc(c.title||'') + '</div><div class="t small">' + esc(z.question||'') + '</div><div class="small">答案：<b>' + esc((z.answers||[]).join(' / ')) + '</b></div></div></div>'; }).join('') : (n ? '<div class="small muted" style="margin-top:6px">全部答对，没有错题 🌱</div>' : ''))
    + '<div class="btns" style="flex-direction:column">' + (add.length ? '<button class="btn primary block" data-add>把 ' + add.length + ' 道错题加到明天复习</button>' : (wrong.length ? '<div class="small muted">这些错题明天之前本来就会复习。</div>' : '')) + '<button class="btn block" data-x>好的</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  const b = $('[data-add]', box);
  if (b) b.onclick = () => { closeSheet(); act(() => commit(add.map(id => ['clozes', Object.assign({}, byId('clozes', id), {next: tm})]).concat([ev('kb', '随机测试错题 ' + add.length + ' 道加入明天复习')])), '已加入明天复习'); };
  render();
}

/* ---------- 练习 ---------- */
let PR = null;
function reviewStart(g){
  const keep = KBF.goal; if (typeof g === 'string') KBF.goal = g; else KBF.goal = '';
  const q = scopeQueue(); KBF.goal = keep; const ids = q.todo.concat(q.skipped);
  if (!ids.length) return toast(q.ids.length ? '今天的复习已经完成了' : '今日无需复习');
  practiceStart(ids, 'daily');
}
function practiceStart(ids, mode){ PR = {ids: ids.slice(), i: 0, mode, res: {right:0, wrong:0, skip:0}, wrong: []}; practiceShow(); }
function practiceShow(){
  if (!PR || PR.i >= PR.ids.length) return practiceEnd();
  const z = byId('clozes', PR.ids[PR.i]); if (!z){ PR.i++; return practiceShow(); }
  const c = byId('cards', z.cardId) || {};
  const rc = LS.get('readCard', {}); const read = PR.mode === 'random' || rc[c.id] === today() || rc._all === today();
  const head = '<div class="row small muted"><span class="grow">' + ({daily:'今日复习', random:'随机测试'}[PR.mode] || '练习') + ' · ' + (PR.i+1) + ' / ' + PR.ids.length + '</span><span>' + (PR.mode === 'random' ? '不影响复习安排' : '第 ' + ((z.stage||0)+1) + ' 阶段') + '</span></div>' + bar(PR.i / PR.ids.length * 100);
  if (!read){
    // 先阅读知识卡片
    const box = sheet(head + '<h3 style="margin-top:12px">先读一遍：' + esc(c.title) + '</h3><div class="card" style="box-shadow:none;white-space:pre-wrap">' + esc(c.core) + '</div>' + (c.keyPoints ? '<div class="small"><b>重点：</b>' + esc(c.keyPoints) + '</div>' : '') + (c.pitfalls ? '<div class="small"><b>易错：</b>' + esc(c.pitfalls) + '</div>' : '') + '<div class="btns"><button class="btn primary block" data-go>读完了，开始答题</button></div><div class="btns"><button class="btn ghost" data-skipread>今天不再先显示卡片</button></div>');
    const go = all => { const r = LS.get('readCard', {}); if (all) r._all = today(); r[c.id] = today(); LS.set('readCard', r); closeSheet(); setTimeout(practiceShow, 60); };
    $('[data-go]', box).onclick = () => go(false);
    $('[data-skipread]', box).onclick = () => go(true);
    return;
  }
  const box = sheet(head + '<div class="small muted" style="margin-top:12px">' + esc(c.title) + '</div><div class="card" style="box-shadow:none;font-size:16px;line-height:1.8;white-space:pre-wrap">' + esc(z.question).replace(/_{2,}/g, '<span style="display:inline-block;min-width:52px;border-bottom:2px solid var(--forest)">&nbsp;</span>') + '</div>'
    + '<input class="i" name="ans" placeholder="填写答案" autocomplete="off"><div id="pfb"></div>'
    + '<div class="btns" id="pbtn"><button class="btn grow" data-k="skip">跳过</button><button class="btn grow" data-k="dunno">不会</button><button class="btn primary grow" data-k="sub">提交</button></div>');
  setTimeout(() => $('[name=ans]', box).focus(), 150);
  $('[name=ans]', box).onkeydown = e => { if (e.key === 'Enter') $('[data-k=sub]', box).click(); };
  box.addEventListener('click', e => {
    const k = e.target.dataset.k; if (!k) return;
    if (k === 'skip'){ closeSheet(); return practiceRecord(z, 'skip', '').then(() => { PR.res.skip++; PR.i++; setTimeout(practiceShow, 60); }); }
    const ans = $('[name=ans]', box).value.trim();
    if (k === 'sub' && !ans) return toast('先填写答案，不会可以点「不会」', true);
    const auto = k === 'sub' && (z.answers||[]).some(a => normAns(a) === normAns(ans));
    $('[name=ans]', box).disabled = true;
    $('#pfb', box).innerHTML = '<div class="alert ' + (auto ? 'ok' : k === 'dunno' ? 'warn' : 'info') + '">' + (auto ? '✓ 答对了' : k === 'dunno' ? '没关系，看看答案' : '答案和标准不完全一样，请你判断是否答对') + '</div>'
      + '<dl class="kv"><dt>你的答案</dt><dd>' + (ans ? esc(ans) : '—') + '</dd><dt>正确答案</dt><dd><b>' + esc((z.answers||[]).join(' / ')) + '</b></dd>' + (z.explanation ? '<dt>解析</dt><dd>' + esc(z.explanation) + '</dd>' : '') + '</dl>'
      + '<details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">查看原始知识卡片</summary><div class="small" style="white-space:pre-wrap;margin-top:4px">' + esc(c.core) + '</div></details>';
    $('#pbtn', box).innerHTML = auto ? '<button class="btn grow" data-r="wrong">其实不确定，算错</button><button class="btn primary grow" data-r="right">下一题</button>' : k === 'dunno' ? '<button class="btn primary block" data-r="wrong">记住了，下一题</button>' : '<button class="btn grow danger" data-r="wrong">算答错</button><button class="btn primary grow" data-r="right">算答对</button>';
    $('#pbtn', box).onclick = ev2 => { const r = ev2.target.dataset.r; if (!r) return; closeSheet(); practiceRecord(z, r, ans, auto ? 'auto' : 'user').then(() => { PR.res[r]++; if (r === 'wrong') PR.wrong.push(z.id); PR.i++; setTimeout(practiceShow, 60); }); };
  });
}
// 答对进入下一阶段；答错 1 天后重新复习（回到第 1 阶段）；跳过不改变安排
async function practiceRecord(z, result, answer, judge){
  const c = byId('cards', z.cardId) || {};
  const log = ['reviews', {id: uid('rv'), clozeId: z.id, cardId: z.cardId, day: today(), at: nowISO(), result, answer, judge: judge||'', stageBefore: z.stage||0, mode: PR ? PR.mode : ''}];
  if (result === 'skip' || (PR && PR.mode === 'random')) return act(() => commit([log])); // 随机测试只记录，不改复习安排
  let stage = z.stage||0, next;
  if (result === 'right'){ stage = Math.min(stage + 1, INTERVALS.length - 1); next = addDays(today(), INTERVALS[stage]); }
  else { stage = 0; next = addDays(today(), 1); }
  const items = [log, ['clozes', Object.assign({}, z, {stage, next, count: (z.count||0) + 1, lastResult: result, lastAt: nowISO()})]];
  return act(() => commit(items));
}
function practiceEnd(){
  if (PR.mode === 'random') return randomEnd();
  const r = PR.res, n = r.right + r.wrong; const mode = PR.mode; PR = null;
  const q = reviewQueue();
  sheet('<h3>' + (mode === 'daily' ? '今天的复习完成了 🌱' : '练习完成') + '</h3><div class="stats" style="margin:10px 0"><div class="stat"><small>答对</small><b>' + r.right + '</b></div><div class="stat"><small>答错 / 不会</small><b>' + r.wrong + '</b></div><div class="stat"><small>跳过</small><b>' + r.skip + '</b></div></div>' + (n ? '<div class="small">正确率 ' + Math.round(r.right / n * 100) + '%。答错的题会在明天再出现。</div>' : '') + (mode === 'daily' && q.skipped.length ? '<div class="small muted">跳过的 ' + q.skipped.length + ' 道题保留原来的安排，今天还可以再做。</div>' : '') + '<div class="btns"><button class="btn primary block" onclick="closeSheet()">好的</button></div>');
  render();
}

/* ---------- 导入知识 JSON ---------- */
// 支持 {cards:[...]}、[...]，以及 AI 协作中心 knowledge 类型的结果
function parseKnowledge(obj){
  const arr = Array.isArray(obj) ? obj : Array.isArray(obj && obj.cards) ? obj.cards : null;
  const errs = [], warn = [];
  if (!arr) return {errs: ['找不到 cards 数组。'], warn, cards: []};
  if (!arr.length) errs.push('cards 是空的。');
  const cards = arr.map((k, i) => {
    const n = '第 ' + (i+1) + ' 张';
    const title = String(k.title || k.name || '').trim(), core = String(k.core || k.content || '').trim();
    if (!title || !core) errs.push(n + '缺少知识点名称或核心内容。');
    const cz = (Array.isArray(k.cloze) ? k.cloze : Array.isArray(k.clozes) ? k.clozes : []).map((z, j) => {
      const q = String(z.question||'').trim(), a = (Array.isArray(z.answers) ? z.answers : z.answer != null ? [z.answer] : []).map(x => String(x).trim()).filter(Boolean);
      if (!q || !a.length){ warn.push(n + '第 ' + (j+1) + ' 道题不完整，已跳过。'); return null; }
      if (!/_{2,}/.test(q)) warn.push(n + '第 ' + (j+1) + ' 道题没有 ____ 挖空标记，导入后可以再修改。');
      return {question: q, answers: a, explanation: String(z.explanation||'')};
    }).filter(Boolean);
    const dup = S.cards.find(c => c.title === title);
    if (dup) warn.push(n + '「' + title + '」知识库里已经有同名卡片，导入后会是两张，之后可以自己合并。');
    return {title, core, keyPoints: k.key_points || k.keyPoints || '', difficulties: k.difficulties || '', examples: k.examples || '', pitfalls: k.pitfalls || '', tags: (Array.isArray(k.tags) ? k.tags : []).map(String).filter(t => t && t.length <= 12), relatedNames: Array.isArray(k.related) ? k.related.map(String) : [], clozes: cz};
  });
  return {errs, warn, cards};
}
function kbImport(raw0, ctx){
  ctx = ctx || {};
  const box = sheet('<h3>导入知识 JSON</h3><div class="small muted">还没有 JSON？<a href="javascript:void 0" onclick="closeSheet();setTimeout(kbPrompts,60)" style="color:var(--forest)">先复制 AI 提示词</a></div><label class="f">粘贴外部 AI 整理好的 JSON</label><textarea class="i" name="raw" style="min-height:130px;font-family:monospace;font-size:12.5px">' + esc(raw0||'') + '</textarea><div class="btns"><label class="btn grow" style="text-align:center">选择 JSON 文件<input type="file" accept=".json,application/json,text/plain" style="display:none" data-f></label><button class="btn primary grow" data-ok>检查并预览</button></div><div id="kchk"></div>');
  $('[data-f]', box).onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('[name=raw]', box).value = r.result; }; r.readAsText(f); };
  $('[data-ok]', box).onclick = () => {
    const raw = $('[name=raw]', box).value; let obj;
    try { obj = extractJSON(raw); } catch(e){ return $('#kchk', box).innerHTML = '<div class="alert danger">不是合法的 JSON（' + esc(e.message) + '）。</div>'; }
    const p = parseKnowledge(obj);
    if (p.errs.length) return $('#kchk', box).innerHTML = '<div class="alert danger"><b>不能导入：</b><br>' + p.errs.map(esc).join('<br>') + '</div>';
    closeSheet(); setTimeout(() => kbPreview(p, Object.assign({raw}, ctx)), 60);
  };
}
function kbPreview(p, ctx){
  const subs = S.subjects.slice().sort((a,b) => (a.order||0) - (b.order||0));
  const t = ctx.taskId && byId('tasks', ctx.taskId);
  const gid = ctx.goalId || (t && t.goalId) || '';
  const box = sheet('<h3>预览：' + p.cards.length + ' 张卡片，' + p.cards.reduce((s, c) => s + c.clozes.length, 0) + ' 道挖空题</h3>'
    + (p.warn.length ? '<div class="alert warn">' + p.warn.map(esc).join('<br>') + '</div>' : '')
    + p.cards.map((k, i) => '<div class="card" style="box-shadow:none;padding:12px"><label class="row" style="gap:8px"><input type="checkbox" data-pick="' + i + '" checked><b class="grow">' + esc(k.title) + '</b></label><div class="small" style="margin-top:4px">' + esc(k.core) + '</div>' + (k.tags.length ? '<div>' + k.tags.map(x => '<span class="tag">' + esc(x) + '</span>').join('') + '</div>' : '') + k.clozes.map(z => '<div class="small muted" style="margin-top:3px">✎ ' + esc(z.question) + '（' + esc(z.answers.join(' / ')) + '）</div>').join('') + '</div>').join('')
    + '<label class="f">放入科目分类（选填）</label><select class="i" name="subj"><option value="">不分类</option>' + subs.map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('') + '<option value="__new">＋ 新建分类…</option></select>'
    + '<label class="f">关联目标（选填）</label><select class="i" name="goal"><option value="">不关联</option>' + S.goals.filter(g => g.status !== 'dropped').map(g => '<option value="' + g.id + '"' + (g.id === gid ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('') + '</select>'
    + '<div class="small muted" style="margin-top:6px">保存后挖空题会从明天开始进入复习（1/3/7/15/30/60/90 天）。</div>'
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>确认保存到知识库</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const picks = $$('[data-pick]', box).filter(x => x.checked).map(x => p.cards[+x.dataset.pick]);
    if (!picks.length) return toast('至少选择一张卡片', true);
    let subj = $('[name=subj]', box).value, goal = $('[name=goal]', box).value; const items = [];
    if (subj === '__new'){ const v = await promptBox('新建分类', '分类名称'); if (!v) return; const s = {id: uid('sj'), name: v, order: S.subjects.length, createdAt: nowISO()}; items.push(['subjects', s]); subj = s.id; }
    const made = picks.map(k => ({k, card: {id: uid('cd'), title: k.title, core: k.core, keyPoints: k.keyPoints, difficulties: k.difficulties, examples: k.examples, pitfalls: k.pitfalls, tags: k.tags, subjectIds: subj ? [subj] : [], goalIds: goal ? [goal] : [], mastery: 'learning', rel: [], custom: [], fav: false, from: {taskId: ctx.taskId||'', collabId: ctx.collabId||''}, createdAt: nowISO(), updatedAt: nowISO()}}));
    // 按名称建立关联（只关联本次导入和知识库里已有的卡片）
    made.forEach(({k, card}) => { card.rel = k.relatedNames.map(n => (made.find(m => m.card.title === n) || {}).card || S.cards.find(c => c.title === n)).filter(x => x && x.id !== card.id).map(x => ({id: x.id, kind: 'related'})); });
    made.forEach(({k, card}) => { items.push(['cards', card]); k.clozes.forEach(z => items.push(['clozes', Object.assign(newCloze(card.id), z)])); });
    const newTags = [...new Set(picks.flatMap(k => k.tags))].filter(x => !allTags().includes(x)); if (newTags.length) LS.set('tags', [...new Set(LS.get('tags', []).concat(newTags))]);
    if (t) items.push(['tasks', Object.assign({}, t, {learnState: t.status === 'done' || ctx.finishTask ? 'imported' : t.learnState, status: ctx.finishTask ? 'done' : t.status, doneAt: ctx.finishTask && t.status !== 'done' ? nowISO() : t.doneAt, learnJson: ctx.raw || t.learnJson, cardIds: made.map(m => m.card.id)})]);
    if (ctx.collabId){ const c = byId('collabs', ctx.collabId); if (c) items.push(['collabs', Object.assign({}, c, {state: ctx.keepCollab ? c.state : 'applied', reviewLog: (c.reviewLog||[]).concat([{at: nowISO(), text: (ctx.keepCollab ? '方法说明：' : '采纳：') + made.length + ' 张卡片存入知识库'}])})]); }
    items.push(ev('kb', '导入 ' + made.length + ' 张知识卡片' + (t ? '（来自学习任务「' + t.title + '」）' : ctx.collabId ? '（来自 AI 协作）' : ''), {goalId: goal || undefined, taskId: ctx.taskId}));
    closeSheet();
    await act(() => commit(items), '已存入知识库：' + made.length + ' 张卡片');
    if (ctx.after) ctx.after(); else location.hash = '#/kb/list' + kbQS();
  };
}
// 第一阶段保存过、还没入库的学习资料
function learnToKB(taskId){
  const t = byId('tasks', taskId); if (!t) return;
  if (!t.learnJson) return openTask(taskId);
  kbImport(t.learnJson, {taskId, goalId: t.goalId, after: () => render()});
}

/* ---------- 目标页：知识与资料 ---------- */
function gKnowV2(g){
  const cs = S.cards.filter(c => !c.archived && (c.goalIds||[]).includes(g.id));
  const st = {}; cs.forEach(c => st[c.mastery||'new'] = (st[c.mastery||'new']||0) + 1);
  let h = '<div class="card"><div class="row"><h4 class="grow">知识与资料</h4><button class="btn sm" onclick="location.hash=\'#/kb?g=' + g.id + '\'">在知识库查看</button></div><div class="small muted">' + cs.length + ' 张卡片 · 已掌握 ' + (st.mastered||0) + ' · 待巩固 ' + (st.weak||0) + '</div>' + (cs.length ? '<div class="btns"><button class="btn primary block" onclick="randomTest(\'' + g.id + '\')">🎲 随机测试</button></div>' : '') + '</div>';
  h += cs.length ? cs.slice(0, 20).map(cardRow).join('') + (cs.length > 20 ? '<div class="small muted">还有 ' + (cs.length - 20) + ' 张，去知识库查看。</div>' : '') : '<div class="card"><div class="empty">还没有和这个目标关联的知识卡片。</div></div>';
  h += '<div class="btns"><button class="btn primary grow" onclick="cardEdit(null, {goalIds:[\'' + g.id + '\']})">＋ 新建卡片</button><button class="btn grow" onclick="kbImport(\'\', {goalId:\'' + g.id + '\', after: () => render()})">📥 导入 JSON</button></div>';
  const ts = S.tasks.filter(t => t.goalId === g.id && t.learnState && t.learnState !== 'imported');
  if (ts.length) h += '<div class="card"><h4>学习整理状态</h4>' + ts.map(t => '<div class="item"><div class="grow"><div class="t">' + esc(t.title) + '</div><div class="m">' + LEARN_STATE[t.learnState] + '</div></div><button class="btn sm" onclick="learnToKB(\'' + t.id + '\')">' + (t.learnJson ? '入库' : '去整理') + '</button></div>').join('') + '</div>';
  return h;
}

const KB_FMT = '{\n  "cards": [\n    {\n      "title": "知识点名称",\n      "core": "核心内容（一两句话说清楚）",\n      "key_points": "重点",\n      "difficulties": "难点",\n      "examples": "例子",\n      "pitfalls": "易错点",\n      "tags": ["重点"],\n      "related": ["相关知识点名称"],\n      "cloze": [\n        {"question": "把关键词换成 ____ 的句子", "answers": ["正确答案", "其他可接受的写法"], "explanation": "解析"}\n      ]\n    }\n  ]\n}';
const KB_RULES = '输出要求（非常重要）：\n1. 只输出一个合法的 JSON 对象，结构严格按照下面的格式。\n2. 不要使用 Markdown，不要用 ``` 包裹，不要加标题、解释或任何 JSON 以外的文字。\n3. 每张卡片只讲一个知识点；title 和 core 必须填写，其他字段没有内容就填空字符串或空数组。\n4. 每张卡片配 1 到 3 道挖空题，挖空处用 ____（四个下划线）表示，每个 ____ 只挖一个关键词；answers 列出所有可接受的写法（同义词、简称、中英文）。\n5. tags 从「重点、高频考点、易错、难点、需要理解、记忆困难」里选，也可以自定义。\n6. related 写本次其他卡片的名称，方便自动关联。\n7. 内容必须准确，不确定的地方不要编造，宁可少写。\n8. 内容很多时可以直接生成 .json 文件供下载。\n\n格式：\n' + KB_FMT;
const KB_PROMPTS = [
  {k:'organize', name:'整理学习资料', desc:'把教材、笔记、课件文字整理成卡片和挖空题', ph:'粘贴要整理的内容（也可以之后在 AI 对话里再发图片或文件）', make: c => '你是我的学习助手。请把下面的学习资料整理成知识卡片和挖空题，方便我导入学习 App 复习。\n\n学习资料：\n' + (c || '（见我接下来发送的图片 / 文件）') + '\n\n' + KB_RULES},
  {k:'chapter', name:'按章节生成', desc:'只知道考试和章节名，让 AI 按考点整理', ph:'比如：执业兽医资格考试 · 兽医药理学 · 抗微生物药', make: c => '你是熟悉考试大纲的学习助手。请按考试常考的考点，整理「' + (c || '在这里写考试和章节') + '」的核心知识，生成知识卡片和挖空题。\n\n额外要求：优先整理高频考点和容易混淆的内容；只写你确定准确的内容，不确定的不要写。\n\n' + KB_RULES},
  {k:'mistake', name:'整理错题', desc:'把做错的题变成易错点卡片', ph:'粘贴错题：题目、我的答案、正确答案', make: c => '你是我的学习助手。下面是我做错的题目。请找出每道题背后的知识点，整理成知识卡片：pitfalls 写清楚我错在哪里、怎样区分；挖空题要针对我容易错的地方；tags 加上「易错」。\n\n错题：\n' + (c || '（见我接下来发送的内容）') + '\n\n' + KB_RULES},
  {k:'cloze', name:'只出挖空题', desc:'已有知识点，让 AI 多出几道练习', ph:'粘贴知识点或卡片内容', make: c => '你是我的学习助手。请根据下面的知识点出挖空题，每个知识点一张卡片，每张 2 到 3 道挖空题，从不同角度考查。core 简要概括知识点即可。\n\n知识点：\n' + (c || '（见我接下来发送的内容）') + '\n\n' + KB_RULES},
  {k:'confuse', name:'对比易混淆知识', desc:'把容易搞混的几个概念放在一起对比', ph:'比如：青霉素 和 头孢菌素 的区别', make: c => '你是我的学习助手。请对比下面这些容易混淆的知识点，每个概念一张卡片：pitfalls 写清楚和其他概念的区别，related 互相填写对方名称，挖空题重点考区别。\n\n要对比的内容：' + (c || '（在这里写要对比的概念）') + '\n\n' + KB_RULES},
  {k:'explain', name:'讲懂一个知识点', desc:'看不懂时用，普通对话，不用导入', ph:'写下看不懂的知识点或句子', make: c => '我在备考，下面这个知识点我看不太懂。请用通俗的话给我讲明白：\n1. 一句话说清楚它是什么；\n2. 用一个生活中的例子打比方；\n3. 考试一般怎么考、容易错在哪里；\n4. 给我一个好记的记忆方法。\n不要太长，不确定的内容请直接说明。\n\n知识点：' + (c || '（在这里写）')}
];
function kbPrompts(content, back){
  const box = sheet('<h3>AI 提示词</h3><div class="small muted">选一个场景 → 填内容（选填）→ 复制，粘贴到豆包、DeepSeek、ChatGPT 等。AI 返回 JSON 后，在知识库点「📥 导入 JSON」粘贴即可。</div>'
    + '<label class="f">场景</label><select class="i" name="k">' + KB_PROMPTS.map(p => '<option value="' + p.k + '">' + p.name + '</option>').join('') + '</select><div class="small muted" id="pdesc"></div>'
    + '<label class="f">内容（选填）</label><textarea class="i" name="c" style="min-height:90px">' + esc(content||'') + '</textarea>'
    + '<label class="f">预览</label><textarea class="i" name="pv" readonly style="min-height:140px;font-size:12.5px;background:var(--leaf2)"></textarea>'
    + '<div class="btns"><button class="btn primary grow" data-cp>复制提示词</button><button class="btn grow" data-im>去导入 JSON</button></div>');
  const draw = () => { const p = KB_PROMPTS.find(x => x.k === $('[name=k]', box).value); $('#pdesc', box).textContent = p.desc; $('[name=c]', box).placeholder = p.ph; $('[name=pv]', box).value = p.make($('[name=c]', box).value.trim()); };
  $('[name=k]', box).onchange = draw; $('[name=c]', box).oninput = draw; draw();
  $('[data-cp]', box).onclick = async () => { const t = $('[name=pv]', box).value; try { await navigator.clipboard.writeText(t); toast('已复制，粘贴到 AI 对话框即可'); } catch(e){ const a = $('[name=pv]', box); a.removeAttribute('readonly'); a.select(); try { document.execCommand('copy'); toast('已复制'); } catch(_){ toast('请长按预览框手动复制', true); } } };
  $('[data-im]', box).onclick = () => { closeSheet(); setTimeout(() => back ? back() : kbImport(), 60); };
}
