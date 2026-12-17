// Growth 2.0 Plus · 业务规则
const S = {}; // 内存中的数据副本
const uid = p => (p||'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const nowISO = () => new Date().toISOString();
const pad = n => String(n).padStart(2,'0');
const dkey = d => { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
const today = () => dkey();
const addDays = (k, n) => { const d = new Date(k + 'T00:00:00'); d.setDate(d.getDate()+n); return dkey(d); };
const fmtD = k => { if(!k) return ''; const d = new Date(k + 'T00:00:00'); return (d.getMonth()+1) + '月' + d.getDate() + '日'; };
const fmtT = iso => { if(!iso) return ''; const d = new Date(iso); return dkey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byId = (store, id) => (S[store]||[]).find(x => x.id === id);

const GOAL_KIND = {main:'主要目标', sub:'小目标', independent:'独立目标'};
const GOAL_STATUS = {active:'进行中', paused:'暂停', done:'已完成', dropped:'已放弃'};
const OUT_STATUS = {todo:'未开始', doing:'进行中', review:'待验收', passed:'已达标', improve:'待改进'};
const OUT_KIND = {objective:'客观成果', subjective:'主观成果', mixed:'综合成果'};
const TASK_TYPE = {learn:'学习', practice:'练习', check:'检验', outcome:'成果'};
const PRI = {1:'高', 2:'中', 3:'低'};

async function loadAll(){ for (const s of STORES) S[s] = await dbAll(s); }

// 写入：先写数据库，成功后再更新内存；失败则抛出，界面显示真实失败
async function commit(items){
  await dbPutMany(items);
  items.forEach(([s, o]) => { const arr = S[s]; const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = o; else arr.push(o); });
  LS.set('lastChange', nowISO());
}
function ev(type, text, extra){ return ['events', Object.assign({id: uid('ev'), type, text, at: nowISO()}, extra||{})]; }

/* ---------- 目标 ---------- */
const activeGoals = () => S.goals.filter(g => g.status === 'active');
function parentsOf(id){ return S.links.filter(l => l.childId === id).map(l => byId('goals', l.parentId)).filter(Boolean); }
function childrenOf(id){ return S.links.filter(l => l.parentId === id).map(l => byId('goals', l.childId)).filter(Boolean); }
function outcomesOf(gid){ return S.outcomes.filter(o => o.goalId === gid).sort((a,b) => (a.order||0) - (b.order||0)); }
function outcomeScore(o){ if (o.status === 'passed') return 1; if (o.mode === 'percent') return Math.max(0, Math.min(100, +o.percent||0)) / 100; return 0; }
function goalProgressMode(gid){ return outcomesOf(gid).length ? 'outcome' : 'task'; }
function progressNote(gid){ return goalProgressMode(gid) === 'task' ? '还没有设置阶段成果，暂时按任务完成率计算；设置后改为按阶段成果计算。' : '进度由阶段成果计算，不等于任务完成率。当前阶段：' + esc(currentStage(gid)); }
function goalProgress(gid){
  const os = outcomesOf(gid);
  if (!os.length){ const ts = S.tasks.filter(t => t.goalId === gid && t.status !== 'superseded' && t.status !== 'cancelled'); return ts.length ? Math.round(ts.filter(t => t.status === 'done').length / ts.length * 100) : 0; }
  return Math.round(os.reduce((s,o) => s + (+o.weight||0) * outcomeScore(o), 0));
}
function weightSum(gid){ return outcomesOf(gid).reduce((s,o) => s + (+o.weight||0), 0); }
function currentStage(gid){ const o = outcomesOf(gid).find(o => o.status !== 'passed'); return o ? o.name : (outcomesOf(gid).length ? '全部阶段已达标' : '未设置阶段成果'); }
function goalPriority(g){ return +g.priority || 2; }
async function recordProgress(gid, before, reason, extra){
  const after = goalProgress(gid);
  if (after === before) return;
  const plan = activePlan(gid);
  await commit([['progress', Object.assign({id: uid('pg'), goalId: gid, from: before, to: after, reason, at: nowISO(), source:'用户操作', planVersion: plan ? 'V' + plan.version : ''}, extra||{})]]);
}

/* ---------- 计划 ---------- */
function plansOf(gid){ return S.plans.filter(p => p.goalId === gid); }
function activePlan(gid){ return S.plans.find(p => p.goalId === gid && p.state === 'active'); }
function nextVersion(gid){ return plansOf(gid).reduce((m,p) => Math.max(m, p.version||0), 0) + 1; }
function checkPlan(plan){
  const g = byId('goals', plan.goalId); const severe = [], warn = [];
  if (!g) severe.push('计划没有对应的目标。');
  else if (g.status !== 'active') warn.push('目标当前状态是「' + GOAL_STATUS[g.status] + '」，生效后任务不会出现在首页。');
  const ts = plan.tasks || [];
  if (!ts.length) severe.push('计划里还没有任务。');
  ts.forEach((t, i) => {
    const n = '第 ' + (i+1) + ' 项「' + (t.title || '未命名') + '」';
    if (!t.title) severe.push(n + '缺少任务名称。');
    if (!t.date) severe.push(n + '缺少计划日期。');
    if (!t.standard) warn.push(n + '没有完成标准。');
    if (t.outcomeId && !byId('outcomes', t.outcomeId)) warn.push(n + '关联的阶段成果已不存在。');
    (t.dependsOn||[]).forEach(d => { if (!ts.find(x => x.key === d)) warn.push(n + '的前置任务不在本计划中。'); });
  });
  if (g && g.startDate) ts.forEach(t => { if (t.date && t.date < g.startDate) warn.push('「' + (t.title||'未命名') + '」排在目标起始日期 ' + g.startDate + ' 之前。'); });
  if (g && g.deadline) ts.forEach(t => { if (t.date && t.date > g.deadline) warn.push('「' + (t.title||'未命名') + '」排在目标期限 ' + g.deadline + ' 之后。'); });
  if (g && +g.weeklyHours > 0){
    const perDay = {}; ts.forEach(t => { if (t.date) perDay[t.date] = (perDay[t.date]||0) + (+t.minutes||0); });
    const cap = g.weeklyHours * 60 / 7 * 1.5;
    const over = Object.entries(perDay).filter(([d,m]) => m > cap);
    if (over.length) warn.push(over.length + ' 天的预计耗时超过每周投入时间的日均 1.5 倍（如 ' + fmtD(over[0][0]) + ' 共 ' + over[0][1] + ' 分钟）。');
  }
  if (g && !outcomesOf(g.id).length) warn.push('目标还没有设置阶段成果，进度无法计算。');
  return {severe, warn};
}
function planDiff(plan){
  const cur = activePlan(plan.goalId); if (!cur) return null;
  const sig = t => t.title + '|' + t.date;
  const a = new Set((cur.tasks||[]).map(sig)), b = new Set((plan.tasks||[]).map(sig));
  return {added: (plan.tasks||[]).filter(t => !a.has(sig(t))), removed: (cur.tasks||[]).filter(t => !b.has(sig(t))), cur};
}
async function activatePlan(plan, versionName, reason){
  const items = [], cur = activePlan(plan.goalId), v = nextVersion(plan.goalId), at = nowISO();
  if (cur){
    items.push(['plans', Object.assign({}, cur, {state:'archived', archivedAt: at})]);
    S.tasks.filter(t => t.planId === cur.id && t.status === 'todo').forEach(t => items.push(['tasks', Object.assign({}, t, {status:'superseded', supersededAt: at, supersededBy: 'V' + v})]));
  }
  const keyMap = {};
  (plan.tasks||[]).forEach(t => keyMap[t.key] = uid('tk'));
  (plan.tasks||[]).forEach(t => items.push(['tasks', {
    id: keyMap[t.key], goalId: plan.goalId, planId: plan.id, planVersion: v, title: t.title, type: t.type||'learn', date: t.date,
    minutes: +t.minutes||0, content: t.content||'', action: t.action||'', standard: t.standard||'', priority: +t.priority||2,
    outcomeId: t.outcomeId||'', dependsOn: (t.dependsOn||[]).map(k => keyMap[k]).filter(Boolean), status:'todo', createdAt: at
  }]));
  items.push(['plans', Object.assign({}, plan, {state:'active', version: v, versionName: versionName || ('V' + v), reason: reason||'', activatedAt: at})]);
  items.push(ev('plan', '计划 V' + v + ' 正式生效' + (reason ? '：' + reason : ''), {goalId: plan.goalId}));
  await commit(items);
  return v;
}

/* ---------- 任务 ---------- */
function goalOk(gid){ const g = byId('goals', gid); return g && g.status === 'active'; }
const isOverdue = t => t.status === 'todo' && t.date < today();
function todayFormal(){
  const d = today();
  return S.tasks.filter(t => goalOk(t.goalId) && ((t.date === d && (t.status === 'todo' || t.status === 'done')) || isOverdue(t)));
}
function sortTasks(list){
  return list.slice().sort((a,b) => {
    const ga = goalPriority(byId('goals', a.goalId)||{}), gb = goalPriority(byId('goals', b.goalId)||{});
    if (ga !== gb) return ga - gb;
    if ((a.priority||2) !== (b.priority||2)) return (a.priority||2) - (b.priority||2);
    return (a.date||'').localeCompare(b.date||'');
  });
}
function depsUnfinished(t){ return (t.dependsOn||[]).map(id => byId('tasks', id)).filter(x => x && x.status !== 'done'); }
async function completeTask(t, log){
  const g = byId('goals', t.goalId);
  const items = [['tasks', Object.assign({}, t, {status:'done', doneAt: nowISO(), log: Object.assign({}, t.log||{}, log||{})})]];
  items.push(ev('task', '完成任务「' + t.title + '」', {taskId: t.id, goalId: t.goalId}));
  await commit(items);
}
async function undoTask(t){
  await commit([['tasks', Object.assign({}, t, {status:'todo', doneAt: null})], ev('task', '撤销完成「' + t.title + '」', {taskId: t.id, goalId: t.goalId})]);
}
function tasksOn(d, gid){ return S.tasks.filter(t => t.date === d && t.status !== 'superseded' && (!gid || t.goalId === gid)); }

/* ---------- 今日重点 ---------- */
function systemFocus(){
  const list = sortTasks(todayFormal().filter(t => t.status === 'todo'));
  const over = list.filter(isOverdue), rest = list.filter(t => !isOverdue(t));
  const pick = [...over.slice(0,1), ...rest.filter(t => (t.priority||2) === 1), ...rest].filter((t,i,a) => a.indexOf(t) === i).slice(0,3);
  const out = pick.map(t => ({id: uid('fc'), text: (isOverdue(t) ? '处理逾期：' : '优先完成：') + t.title, taskId: t.id, source:'system'}));
  const pend = S.tasks.filter(t => t.learnState === 'learned_pending').length;
  try { const rq = reviewQueue(); if (rq.todo.length && out.length < 3) out.push({id: uid('fc'), text: '完成今日复习 ' + rq.todo.length + ' 道题', source:'system'}); } catch(e){}
  if (pend && out.length < 3) out.push({id: uid('fc'), text: '整理 ' + pend + ' 项已学完但还没整理的学习内容', source:'system'});
  return out;
}
function focusToday(){ const f = byId('focus', today()); return f ? f.items : systemFocus(); }
async function saveFocus(items){ await commit([['focus', {id: today(), items, edited: true, at: nowISO()}]]); }

/* ---------- 提醒 ---------- */
function reminders(){
  const out = [], d = today();
  const over = S.tasks.filter(t => isOverdue(t) && goalOk(t.goalId));
  if (over.length) out.push({key:'overdue', level:'important', text: over.length + ' 项正式任务已逾期，需要你决定继续、改期还是取消。', go:'#/home'});
  const lastExport = LS.get('lastExport', null), hasData = S.goals.length > 0;
  if (hasData && (!lastExport || (Date.now() - new Date(lastExport)) > 14*864e5)) out.push({key:'export', level:'important', text: lastExport ? '已经超过 14 天没有把备份保存到手机之外。' : '还没有把数据备份到手机之外，建议现在导出一次。', go:'#/backup'});
  const bf = LS.get('autoBackupFail', null); if (bf) out.push({key:'autofail', level:'important', text:'上次自动备份失败：' + bf, go:'#/backup'});
  S.goals.filter(g => g.status === 'active' && outcomesOf(g.id).length && weightSum(g.id) !== 100).forEach(g => out.push({key:'w_' + g.id, level:'normal', text:'「' + g.name + '」阶段成果权重合计 ' + weightSum(g.id) + '%，不是 100%。', go:'#/goal/' + g.id + '/outcomes'}));
  S.plans.filter(p => p.state === 'draft' && goalOk(p.goalId)).forEach(p => out.push({key:'draft_' + p.id, level:'normal', text:'「' + (byId('goals', p.goalId)||{}).name + '」有计划草案还没生效。', go:'#/plan/' + p.id}));
  const lp = S.tasks.filter(t => ['learned_pending','saved_pending','json_saved'].includes(t.learnState)).length;
  if (lp) out.push({key:'learn', level:'normal', text: lp + ' 项学习内容待整理。', go:'#/goals'});
  const rv = (S.collabs||[]).filter(c => c.state === 'review').length;
  if (rv) out.push({key:'ai', level:'important', text: rv + ' 个 AI 结果等待你审核。', go:'#/ai'});
  const st = LS.get('remState', {});
  return out.map(r => Object.assign(r, {state: (st[r.key] && st[r.key].day === d) ? st[r.key].state : 'pending'}));
}
function setRemState(key, state){ const st = LS.get('remState', {}); st[key] = {state, day: today()}; LS.set('remState', st); }

/* ---------- 备份 ---------- */
function isoWeek(d){ d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(d.getUTCFullYear(),0,1)); return d.getUTCFullYear() + '-W' + pad(Math.ceil(((d - y0) / 864e5 + 1) / 7)); }
async function makeSnapshot(kind, label){
  const data = await dbDump();
  const snap = {id: uid('sn'), kind, label: label||'', at: nowISO(), period: kind === 'weekly' ? isoWeek(new Date()) : kind === 'monthly' ? today().slice(0,7) : '', data, schema: 1};
  await dbPut('snapshots', snap); S.snapshots.push(snap); return snap;
}
async function autoBackup(){
  try {
    if (!S.goals.length && !S.tasks.length) return;
    const w = isoWeek(new Date()), m = today().slice(0,7);
    if (!S.snapshots.find(s => s.kind === 'weekly' && s.period === w)) await makeSnapshot('weekly');
    if (!S.snapshots.find(s => s.kind === 'monthly' && s.period === m)) await makeSnapshot('monthly');
    // 每份周备份和月备份都是完整独立的，只清理超出保留数量的最旧备份
    for (const [k, keep] of [['weekly', 8], ['monthly', 12], ['pre-restore', 5]]){
      const list = S.snapshots.filter(s => s.kind === k).sort((a,b) => b.at.localeCompare(a.at));
      for (const s of list.slice(keep)){ await dbDelete('snapshots', s.id); S.snapshots = S.snapshots.filter(x => x.id !== s.id); }
    }
    LS.set('autoBackupFail', null); LS.set('lastAuto', nowISO());
  } catch(e){ LS.set('autoBackupFail', (e && e.message) || '未知错误'); }
}
function buildExport(data){ return {app:'growth-plus', schema:1, version:'2.0-phase5', exportedAt: nowISO(), data}; }
function validateBackup(obj){
  const errs = [];
  if (!obj || typeof obj !== 'object') return ['文件不是有效的 JSON 对象。'];
  if (obj.app !== 'growth-plus') errs.push('这不是 Growth 2.0 Plus 的备份文件。');
  if (!obj.data || typeof obj.data !== 'object') errs.push('备份里没有数据部分。');
  else BACKUP_STORES.forEach(s => { if (obj.data[s] && !Array.isArray(obj.data[s])) errs.push(s + ' 数据格式不对。'); else (obj.data[s]||[]).forEach(o => { if (!o || !o.id) errs.push(s + ' 中有缺少 id 的记录。'); }); });
  return [...new Set(errs)];
}
