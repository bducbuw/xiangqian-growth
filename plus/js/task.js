// Growth 3.0 · 任务执行
const LEARN_STATE = {learned_pending:'学习已完成，知识待整理', saved_pending:'已保存待整理（学习未完成）', json_saved:'整理资料已保存，待入库', imported:'已整理入知识库'};
function openTask(id){
  const t = byId('tasks', id); if (!t) return toast('找不到这项任务', true);
  const g = byId('goals', t.goalId) || {}, o = t.outcomeId ? byId('outcomes', t.outcomeId) : null;
  const dep = (t.dependsOn||[]).map(i => byId('tasks', i)).filter(Boolean);
  const evs = S.events.filter(e => e.taskId === t.id).sort((a,b) => a.at.localeCompare(b.at));
  const st = t.status === 'done' ? '<span class="tag">已完成</span>' : t.status === 'cancelled' ? '<span class="tag gray">已取消</span>' : t.status === 'superseded' ? '<span class="tag gray">旧版本计划</span>' : isOverdue(t) ? '<span class="tag danger">已逾期</span>' : '<span class="tag info">待完成</span>';
  let h = '<h3>' + esc(t.title) + '</h3><div style="margin-bottom:8px">' + st + '<span class="tag gray">' + TASK_TYPE[t.type] + '任务</span><span class="tag gray">优先级 ' + PRI[t.priority||2] + '</span></div>';
  h += '<dl class="kv"><dt>所属目标</dt><dd>' + esc(g.name||'') + '</dd><dt>计划版本</dt><dd>V' + (t.planVersion||'') + '</dd><dt>计划日期</dt><dd>' + esc(t.date) + '</dd>'
    + (t.minutes ? '<dt>预计耗时</dt><dd>' + t.minutes + ' 分钟</dd>' : '') + (o ? '<dt>阶段成果</dt><dd>' + esc(o.name) + '</dd>' : '')
    + (t.content ? '<dt>具体内容</dt><dd>' + esc(t.content) + '</dd>' : '') + (t.action ? '<dt>行动</dt><dd>' + esc(t.action) + '</dd>' : '')
    + (t.standard ? '<dt>完成标准</dt><dd>' + esc(t.standard) + '</dd>' : '') + (dep.length ? '<dt>前置任务</dt><dd>' + dep.map(d => esc(d.title) + (d.status === 'done' ? ' ✓' : ' <span class="tag warn">未完成</span>')).join('<br>') + '</dd>' : '')
    + (t.learnState ? '<dt>整理状态</dt><dd>' + LEARN_STATE[t.learnState] + '</dd>' : '') + (t.cancelReason ? '<dt>取消原因</dt><dd>' + esc(t.cancelReason) + '</dd>' : '') + '</dl>';
  if (t.log && Object.values(t.log).some(Boolean)) h += '<div class="card" style="box-shadow:none;background:var(--leaf2)"><b class="small">执行记录</b>' + Object.entries({mins:'实际用时（分钟）',actual:'实际完成',result:'获得成果',insight:'学习心得',problem:'遇到问题',knowledge:'新学到的知识'}).filter(([k]) => t.log[k]).map(([k,v]) => '<div class="small"><span class="muted">' + v + '：</span>' + esc(t.log[k]) + '</div>').join('') + '</div>';
  if (isOverdue(t)) h += '<div class="alert danger">这项任务已逾期，不会自动挪到第二天。请选择怎么处理：</div><div class="btns"><button class="btn sm" data-a="continue">继续执行</button><button class="btn sm" data-a="move">手动调整日期</button><button class="btn sm" data-a="ai">请求 AI 分析</button><button class="btn sm danger" data-a="cancel">取消任务</button></div>';
  h += '<div class="btns">';
  if (t.status === 'todo'){
    h += '<button class="btn primary block" data-a="learn">开始学习 / 整理资料</button></div><div class="btns"><button class="btn grow" data-a="done">标记完成</button>';
    h += '<button class="btn grow" data-a="log">完成并填写记录</button>';
    if (!isOverdue(t)) h += '<button class="btn sm" data-a="move">调整日期</button><button class="btn sm danger" data-a="cancel">取消任务</button>';
  } else if (t.status === 'done') h += '<button class="btn primary block" data-a="learn">整理资料 / 导入知识卡片</button></div><div class="btns"><button class="btn grow" data-a="log">补充记录</button><button class="btn grow" data-a="undo">撤销完成</button>';
  h += '</div>';
  h += '<h4 style="margin:16px 0 6px">执行时间轴</h4><div class="timeline"><div class="ev">创建任务 <span class="muted small">' + fmtT(t.createdAt) + '</span></div>' + evs.map(e => '<div class="ev">' + esc(e.text) + ' <span class="muted small">' + fmtT(e.at) + '</span></div>').join('') + '</div>';
  const box = sheet(h);
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a;
    if (k === 'done'){ const dp = depsUnfinished(t); if (dp.length) toast('提醒：前置任务「' + dp[0].title + '」还没完成'); closeSheet(); act(() => completeTask(t), '已完成 ✓'); }
    if (k === 'undo'){ closeSheet(); act(() => undoTask(t), '已撤销完成'); }
    if (k === 'learn'){ closeSheet(); setTimeout(() => openLearn(t), 50); }
    if (k === 'log'){ closeSheet(); setTimeout(() => logTask(t), 50); }
    if (k === 'continue'){ closeSheet(); act(() => commit([ev('task', '逾期后选择继续执行', {taskId: t.id, goalId: t.goalId})]), '好的，保留原计划继续执行'); }
    if (k === 'ai'){ closeSheet(); setTimeout(() => aiExport({type:'analysis', goalId: t.goalId}), 60); }
    if (k === 'move'){ closeSheet(); setTimeout(() => moveTask(t), 50); }
    if (k === 'cancel'){ const r = await promptBox('取消任务', '取消原因（会保留在历史记录里）'); if (r === null) return; closeSheet(); act(() => commit([['tasks', Object.assign({}, t, {status:'cancelled', cancelReason: r || '未填写', cancelledAt: nowISO()})], ev('task', '取消任务：' + (r||'未填写原因'), {taskId: t.id, goalId: t.goalId})]), '已取消，原内容已保留'); }
  });
}
function logTask(t){
  const L = t.log || {};
  const f = (n, l) => '<label class="f">' + l + '</label><textarea class="i" name="' + n + '" style="min-height:56px">' + esc(L[n]||'') + '</textarea>';
  const box = sheet('<h3>' + (t.status === 'done' ? '补充记录' : '记录执行情况') + '</h3><div class="small muted">都可以不填，之后也能补充。</div>' + '<label class="f">实际用时（分钟，选填）</label><input class="i" type="number" inputmode="numeric" min="0" name="mins" value="' + esc(L.mins||'') + '">' + f('actual','实际完成内容') + f('result','获得的成果') + f('insight','学习心得') + f('problem','遇到的问题') + f('knowledge','新学到的知识')
    + '<div class="btns">' + (t.status === 'todo' ? '<button class="btn grow" data-s>只保存进展</button><button class="btn primary grow" data-d>保存并完成</button>' : '<button class="btn primary grow" data-s>保存</button>') + '</div>');
  const save = async done => {
    const log = formVals(box); closeSheet();
    if (done) return act(() => completeTask(t, log), '已完成 ✓');
    act(() => commit([['tasks', Object.assign({}, t, {log: Object.assign({}, L, log)})], ev('task', t.status === 'done' ? '补充执行记录' : '记录进展', {taskId: t.id, goalId: t.goalId})]), '已保存');
  };
  $('[data-s]', box).onclick = () => save(false);
  const d = $('[data-d]', box); if (d) d.onclick = () => save(true);
}
function moveTask(t){
  const box = sheet('<h3>调整日期</h3><div class="small muted">只修改这一项任务，不会改动其他任务。</div><label class="f">新的日期</label><input class="i" type="date" name="date" value="' + t.date + '"><div id="mvchk"></div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>确认调整</button></div>');
  const chk = () => {
    const d = $('[name=date]', box).value; const same = tasksOn(d).filter(x => x.status === 'todo' && x.id !== t.id);
    const mins = same.reduce((s,x) => s + (+x.minutes||0), 0) + (+t.minutes||0);
    const g = byId('goals', t.goalId) || {};
    const cap = +g.weeklyHours > 0 ? g.weeklyHours * 60 / 7 * 1.5 : 0;
    $('#mvchk', box).innerHTML = d ? '<div class="alert ' + (cap && mins > cap ? 'warn' : 'info') + '">' + fmtD(d) + ' 已有 ' + same.length + ' 项待完成任务，加上这项预计共 ' + mins + ' 分钟' + (cap && mins > cap ? '，可能偏多。' : '。') + '</div>' : '';
  };
  $('[name=date]', box).onchange = chk; chk();
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const d = $('[name=date]', box).value; if (!d) return toast('请选择日期', true); closeSheet(); act(() => commit([['tasks', Object.assign({}, t, {date: d, movedFrom: t.date})], ev('task', '日期从 ' + t.date + ' 调整到 ' + d, {taskId: t.id, goalId: t.goalId})]), '日期已调整'); };
}
// 学习任务：不计时，直接进入资料整理和 JSON 导入
function openLearn(t){
  const box = sheet('<h3>学习：' + esc(t.title) + '</h3>' + (t.content ? '<div class="card" style="box-shadow:none"><div class="small muted">今天的学习内容</div>' + esc(t.content) + '</div>' : '')
    + '<label class="f">粘贴外部 AI 整理好的 JSON（知识卡片 / 挖空题）</label><textarea class="i" name="json" style="min-height:120px;font-family:monospace;font-size:13px" placeholder="{ &quot;cards&quot;: [ ... ] }">' + esc(t.learnJson||'') + '</textarea>'
    + '<div id="jchk"></div><div class="small muted">检查通过后会先预览卡片和挖空题，你确认后才存入知识库，同时完成这项学习任务。</div><div class="btns"><button class="btn sm" data-pr>📋 复制 AI 提示词</button><button class="btn sm" data-ai>📤 生成资料包</button></div>'
    + '<div class="btns"><button class="btn primary block" data-j>' + (t.status === 'done' ? '检查并存入知识库' : '检查并保存资料，完成学习') + '</button></div>'
    + (t.status === 'done' ? '' : '<div class="btns"><button class="btn grow" data-l>我已学完，稍后整理</button><button class="btn grow" data-p>保存待整理</button></div>'
    + '<div class="small muted" style="margin-top:6px">「我已学完，稍后整理」= 学习完成、知识还没整理；「保存待整理」= 只保存记录，学习还没完成。</div>'));
  $('[data-pr]', box).onclick = () => { closeSheet(); setTimeout(() => kbPrompts([t.title, t.content].filter(Boolean).join('：'), () => openLearn(byId('tasks', t.id))), 60); };
  $('[data-ai]', box).onclick = () => { closeSheet(); setTimeout(() => aiExport({type:'knowledge', goalId: t.goalId, taskId: t.id}), 60); };
  $('[data-j]', box).onclick = () => {
    const raw = $('[name=json]', box).value.trim();
    if (!raw){ $('#jchk', box).innerHTML = '<div class="alert warn">还没有粘贴内容。没有整理好可以选下面两个按钮。</div>'; return; }
    let obj; try { obj = extractJSON(raw); } catch(e){ $('#jchk', box).innerHTML = '<div class="alert danger">JSON 格式有误：' + esc(e.message) + '。学习记录没有改动，可以修改后再试。</div>'; return; }
    const p = parseKnowledge(obj);
    if (p.errs.length){ $('#jchk', box).innerHTML = '<div class="alert danger"><b>内容检查未通过：</b><br>' + p.errs.map(esc).join('<br>') + '<br>学习记录没有改动。也可以先点「保存待整理」。</div>'; return; }
    closeSheet(); setTimeout(() => kbPreview(p, {taskId: t.id, goalId: t.goalId, raw, finishTask: true, after: () => render()}), 60);
  };
  if ($('[data-l]', box)) $('[data-l]', box).onclick = () => { closeSheet(); act(() => commit([['tasks', Object.assign({}, t, {status:'done', doneAt: nowISO(), learnState:'learned_pending'})], ev('task', '学习完成，知识稍后整理', {taskId: t.id, goalId: t.goalId})]), '已记录：学习完成，稍后整理'); };
  if ($('[data-p]', box)) $('[data-p]', box).onclick = () => { const raw = $('[name=json]', box).value.trim(); closeSheet(); act(() => commit([['tasks', Object.assign({}, t, {learnState:'saved_pending', learnJson: raw || t.learnJson || ''})], ev('task', '保存待整理（学习未完成）', {taskId: t.id, goalId: t.goalId})]), '已保存待整理'); };
}
