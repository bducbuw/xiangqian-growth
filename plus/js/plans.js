// Growth 2.0 Plus · 计划中心
function viewPlans(q){
  const gid = q.g || LS.get('calGoal', '');
  const mode = LS.get('calMode', 'month');
  const sel = LS.get('calSel', today());
  let h = '<div class="topbar"><h1>计划中心</h1><button class="btn sm primary" onclick="planNewPick()">＋ 新计划</button></div>';
  h += '<div class="row" style="gap:8px;flex-wrap:wrap"><select class="i" style="flex:1;min-width:150px" onchange="LS.set(\'calGoal\',this.value);location.replace(\'#/plans\')"><option value="">全部进行中目标</option>' + goalOptions(gid, g => g.status !== 'dropped') + '</select><div class="seg">' + [['month','月'],['week','周'],['day','日']].map(([k,l]) => '<button class="' + (mode === k ? 'on' : '') + '" onclick="LS.set(\'calMode\',\'' + k + '\');render()">' + l + '</button>').join('') + '</div></div>';
  h += '<div class="row" style="margin:12px 0 6px"><button class="iconbtn" onclick="calShift(-1)">‹</button><b class="grow" style="text-align:center">' + calTitle(mode, sel) + '</b><button class="iconbtn" onclick="calShift(1)">›</button></div>';
  if (mode === 'month') h += calMonth(sel, gid) + dayList(sel, gid);
  if (mode === 'week') h += calWeek(sel, gid);
  if (mode === 'day') h += dayList(sel, gid, true);
  h += '<div class="btns" style="justify-content:center"><button class="btn sm ghost" onclick="LS.set(\'calSel\',today());render()">回到今天</button></div>';
  // 各目标计划概览
  const gs = S.goals.filter(g => g.status === 'active' || g.status === 'paused');
  h += section('plist', '各目标的计划', gs.length ? gs.map(g => { const ap = activePlan(g.id), dr = plansOf(g.id).filter(p => p.state === 'draft').length;
    return '<div class="item" onclick="location.hash=\'#/goal/' + g.id + '/plan\'" style="cursor:pointer"><div class="grow"><div class="t">' + esc(g.name) + '</div><div class="m">' + (ap ? '正式计划 ' + esc(ap.versionName || 'V' + ap.version) : '还没有正式计划') + (dr ? ' · 草案 ' + dr + ' 份' : '') + '</div></div><span class="muted">›</span></div>'; }).join('') : '<div class="empty">先去目标中心创建目标。</div>');
  return h;
}
function calTitle(mode, sel){ const d = new Date(sel + 'T00:00:00'); if (mode === 'month') return d.getFullYear() + ' 年 ' + (d.getMonth()+1) + ' 月'; if (mode === 'week'){ const s = weekStart(sel); return fmtD(s) + ' – ' + fmtD(addDays(s, 6)); } return fmtD(sel) + ' · 星期' + '日一二三四五六'[d.getDay()]; }
function weekStart(k){ const d = new Date(k + 'T00:00:00'); const w = (d.getDay() + 6) % 7; return addDays(k, -w); }
function calShift(n){ const mode = LS.get('calMode','month'), sel = LS.get('calSel', today()); let k;
  if (mode === 'month'){ const d = new Date(sel + 'T00:00:00'); d.setDate(1); d.setMonth(d.getMonth() + n); k = dkey(d); }
  else k = addDays(sel, mode === 'week' ? 7*n : n);
  LS.set('calSel', k); render(); }
function visTasks(d, gid){ return tasksOn(d, gid).filter(t => (gid ? true : goalOk(t.goalId)) && t.status !== 'cancelled'); }
function calMonth(sel, gid){
  const d0 = new Date(sel + 'T00:00:00'); d0.setDate(1); const first = dkey(d0); const start = weekStart(first);
  let h = '<div class="cal">' + '一二三四五六日'.split('').map(w => '<div class="wd">' + w + '</div>').join('');
  for (let i = 0; i < 42; i++){
    const k = addDays(start, i); const ts = visTasks(k, gid); const inM = k.slice(0,7) === first.slice(0,7);
    if (i >= 35 && !inM) break;
    h += '<button class="d' + (inM ? '' : ' out') + (k === today() ? ' today' : '') + (k === sel ? ' sel' : '') + '" onclick="LS.set(\'calSel\',\'' + k + '\');render()"><div>' + (+k.slice(8)) + '</div><div class="dots">' + ts.slice(0,6).map(t => '<i class="' + (t.status === 'done' ? 'ok' : isOverdue(t) ? 'o' : '') + '"></i>').join('') + '</div></button>';
  }
  return h + '</div><div class="small muted" style="margin:6px 0">● 待完成　<span style="color:var(--sage)">●</span> 已完成　<span style="color:var(--warn)">●</span> 逾期</div>';
}
function calWeek(sel, gid){
  const s = weekStart(sel); let h = '';
  for (let i = 0; i < 7; i++){ const k = addDays(s, i); const ts = visTasks(k, gid);
    h += '<div class="card" style="padding:10px 12px' + (k === today() ? ';outline:2px solid var(--leaf)' : '') + '"><div class="row" onclick="LS.set(\'calSel\',\'' + k + '\');LS.set(\'calMode\',\'day\');render()" style="cursor:pointer"><b class="grow" style="font-size:14px">' + fmtD(k) + ' 周' + '一二三四五六日'[i] + '</b><span class="small muted">' + (ts.length ? ts.filter(t => t.status === 'done').length + '/' + ts.length : '无任务') + ' ›</span></div>' + ts.slice(0,4).map(t => '<div class="small" style="padding:2px 0' + (t.status === 'done' ? ';color:var(--muted);text-decoration:line-through' : '') + '" onclick="openTask(\'' + t.id + '\')">· ' + esc(t.title) + '</div>').join('') + (ts.length > 4 ? '<div class="small muted">还有 ' + (ts.length - 4) + ' 项</div>' : '') + '</div>'; }
  return h;
}
function dayList(sel, gid, full){
  const ts = sortTasks(visTasks(sel, gid));
  const mins = ts.filter(t => t.status === 'todo').reduce((s,t) => s + (+t.minutes||0), 0);
  return '<div class="card"><div class="row"><h4 class="grow">' + fmtD(sel) + ' 的任务</h4><span class="small muted">' + (mins ? '待完成约 ' + mins + ' 分钟' : '') + '</span></div>' + (ts.length ? ts.map(t => { const g = byId('goals', t.goalId) || {}; return '<div class="item ' + (t.status === 'done' ? 'done' : '') + '"><div class="grow" onclick="openTask(\'' + t.id + '\')" style="cursor:pointer"><div class="t">' + esc(t.title) + '</div><div class="m">' + (gid ? '' : esc(g.name) + ' · ') + TASK_TYPE[t.type] + (t.minutes ? ' · ' + t.minutes + ' 分钟' : '') + (isOverdue(t) ? ' · <span class="tag danger">逾期</span>' : '') + (full && t.standard ? '<br>完成标准：' + esc(t.standard) : '') + '</div></div></div>'; }).join('') : '<div class="empty">这天没有安排。</div>') + '</div>';
}
/* 计划草案 */
function planNewPick(){
  const gs = S.goals.filter(g => g.status === 'active' || g.status === 'paused');
  if (!gs.length) return toast('请先创建目标', true);
  const box = sheet('<h3>为哪个目标做计划？</h3><select class="i" name="g">' + gs.map(g => '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('') + '</select><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>下一步</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const g = $('[name=g]', box).value; closeSheet(); setTimeout(() => planNew(g), 50); };
}
function planNew(gid){
  const others = S.plans.filter(p => p.state !== 'draft' || p.goalId !== gid);
  const box = sheet('<h3>新建计划草案</h3><label class="f">草案名称</label><input class="i" name="name" placeholder="例如：1 月基础阶段计划"><label class="f">从哪里开始</label><select class="i" name="src"><option value="">空白计划</option>' + others.map(p => '<option value="' + p.id + '">复制：' + esc((byId('goals', p.goalId)||{}).name) + ' · ' + esc(p.versionName || p.name || '草案') + '</option>').join('') + '</select><div class="small muted">复制其他目标的计划时，只复制任务结构，日期可以之后整体平移。也可以去 AI 协作中心让 AI 生成草案。</div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>创建草案</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); const src = v.src ? byId('plans', v.src) : null;
    const tasks = src ? (src.tasks||[]).map(t => Object.assign({}, t, {outcomeId: src.goalId === gid ? t.outcomeId : ''})) : [];
    const p = {id: uid('pl'), goalId: gid, name: v.name || (src ? '复制自 ' + (src.versionName || src.name) : '新计划草案'), state:'draft', tasks, sourceNote: src ? '复制自' + (src.goalId === gid ? '旧计划' : '其他目标') : '手动创建', createdAt: nowISO()};
    closeSheet(); await act(() => commit([['plans', p]]), '草案已创建'); location.hash = '#/plan/' + p.id;
  };
}
async function planCopy(pid, restore){
  const src = byId('plans', pid);
  if (restore && !await confirmBox('恢复此版本', '会根据 ' + (src.versionName || 'V' + src.version) + ' 生成一份新草案，检查后生效为新版本。中间的历史版本都会保留。', '生成草案')) return;
  const p = {id: uid('pl'), goalId: src.goalId, name: (restore ? '恢复 ' : '修改 ') + (src.versionName || 'V' + src.version), state:'draft', tasks: (src.tasks||[]).map(t => Object.assign({}, t)), sourceNote: (restore ? '恢复自 ' : '基于 ') + (src.versionName || 'V' + src.version), restoredFrom: restore ? src.id : '', createdAt: nowISO()};
  await act(() => commit([['plans', p]]), '草案已生成'); location.hash = '#/plan/' + p.id;
}
function viewPlan(id){
  const p = byId('plans', id); if (!p) return '<div class="topbar"><button class="iconbtn" onclick="history.back()">‹</button><h1>计划不存在</h1></div>';
  const g = byId('goals', p.goalId) || {}; const draft = p.state === 'draft';
  const ts = (p.tasks||[]).slice().sort((a,b) => (a.date||'').localeCompare(b.date||''));
  let h = '<div class="topbar"><button class="iconbtn" onclick="location.hash=\'#/goal/' + p.goalId + '/plan\'">‹</button><h1>' + esc(p.name || p.versionName) + '</h1></div>';
  h += '<div class="card"><div class="small muted">目标：' + esc(g.name) + ' · ' + (draft ? '草案' : p.state === 'active' ? '正式生效中' : '历史版本') + ' · ' + esc(p.sourceNote||'') + '</div>' + (draft ? '<div class="btns"><button class="btn sm" onclick="planRename(\'' + p.id + '\')">改名</button><button class="btn sm" onclick="planShift(\'' + p.id + '\')">整体平移日期</button><button class="btn sm danger" onclick="planDelDraft(\'' + p.id + '\')">删除草案</button></div>' : '<div class="small muted" style="margin-top:6px">正式版本不能直接修改，可以在目标计划里「基于此版本修改」。</div>') + '</div>';
  let last = '';
  h += '<div class="card"><div class="row"><h4 class="grow">任务（' + ts.length + '）</h4>' + (draft ? '<button class="btn sm primary" onclick="draftTask(\'' + p.id + '\')">＋ 添加任务</button>' : '') + '</div>' + (ts.length ? ts.map(t => { const head = t.date !== last ? '<div class="group-h">' + (t.date ? fmtD(t.date) : '未定日期') + '</div>' : ''; last = t.date;
    return head + '<div class="item"><div class="grow"' + (draft ? ' onclick="draftTask(\'' + p.id + '\',\'' + t.key + '\')" style="cursor:pointer"' : '') + '><div class="t">' + esc(t.title || '未命名') + '</div><div class="m">' + TASK_TYPE[t.type||'learn'] + ' · 优先级 ' + PRI[t.priority||2] + (t.minutes ? ' · ' + t.minutes + ' 分钟' : '') + (t.standard ? '' : ' · <span class="tag warn">无完成标准</span>') + '</div></div>' + (draft ? '<button class="mini" onclick="draftTaskDel(\'' + p.id + '\',\'' + t.key + '\')">✕</button>' : '') + '</div>'; }).join('') : '<div class="empty">还没有任务。</div>') + '</div>';
  if (draft) h += '<div class="btns"><button class="btn primary block" onclick="planActivateFlow(\'' + p.id + '\')">检查并正式生效</button></div>';
  return h;
}
async function planRename(id){ const p = byId('plans', id); const v = await promptBox('草案名称', '名称', p.name); if (!v) return; act(() => commit([['plans', Object.assign({}, p, {name: v})]]), '已改名'); }
async function planShift(id){ const p = byId('plans', id); const v = await promptBox('整体平移日期', '所有任务日期前后移动多少天？（负数表示提前）', '7'); if (v === null) return; const n = parseInt(v, 10); if (!n) return;
  act(() => commit([['plans', Object.assign({}, p, {tasks: (p.tasks||[]).map(t => Object.assign({}, t, {date: t.date ? addDays(t.date, n) : t.date}))})]]), '已平移 ' + n + ' 天'); }
async function planDelDraft(id){ if (!await confirmBox('删除草案', '草案还没生效，删除后无法恢复。', '删除', true)) return; const p = byId('plans', id);
  await act(async () => { await dbDelete('plans', id); S.plans = S.plans.filter(x => x.id !== id); }, '草案已删除'); location.hash = '#/goal/' + p.goalId + '/plan'; }
function draftTask(pid, key){
  const p = byId('plans', pid); const t = key ? (p.tasks||[]).find(x => x.key === key) : {type:'learn', priority: 2, date: today(), minutes: ''};
  const others = (p.tasks||[]).filter(x => x.key !== key);
  const box = sheet('<h3>' + (key ? '编辑任务' : '添加任务') + '</h3><label class="f">任务名称</label><input class="i" name="title" value="' + esc(t.title||'') + '">'
    + '<div class="two"><div><label class="f">任务类型</label><select class="i" name="type">' + opt(TASK_TYPE, t.type) + '</select></div><div><label class="f">优先级</label><select class="i" name="priority">' + opt(PRI, t.priority||2) + '</select></div></div>'
    + '<div class="two"><div><label class="f">计划日期</label><input class="i" type="date" name="date" value="' + esc(t.date||'') + '"></div><div><label class="f">预计耗时（分钟）</label><input class="i" type="number" min="0" name="minutes" value="' + esc(t.minutes||'') + '"></div></div>'
    + (key ? '' : '<label class="f">重复添加</label><select class="i" name="repeat"><option value="0">只添加这一天</option><option value="7">连续 7 天</option><option value="14">连续 14 天</option><option value="30">连续 30 天</option><option value="w4">每周同一天，共 4 周</option></select>')
    + '<label class="f">具体内容</label><textarea class="i" name="content">' + esc(t.content||'') + '</textarea><label class="f">要采取的行动</label><input class="i" name="action" value="' + esc(t.action||'') + '"><label class="f">完成标准</label><input class="i" name="standard" value="' + esc(t.standard||'') + '" placeholder="怎样算完成">'
    + '<label class="f">关联阶段成果</label><select class="i" name="outcomeId"><option value="">不关联</option>' + outcomesOf(p.goalId).map(o => '<option value="' + o.id + '"' + (o.id === t.outcomeId ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('') + '</select>'
    + (others.length ? '<label class="f">前置任务（只提醒，不会禁止开始）</label><select class="i" name="dep"><option value="">无</option>' + others.map(o => '<option value="' + o.key + '"' + ((t.dependsOn||[])[0] === o.key ? ' selected' : '') + '>' + esc(fmtD(o.date) + ' ' + o.title) + '</option>').join('') + '</select>' : '')
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => {
    const v = formVals(box); if (!v.title) return toast('请填写任务名称', true); if (!v.date) return toast('请选择计划日期', true);
    const base = {title: v.title, type: v.type, priority: +v.priority, date: v.date, minutes: +v.minutes||0, content: v.content, action: v.action, standard: v.standard, outcomeId: v.outcomeId, dependsOn: v.dep ? [v.dep] : []};
    let tasks = (p.tasks||[]).slice();
    if (key) tasks = tasks.map(x => x.key === key ? Object.assign({}, x, base) : x);
    else { const r = v.repeat || '0'; const dates = r === 'w4' ? [0,7,14,21].map(n => addDays(v.date, n)) : Array.from({length: Math.max(1, +r)}, (_, i) => addDays(v.date, i)); dates.forEach(d => tasks.push(Object.assign({}, base, {key: uid('k'), date: d}))); }
    closeSheet(); act(() => commit([['plans', Object.assign({}, p, {tasks, updatedAt: nowISO()})]]), key ? '已修改' : '已添加');
  };
}
async function draftTaskDel(pid, key){ if (!await confirmBox('删除任务', '从草案里删除这项任务？草案还没生效，不影响正式计划。', '删除', true)) return; const p = byId('plans', pid); act(() => commit([['plans', Object.assign({}, p, {tasks: (p.tasks||[]).filter(t => t.key !== key)})]]), '已删除'); }
function planActivateFlow(pid){
  const p = byId('plans', pid); const {severe, warn} = checkPlan(p); const diff = planDiff(p); const v = nextVersion(p.goalId);
  let h = '<h3>生效前检查</h3>';
  h += severe.length ? '<div class="alert danger"><b>必须先处理：</b><br>' + severe.map(esc).join('<br>') + '</div>' : '<div class="alert ok">没有严重问题。</div>';
  if (warn.length) h += '<div class="alert warn"><b>提醒（确认后可以继续）：</b><br>' + warn.map(esc).join('<br>') + '</div>';
  h += '<div class="card" style="box-shadow:none"><b>生效内容</b><div class="small">共 ' + (p.tasks||[]).length + ' 项任务，' + ((p.tasks||[]).length ? fmtD((p.tasks||[]).map(t => t.date).sort()[0]) + ' 至 ' + fmtD((p.tasks||[]).map(t => t.date).sort().slice(-1)[0]) : '') + '</div>';
  if (diff){ const old = S.tasks.filter(t => t.planId === diff.cur.id && t.status === 'todo').length; h += '<div class="small" style="margin-top:6px">和当前 ' + esc(diff.cur.versionName || 'V' + diff.cur.version) + ' 相比：新增 ' + diff.added.length + ' 项，移除 ' + diff.removed.length + ' 项。</div><div class="small">当前版本还有 ' + old + ' 项未完成任务会标记为「旧版本计划」，已完成的记录全部保留，旧版本可以随时恢复。</div>'; }
  h += '</div><label class="f">版本名称</label><input class="i" name="vn" value="V' + v + '"><label class="f">修改原因（选填）</label><input class="i" name="reason">';
  h += '<div class="btns"><button class="btn grow" data-x>返回修改</button><button class="btn primary grow" data-ok ' + (severe.length ? 'disabled' : '') + '>' + (warn.length ? '我已了解，正式生效' : '正式生效') + '</button></div>';
  const box = sheet(h);
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => { const vals = formVals(box); closeSheet(); const ver = await act(() => activatePlan(p, vals.vn, vals.reason), '计划已正式生效'); if (ver){ location.hash = '#/goal/' + p.goalId + '/plan'; autoBackup(); } };
}
