// Growth 2.0 Plus · 目标中心
function viewGoals(){
  const live = S.goals.filter(g => g.status === 'active' || g.status === 'paused');
  const hist = S.goals.filter(g => g.status === 'done' || g.status === 'dropped');
  const mains = live.filter(g => g.kind === 'main'), indep = live.filter(g => g.kind === 'independent');
  const orphanSubs = live.filter(g => g.kind === 'sub' && !parentsOf(g.id).length);
  let h = '<div class="topbar"><h1>目标中心</h1><button class="btn sm primary" onclick="goalCreate()">＋ 新目标</button></div>';
  if (!S.goals.length) h += '<div class="card"><h4>从一个目标开始</h4><div class="muted small">只需要写下目标名称和想达到的结果，其他的可以慢慢补充。</div><div class="btns"><button class="btn primary" onclick="goalCreate()">创建第一个目标</button></div></div>';
  if (mains.length) h += '<div class="group-h">主要目标</div><div class="tree">' + mains.map(g => goalCard(g) + '<div class="child">' + childrenOf(g.id).filter(c => c.status === 'active' || c.status === 'paused').map(goalCard).join('') + '</div>').join('') + '</div>';
  if (orphanSubs.length) h += '<div class="group-h">未关联的小目标</div>' + orphanSubs.map(goalCard).join('');
  if (indep.length) h += '<div class="group-h">独立目标</div>' + indep.map(goalCard).join('');
  if (hist.length) h += section('ghist', '历史目标', hist.map(goalCard).join(''), {closed: true, count: hist.length});
  return h;
}
function goalCard(g){
  const p = goalProgress(g.id), os = outcomesOf(g.id), passed = os.filter(o => o.status === 'passed').length;
  const st = {active:'', paused:'warn', done:'', dropped:'gray'}[g.status];
  if (g.kind === 'sub') return '<div class="card" onclick="location.hash=\'#/goal/' + g.id + '\'" style="cursor:pointer;padding:11px 13px"><div class="row"><b class="grow" style="font-size:14px">' + esc(g.name) + '</b><span class="tag ' + st + '">' + GOAL_STATUS[g.status] + '</span></div>' + bar(p) + '<div class="small muted" style="margin-top:4px">' + p + '% · ' + esc(currentStage(g.id)) + (parentsOf(g.id).length > 1 ? ' · 关联 ' + parentsOf(g.id).length + ' 个主要目标' : '') + '</div></div>';
  return '<div class="card" onclick="location.hash=\'#/goal/' + g.id + '\'" style="cursor:pointer"><div class="row"><h4 class="grow">' + esc(g.name) + '</h4><span class="tag ' + st + '">' + GOAL_STATUS[g.status] + '</span></div>'
    + '<div class="row" style="margin:6px 0 4px"><div class="grow">' + bar(p) + '</div><b style="color:var(--forest)">' + p + '%</b></div>'
    + '<div class="small muted">当前阶段：' + esc(currentStage(g.id)) + ' · 阶段成果 ' + passed + '/' + os.length + (g.deadline ? ' · ' + daysLeftText(g) : '') + (g.kind === 'main' ? ' · 小目标 ' + childrenOf(g.id).length + ' 个' : '') + '</div></div>';
}
function goalCreate(){
  const box = sheet('<h3>新目标</h3><label class="f">目标名称</label><input class="i" name="name" placeholder="例如：完成执业兽医考试备考"><label class="f">最终想达到的结果</label><textarea class="i" name="result" placeholder="例如：2027 年考试一次通过"></textarea>'
    + '<div class="two"><div><label class="f">起始日期</label><input class="i" type="date" name="startDate" value="' + today() + '"></div><div><label class="f">截止日期</label><input class="i" type="date" name="deadline"></div></div><div class="small muted">点日期框会弹出日历，截止日期可以之后再定。</div>'
    + '<label class="f">目标类型</label><select class="i" name="kind">' + opt(GOAL_KIND, 'main') + '</select><div id="parentPick"></div>'
    + '<div class="small muted" style="margin-top:8px">创建后可以慢慢补充基础、期限、投入时间等，不需要马上制定计划。</div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>创建</button></div>');
  const kind = $('[name=kind]', box);
  const pp = () => { const mains = S.goals.filter(g => g.kind === 'main' && g.status !== 'dropped'); $('#parentPick', box).innerHTML = kind.value === 'sub' ? '<label class="f">服务于哪个主要目标（可以之后再关联更多）</label><select class="i" name="parent"><option value="">暂不关联</option>' + mains.map(g => '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('') + '</select>' : ''; };
  kind.onchange = pp;
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); if (!v.name) return toast('请填写目标名称', true); if (!v.result) return toast('请写下最终想达到的结果', true);
    if (v.deadline && v.startDate && v.deadline < v.startDate) return toast('截止日期不能早于起始日期', true);
    const g = {id: uid('g'), name: v.name, result: v.result, startDate: v.startDate, deadline: v.deadline, kind: v.kind, status:'active', priority: 2, createdAt: nowISO(), updatedAt: nowISO()};
    const items = [['goals', g], ev('goal', '创建目标「' + g.name + '」', {goalId: g.id})];
    if (v.parent) items.push(['links', {id: uid('ln'), parentId: v.parent, childId: g.id, createdAt: nowISO()}]);
    closeSheet(); await act(() => commit(items), '目标已创建'); location.hash = '#/goal/' + g.id;
  };
}
const GTABS = {overview:'目标概况', outcomes:'阶段成果', plan:'目标计划', know:'知识与资料', log:'执行记录', growth:'成长档案'};
function viewGoal(id, tab){
  const g = byId('goals', id); if (!g) return '<div class="topbar"><button class="iconbtn" onclick="history.back()">‹</button><h1>目标不存在</h1></div>';
  tab = GTABS[tab] ? tab : 'overview';
  let h = '<div class="topbar"><button class="iconbtn" onclick="location.hash=\'#/goals\'">‹</button><h1>' + esc(g.name) + '</h1><button class="iconbtn" onclick="goalMenu(\'' + g.id + '\')">⋯</button></div>';
  h += '<div class="tabs">' + Object.entries(GTABS).map(([k,v]) => '<button class="' + (k === tab ? 'on' : '') + '" onclick="location.replace(\'#/goal/' + g.id + '/' + k + '\')">' + v + '</button>').join('') + '</div>';
  h += ({overview: gOverview, outcomes: gOutcomes, plan: gPlan, know: gKnow, log: gLog, growth: gGrowth})[tab](g);
  return h;
}
function gOverview(g){
  const p = goalProgress(g.id), par = parentsOf(g.id), ch = childrenOf(g.id);
  let h = countdownCard(g) + '<div class="card"><div class="row"><span class="tag">' + GOAL_KIND[g.kind] + '</span><span class="tag ' + (g.status === 'paused' ? 'warn' : '') + '">' + GOAL_STATUS[g.status] + '</span><span class="tag gray">优先级 ' + PRI[g.priority||2] + '</span></div>'
    + '<div class="row" style="margin:10px 0 4px"><div class="grow">' + bar(p) + '</div><b style="color:var(--forest);font-size:18px">' + p + '%</b></div><div class="small muted">进度由阶段成果计算，不等于任务完成率。当前阶段：' + esc(currentStage(g.id)) + '</div></div>';
  const F = [['result','最终想达到的结果'],['baseline','当前基础'],['weeklyHours','每周可投入时间（小时）'],['why','为什么想完成'],['obstacles','可能遇到的困难'],['doneCriteria','怎样才算真正完成']];
  h += '<div class="card"><div class="row"><h4 class="grow">目标信息</h4><button class="btn sm" onclick="goalEdit(\'' + g.id + '\')">完善 / 修改</button></div><dl class="kv">' + F.map(([k,l]) => '<dt>' + l + '</dt><dd>' + (g[k] ? esc(g[k]) : '<span class="muted">未填写</span>') + '</dd>').join('') + '</dl></div>';
  if (g.kind === 'sub' || par.length) h += '<div class="card"><h4>服务的主要目标</h4>' + (par.length ? par.map(x => '<div class="item"><div class="grow t" onclick="location.hash=\'#/goal/' + x.id + '\'" style="cursor:pointer">' + esc(x.name) + '</div><button class="mini" onclick="goalUnlink(\'' + x.id + '\',\'' + g.id + '\')">解除关联</button></div>').join('') : '<div class="empty">还没有关联。</div>') + (g.kind === 'sub' ? '<div class="btns"><button class="btn sm" onclick="goalLink(\'' + g.id + '\')">＋ 关联主要目标</button></div>' : '') + '</div>';
  if (g.kind === 'main') h += '<div class="card"><h4>关联的小目标</h4>' + (ch.length ? ch.map(x => '<div class="item"><div class="grow"><div class="t" onclick="location.hash=\'#/goal/' + x.id + '\'" style="cursor:pointer">' + esc(x.name) + '</div><div class="m">' + goalProgress(x.id) + '% · ' + GOAL_STATUS[x.status] + '</div></div><button class="mini" onclick="goalUnlink(\'' + g.id + '\',\'' + x.id + '\')">解除关联</button></div>').join('') : '<div class="empty">还没有小目标。</div>') + '<div class="small muted">解除关联只删除关系，不会删除小目标本身。</div></div>';
  return h;
}
function goalEdit(id){
  const g = byId('goals', id);
  const box = sheet('<h3>完善目标</h3><label class="f">目标名称</label><input class="i" name="name" value="' + esc(g.name) + '"><label class="f">最终想达到的结果</label><textarea class="i" name="result">' + esc(g.result||'') + '</textarea>'
    + '<div class="two"><div><label class="f">目标类型</label><select class="i" name="kind">' + opt(GOAL_KIND, g.kind) + '</select></div><div><label class="f">优先级</label><select class="i" name="priority">' + opt(PRI, g.priority||2) + '</select></div></div>'
    + '<label class="f">当前基础</label><textarea class="i" name="baseline">' + esc(g.baseline||'') + '</textarea><div class="two"><div><label class="f">起始日期</label><input class="i" type="date" name="startDate" value="' + esc(g.startDate||'') + '"></div><div><label class="f">截止日期</label><input class="i" type="date" name="deadline" value="' + esc(g.deadline||'') + '"></div></div><label class="f">每周可投入（小时）</label><input class="i" type="number" min="0" step="0.5" name="weeklyHours" value="' + esc(g.weeklyHours||'') + '">'
    + '<label class="f">为什么想完成这个目标</label><textarea class="i" name="why">' + esc(g.why||'') + '</textarea><label class="f">可能遇到的困难</label><textarea class="i" name="obstacles">' + esc(g.obstacles||'') + '</textarea><label class="f">怎样才算真正完成</label><textarea class="i" name="doneCriteria">' + esc(g.doneCriteria||'') + '</textarea>'
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const v = formVals(box); if (!v.name) return toast('目标名称不能为空', true); if (v.deadline && v.startDate && v.deadline < v.startDate) return toast('截止日期不能早于起始日期', true); v.priority = +v.priority; closeSheet(); act(() => commit([['goals', Object.assign({}, g, v, {updatedAt: nowISO()})], ev('goal', '修改目标信息', {goalId: g.id})]), '已保存'); };
}
function goalLink(childId){
  const cands = S.goals.filter(g => g.kind === 'main' && g.id !== childId && !S.links.find(l => l.parentId === g.id && l.childId === childId));
  if (!cands.length) return toast('没有可以关联的主要目标');
  const box = sheet('<h3>关联主要目标</h3><div class="small muted">同一个小目标可以服务多个主要目标，数据只保存一份。</div><select class="i" name="p" style="margin-top:10px">' + cands.map(g => '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('') + '</select><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>关联</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const p = $('[name=p]', box).value; closeSheet(); act(() => commit([['links', {id: uid('ln'), parentId: p, childId, createdAt: nowISO()}], ev('goal', '关联到「' + byId('goals', p).name + '」', {goalId: childId})]), '已关联'); };
}
async function goalUnlink(pid, cid){
  if (!await confirmBox('解除关联', '只删除两个目标之间的关系，小目标本身和它的记录都会保留。', '解除关联')) return;
  const l = S.links.find(x => x.parentId === pid && x.childId === cid);
  act(async () => { await dbDelete('links', l.id); S.links = S.links.filter(x => x.id !== l.id); await commit([ev('goal', '解除与「' + byId('goals', pid).name + '」的关联', {goalId: cid})]); }, '已解除关联');
}
function goalMenu(id){
  const g = byId('goals', id);
  const acts = {active: [['paused','暂停目标'],['done','标记已完成'],['dropped','放弃目标']], paused: [['active','恢复进行中'],['dropped','放弃目标']], done: [['active','重新激活']], dropped: [['active','重新激活']]}[g.status];
  const box = sheet('<h3>' + esc(g.name) + '</h3><div class="small muted">暂停、完成或放弃都不会删除历史记录。</div><div class="btns" style="flex-direction:column">' + acts.map(([s,l]) => '<button class="btn block ' + (s === 'dropped' ? 'danger' : '') + '" data-s="' + s + '">' + l + '</button>').join('') + '<button class="btn block" data-x>关闭</button></div>');
  box.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeSheet();
    const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s;
    if (s === 'done'){
      const fin = outcomesOf(g.id).find(o => o.isFinal);
      if (!fin) return toast('请先在「阶段成果」里设置最终成果，最终成果验收通过后才能标记完成', true);
      if (fin.status !== 'passed') return toast('最终成果「' + fin.name + '」还没有验收通过，暂时不能标记完成', true);
    }
    if ((s === 'dropped' || s === 'paused') && !await confirmBox(s === 'dropped' ? '放弃目标' : '暂停目标', s === 'dropped' ? '放弃后目标进入历史区，以后可以重新激活。' : '暂停后任务不会出现在首页，记录全部保留。', '确定', s === 'dropped')) return;
    closeSheet(); act(() => commit([['goals', Object.assign({}, g, {status: s, updatedAt: nowISO(), doneAt: s === 'done' ? nowISO() : g.doneAt})], ev('goal', '目标状态改为「' + GOAL_STATUS[s] + '」', {goalId: g.id})]), '已改为' + GOAL_STATUS[s]);
  });
}
/* 阶段成果 */
function gOutcomes(g){
  const os = outcomesOf(g.id), ws = weightSum(g.id);
  let h = '<div class="card" style="padding:12px"><div class="small">目标进度 = 各阶段成果的权重 × 完成程度。完成十个简单任务不代表真正接近目标。</div>' + (os.length && ws !== 100 ? '<div class="alert warn">权重合计 ' + ws + '%，需要调整为 100%。</div>' : '') + '</div>';
  h += os.map(o => {
    const acc = S.acceptances.filter(a => a.outcomeId === o.id).sort((a,b) => b.at.localeCompare(a.at));
    const cls = {passed:'', improve:'warn', review:'info', doing:'info', todo:'gray'}[o.status];
    return '<div class="card"><div class="row"><h4 class="grow">' + esc(o.name) + (o.isFinal ? ' <span class="tag">最终成果</span>' : '') + '</h4><b>' + (+o.weight||0) + '%</b></div>'
      + '<div style="margin:4px 0"><span class="tag ' + cls + '">' + OUT_STATUS[o.status] + '</span><span class="tag gray">' + OUT_KIND[o.kind||'subjective'] + '</span><span class="tag gray">' + (o.mode === 'percent' ? '按百分比 ' + (+o.percent||0) + '%' : '通过 / 未通过') + '</span></div>'
      + (o.criteria ? '<div class="small"><span class="muted">验收标准：</span>' + esc(o.criteria) + '</div>' : '')
      + (acc.length ? '<details><summary class="small muted" style="padding:4px 0;cursor:pointer">验收记录 ' + acc.length + ' 次</summary>' + acc.map(a => '<div class="small item"><div class="grow">' + fmtT(a.at) + ' · ' + esc(a.result) + (a.evidence ? '<br><span class="muted">证据：</span>' + esc(a.evidence) : '') + (a.note ? '<br><span class="muted">备注：</span>' + esc(a.note) : '') + '</div></div>').join('') + '</details>' : '')
      + '<div class="btns"><button class="btn sm" onclick="outcomeEdit(\'' + g.id + '\',\'' + o.id + '\')">编辑</button>' + (o.mode === 'percent' ? '<button class="btn sm" onclick="outcomePercent(\'' + o.id + '\')">更新完成度</button>' : '') + '<button class="btn sm primary" onclick="outcomeAccept(\'' + o.id + '\')">提交验收</button></div></div>';
  }).join('');
  h += '<div class="btns"><button class="btn primary" onclick="outcomeEdit(\'' + g.id + '\')">＋ 添加阶段成果</button>' + (!os.length ? '<button class="btn" onclick="outcomeTemplate(\'' + g.id + '\')">使用示例模板</button>' : '') + '</div>';
  return h;
}
async function outcomeTemplate(gid){
  const T = [['完成基础知识学习',30],['完成重点知识掌握',30],['完成练习与检验',20],['达到最终成果标准',20]];
  act(() => commit(T.map(([n,w],i) => ['outcomes', {id: uid('oc'), goalId: gid, name: n, weight: w, criteria:'', mode: i < 3 ? 'percent' : 'pass', kind: i === 3 ? 'mixed' : 'objective', status:'todo', percent: 0, isFinal: i === 3, order: i}])), '已添加 4 个阶段成果，可以再按需要修改');
}
function outcomeEdit(gid, oid){
  const o = oid ? byId('outcomes', oid) : {name:'', weight:'', criteria:'', mode:'pass', kind:'subjective', status:'todo', percent:0, isFinal:false};
  const box = sheet('<h3>' + (oid ? '编辑阶段成果' : '添加阶段成果') + '</h3><label class="f">成果名称</label><input class="i" name="name" value="' + esc(o.name) + '"><div class="two"><div><label class="f">权重（%）</label><input class="i" type="number" min="0" max="100" name="weight" value="' + esc(o.weight) + '"></div><div><label class="f">验收方式</label><select class="i" name="mode">' + opt({pass:'通过 / 未通过', percent:'按完成百分比'}, o.mode) + '</select></div></div>'
    + '<label class="f">成果类型</label><select class="i" name="kind">' + opt(OUT_KIND, o.kind) + '</select><div class="small muted">客观：按明确标准判断；主观：你提交证据并自己确认；综合：两者结合。</div>'
    + '<label class="f">验收标准</label><textarea class="i" name="criteria">' + esc(o.criteria) + '</textarea><label class="f">当前状态</label><select class="i" name="status">' + opt({todo:'未开始', doing:'进行中', review:'待验收', improve:'待改进'}, o.status === 'passed' ? 'review' : o.status) + '</select>' + (o.status === 'passed' ? '<div class="small muted">已达标状态需要通过「提交验收」改变。</div>' : '')
    + '<label class="row" style="margin-top:12px;gap:8px"><input type="checkbox" name="isFinal" ' + (o.isFinal ? 'checked' : '') + '> 这是最终成果（通过后目标才能标记完成）</label>'
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); if (!v.name) return toast('请填写成果名称', true);
    const before = goalProgress(gid);
    const n = Object.assign({}, o, v, {weight: +v.weight||0, goalId: gid, id: o.id || uid('oc'), order: o.order ?? outcomesOf(gid).length});
    if (o.status === 'passed') n.status = 'passed';
    const items = [['outcomes', n]];
    if (v.isFinal) outcomesOf(gid).filter(x => x.isFinal && x.id !== n.id).forEach(x => items.push(['outcomes', Object.assign({}, x, {isFinal: false})]));
    closeSheet();
    await act(async () => { await commit(items); await recordProgress(gid, before, oid ? (o.weight != n.weight ? '调整权重：' + n.name : '修改阶段成果：' + n.name) : '添加阶段成果：' + n.name, {outcomeId: n.id}); }, '已保存');
  };
}
async function outcomePercent(oid){
  const o = byId('outcomes', oid); const v = await promptBox('更新完成度', '「' + o.name + '」完成了百分之多少？', o.percent||0); if (v === null) return;
  const p = Math.max(0, Math.min(100, +v || 0)); const before = goalProgress(o.goalId);
  act(async () => { await commit([['outcomes', Object.assign({}, o, {percent: p, status: o.status === 'todo' && p > 0 ? 'doing' : o.status})]]); await recordProgress(o.goalId, before, '更新完成度：' + o.name + ' ' + p + '%', {outcomeId: oid}); }, '已更新');
}
function outcomeAccept(oid){
  const o = byId('outcomes', oid);
  const box = sheet('<h3>验收：' + esc(o.name) + '</h3>' + (o.criteria ? '<div class="alert info">验收标准：' + esc(o.criteria) + '</div>' : '') + '<label class="f">证据（成绩、作品、完成情况等）</label><textarea class="i" name="evidence"></textarea><label class="f">验收结果</label><select class="i" name="result">' + opt({passed:'已达标', improve:'待改进'}, 'passed') + '</select><label class="f">备注</label><input class="i" name="note">'
    + '<div class="small muted" style="margin-top:6px">' + (o.kind === 'objective' ? '客观成果请对照明确标准判断。' : '主观成果由你自己确认，AI 只能提供分析建议。') + '每次验收都会单独留下记录。</div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>确认验收</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); const before = goalProgress(o.goalId); closeSheet();
    await act(async () => { await commit([['outcomes', Object.assign({}, o, {status: v.result, passedAt: v.result === 'passed' ? nowISO() : o.passedAt})], ['acceptances', {id: uid('ac'), outcomeId: oid, goalId: o.goalId, result: OUT_STATUS[v.result], evidence: v.evidence, note: v.note, at: nowISO()}], ev('outcome', '验收「' + o.name + '」：' + OUT_STATUS[v.result], {goalId: o.goalId})]); await recordProgress(o.goalId, before, '验收' + OUT_STATUS[v.result] + '：' + o.name, {outcomeId: oid}); }, '验收记录已保存');
  };
}
function gPlan(g){
  const ap = activePlan(g.id), drafts = plansOf(g.id).filter(p => p.state === 'draft'), arch = plansOf(g.id).filter(p => p.state === 'archived').sort((a,b) => b.version - a.version);
  let h = '';
  if (ap){ const ts = S.tasks.filter(t => t.planId === ap.id); const dn = ts.filter(t => t.status === 'done').length;
    h += '<div class="card"><div class="row"><h4 class="grow">正式计划 ' + esc(ap.versionName || 'V' + ap.version) + '</h4><span class="tag">生效中</span></div><div class="small muted">生效于 ' + fmtT(ap.activatedAt) + (ap.reason ? ' · ' + esc(ap.reason) : '') + '</div><div class="row" style="margin-top:6px"><div class="grow">' + bar(ts.length ? dn / ts.length * 100 : 0) + '</div><span class="small">' + dn + '/' + ts.length + '</span></div><div class="btns"><button class="btn sm" onclick="location.hash=\'#/plans?g=' + g.id + '\'">查看日历</button><button class="btn sm" onclick="planCopy(\'' + ap.id + '\')">基于此版本修改</button></div></div>';
  } else h += '<div class="card"><h4>还没有正式计划</h4><div class="small muted">先建一份草案，把目标拆成每天的任务，检查后再正式生效。</div></div>';
  h += '<div class="group-h">计划草案</div>' + (drafts.length ? drafts.map(p => '<div class="card" onclick="location.hash=\'#/plan/' + p.id + '\'" style="cursor:pointer"><div class="row"><b class="grow">' + esc(p.name || '未命名草案') + '</b><span class="tag info">草案</span></div><div class="small muted">' + (p.tasks||[]).length + ' 项任务 · ' + esc(p.sourceNote||'手动创建') + '</div></div>').join('') : '<div class="empty">暂无草案。</div>');
  h += '<div class="btns"><button class="btn primary" onclick="planNew(\'' + g.id + '\')">＋ 新建计划草案</button><button class="btn" onclick="aiExport({type:\'plan\', goalId:\'' + g.id + '\'})">🤖 让 AI 生成</button><button class="btn ghost" onclick="location.hash=\'#/ai?g=' + g.id + '\'">协作记录</button></div>';
  if (arch.length) h += section('parch_' + g.id, '历史版本', arch.map(p => '<div class="item"><div class="grow"><div class="t">' + esc(p.versionName || 'V' + p.version) + '</div><div class="m">' + fmtT(p.activatedAt) + ' 生效 · ' + (p.tasks||[]).length + ' 项任务' + (p.reason ? ' · ' + esc(p.reason) : '') + '</div></div><button class="mini" onclick="planCopy(\'' + p.id + '\',true)">恢复此版本</button></div>').join(''), {closed: true, count: arch.length});
  return h;
}
function gKnow(g){ return gKnowV2(g); }
function gKnowOld(g){ return '<div class="card"><h4>知识与资料</h4><div class="small muted">知识库、知识卡片和资料索引将在第二阶段开放。到时这里会显示和这个目标有关的知识。</div></div>' + learnPending(g.id); }
function learnPending(gid){
  const ts = S.tasks.filter(t => t.goalId === gid && t.learnState); if (!ts.length) return '';
  return '<div class="card"><h4>学习整理状态</h4>' + ts.map(t => '<div class="item"><div class="grow"><div class="t" onclick="openTask(\'' + t.id + '\')" style="cursor:pointer">' + esc(t.title) + '</div><div class="m">' + LEARN_STATE[t.learnState] + '</div></div></div>').join('') + '</div>';
}
function gLog(g){
  const evs = S.events.filter(e => e.goalId === g.id).sort((a,b) => b.at.localeCompare(a.at)).slice(0, 80);
  const ns = S.notes.filter(n => n.goalId === g.id);
  return '<div class="card"><h4>执行记录</h4>' + (evs.length ? '<div class="timeline">' + evs.map(e => '<div class="ev">' + esc(e.text) + ' <span class="muted small">' + fmtT(e.at) + '</span></div>').join('') + '</div>' : '<div class="empty">还没有记录。</div>') + '</div>'
    + (ns.length ? '<div class="card"><h4>关联的快速记录</h4>' + ns.map(n => '<div class="item"><div class="grow"><div class="m">' + NOTE_T[n.type] + ' · ' + fmtT(n.at) + '</div><div class="t" style="white-space:pre-wrap;font-size:13.5px">' + esc(n.text) + '</div></div></div>').join('') + '</div>' : '');
}
function gGrowth(g){
  const pg = S.progress.filter(p => p.goalId === g.id).sort((a,b) => b.at.localeCompare(a.at));
  const ts = S.tasks.filter(t => t.goalId === g.id && t.status !== 'superseded');
  const done = ts.filter(t => t.status === 'done').length, can = ts.filter(t => t.status === 'cancelled').length;
  return '<div class="stats"><div class="stat"><small>目标进度</small><b>' + goalProgress(g.id) + '%</b></div><div class="stat"><small>完成任务</small><b>' + done + '</b><span>共 ' + ts.length + ' 项</span></div><div class="stat"><small>取消任务</small><b>' + can + '</b></div></div>'
    + '<div class="card"><h4>进度变化历史</h4>' + (pg.length ? pg.map(p => '<div class="item"><div class="grow"><div class="t">' + p.from + '% → ' + p.to + '%</div><div class="m">' + esc(p.reason) + ' · ' + fmtT(p.at) + (p.planVersion ? ' · 计划 ' + p.planVersion : '') + ' · ' + esc(p.source) + '</div></div></div>').join('') : '<div class="empty">进度还没有变化。</div>') + '</div>' + goalGrowthExtra(g);
}

function daysBetween(a, b){ return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }
function daysLeftText(g){ if (!g.deadline) return ''; const n = daysBetween(today(), g.deadline); return n > 0 ? '剩 ' + n + ' 天' : n === 0 ? '今天截止' : '已过期 ' + (-n) + ' 天'; }
function countdownCard(g){
  const s = g.startDate, d = g.deadline;
  if (!s && !d) return '<div class="card cd"><div class="cd-l">GOAL PERIOD</div><div class="row"><div class="grow small muted">还没有设置起止日期</div><button class="btn sm" onclick="goalDates(\'' + g.id + '\')">设置日期</button></div></div>';
  const n = d ? daysBetween(today(), d) : null;
  const total = s && d ? Math.max(1, daysBetween(s, d)) : 0, gone = s ? daysBetween(s, today()) : 0;
  const tp = total ? Math.max(0, Math.min(100, Math.round(gone / total * 100))) : 0;
  let big = n == null ? '—' : n > 0 ? n + '<small>天</small>' : n === 0 ? '今天' : (-n) + '<small>天</small>';
  let sub = n == null ? '未设截止日期' : n > 0 ? '距离截止日期' : n === 0 ? '截止日' : '已超过截止日期';
  return '<div class="card cd"><div class="row" style="align-items:flex-start"><div class="grow"><div class="cd-l">GOAL PERIOD</div><h4 style="margin:2px 0 4px;font-size:18px">' + esc(g.name) + '</h4><div class="small muted">' + (s ? fmtLong(s) : '未设起始') + ' — ' + (d ? fmtLong(d) : '未设截止') + '</div></div><div style="text-align:right"><div class="cd-n' + (n != null && n < 0 ? ' late' : '') + '">' + big + '</div><div class="small muted">' + sub + '</div></div></div>'
    + '<div class="two" style="margin-top:12px"><button class="datebtn" onclick="goalDates(\'' + g.id + '\',\'startDate\')"><small>起始日期</small>' + (s ? s.replace(/-/g,'/') : '点击选择') + '</button><button class="datebtn" onclick="goalDates(\'' + g.id + '\',\'deadline\')"><small>截止日期</small>' + (d ? d.replace(/-/g,'/') : '点击选择') + '</button></div>'
    + (total ? '<div class="row small muted" style="margin-top:10px"><span class="grow">时间已过 ' + tp + '%</span><span>目标进度 ' + goalProgress(g.id) + '%</span></div>' + bar(tp) : '') + '</div>';
}
function fmtLong(k){ const d = new Date(k + 'T00:00:00'); return d.getFullYear() + '年' + (d.getMonth()+1) + '月' + d.getDate() + '日'; }
// 点击日期直接弹出系统日历
function goalDates(id, field){
  const g = byId('goals', id); field = field || 'deadline';
  const inp = document.createElement('input'); inp.type = 'date'; inp.value = g[field] || (field === 'startDate' ? today() : '');
  inp.style.cssText = 'position:fixed;left:50%;top:50%;opacity:0;width:1px;height:1px';
  document.body.appendChild(inp);
  inp.onchange = () => {
    const v = inp.value; inp.remove(); if (!v) return;
    const s = field === 'startDate' ? v : g.startDate, d = field === 'deadline' ? v : g.deadline;
    if (s && d && d < s) return toast('截止日期不能早于起始日期', true);
    act(() => commit([['goals', Object.assign({}, g, {[field]: v, updatedAt: nowISO()})], ev('goal', (field === 'startDate' ? '起始日期' : '截止日期') + '设为 ' + v, {goalId: g.id})]), '日期已更新');
  };
  inp.onblur = () => setTimeout(() => inp.remove(), 1500);
  try { inp.showPicker(); } catch(e){ inp.focus(); inp.click(); }
}

function goalGrowthExtra(g){
  const wk = buckets('week', 8).map(b => { const ts = S.tasks.filter(t => t.goalId === g.id && t.status !== 'superseded' && t.status !== 'cancelled' && t.date >= b.from && t.date <= (b.to < today() ? b.to : today())); return {label: b.label, v: ts.length ? Math.round(ts.filter(t => t.status === 'done').length / ts.length * 100) : null}; });
  const cids = new Set(S.cards.filter(c => (c.goalIds||[]).includes(g.id)).map(c => c.id));
  const rv = S.reviews.filter(r => cids.has(r.cardId) && r.result !== 'skip'), ok = rv.filter(r => r.result === 'right').length;
  const sc = S.scores.filter(s => s.goalId === g.id).sort((a,b) => b.date.localeCompare(a.date));
  let h = chartCard('近 8 周计划完成率', '只统计这个目标的正式任务', chart(wk.map(x => x.label), wk.map(x => x.v), {max: 100, ref: refPlan(), unit: '%'}));
  h += '<div class="card"><b style="font-size:14.5px">知识与测试</b><div class="small" style="margin-top:4px">关联卡片 ' + cids.size + ' 张 · 复习 ' + rv.length + ' 题' + (rv.length ? '，正确率 ' + Math.round(ok / rv.length * 100) + '%' : '') + '</div>' + (sc.length ? sc.slice(0, 5).map(s => '<div class="small">' + fmtD(s.date) + ' · ' + esc(s.name) + ' · ' + s.score + '/' + s.total + '（' + Math.round(s.score / s.total * 100) + '%）</div>').join('') : '<div class="small muted">还没有关联这个目标的测试成绩。</div>') + '</div>';
  return h + '<button class="btn block" onclick="location.hash=\'#/growth\'">📈 查看完整成长档案（复盘、周月总结、年度报告）</button>';
}
