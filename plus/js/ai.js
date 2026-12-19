// Growth 3.0 · AI 协作中心（外部 AI 手动协作，不接 API）
const COLLAB_TYPES = {
  plan: {name:'生成计划草案', desc:'让 AI 根据目标和阶段成果安排每天的任务，导入后成为草案，检查后才生效。'},
  knowledge: {name:'整理学习资料', desc:'让 AI 把学习内容整理成知识卡片和挖空题。'},
  analysis: {name:'分析执行情况', desc:'让 AI 分析进度、逾期和完成情况，给出调整建议。'},
  growth: {name:'分析成长总结', desc:'在成长档案的周总结、月总结里导出。'}
};
const COLLAB_STATE = {waiting:'等待导入结果', review:'待审核', applied:'已采纳', modified:'修改后采纳', rejected:'已拒绝', stashed:'暂存'};
const SCOPES = {goal:'目标信息', outcomes:'阶段成果', plan:'当前正式计划', exec:'近 30 天执行记录', overdue:'逾期与取消的任务', notes:'关联的快速记录'};

const SCHEMA = {
  plan: {
    collab_id: '原样填写资料包里的 collab_id',
    type: 'plan',
    goal_id: '原样填写资料包里的 goal_id',
    plan_name: '计划名称',
    summary: '用两三句话说明安排思路',
    new_outcomes: [{ref:'n1（自己编号：n1、n2……）', name:'建议新建的阶段成果名称', weight:'权重，填数字，所有阶段成果合计 100', criteria:'验收标准', mode:'pass（通过/未通过）或 percent（按完成百分比）', is_final:'是否最终成果，true 或 false，只能有一个 true'}],
    tasks: [{title:'任务名称', type:'learn 或 practice 或 check 或 outcome', date:'YYYY-MM-DD', minutes:60, priority:'1 高 / 2 中 / 3 低，填数字', content:'具体学习或练习内容', action:'要采取的行动', standard:'怎样算完成', outcome_id:'关联的阶段成果：已有的填资料包里的 outcome_id，新建的填 new_outcomes 里的 ref，没有就填空字符串', depends_on:'前置任务在 tasks 数组中的序号（从 0 开始），没有就填 null'}],
    assumptions: ['你做出的假设，没有就留空数组']
  },
  habit: {
    collab_id: '原样填写资料包里的 collab_id',
    type: 'plan',
    mode: 'habit',
    goal_id: '原样填写资料包里的 goal_id',
    plan_name: '计划名称',
    summary: '用两三句话说明安排思路',
    items: [{date:'YYYY-MM-DD', text:'当天要做的最小行动，一句话，20 字以内，例如：读 2 页', tags:['1 到 3 个短标签，例如：阅读、睡前']}],
    notes: [{title:'说明的标题', text:'对养成这个习惯有用的方法、说明或清单，一段文字', tags:['短标签']}],
    assumptions: ['你做出的假设，没有就留空数组']
  },
  knowledge: {
    collab_id: '原样填写', type: 'knowledge', goal_id: '原样填写', task_id: '原样填写，没有就填空字符串',
    cards: [{title:'知识点名称', core:'核心内容', key_points:'重点', difficulties:'难点', examples:'例子', pitfalls:'易错点', tags:['重点','高频考点','易错','难点','需要理解','记忆困难 中选择或自定义'], related:['相关知识点名称'],
      cloze:[{question:'把关键词替换成 ____ 的句子', answers:['正确答案','其他可接受的答案'], explanation:'解析'}]}]
  },
  growth: {
    collab_id: '原样填写', type: 'growth', goal_id: '原样填写（空字符串）',
    summary: '这段时间的总体判断，两三句话',
    findings: [{point:'发现的问题或亮点', evidence:'依据资料中的哪条数据'}],
    suggestions: [{text:'下一阶段可以调整的方向', reason:'原因'}],
    uncertain: ['资料不足、无法确定的地方']
  },
  analysis: {
    collab_id: '原样填写', type: 'analysis', goal_id: '原样填写',
    summary: '总体判断',
    findings: [{point:'发现的问题或亮点', evidence:'依据资料中的哪条数据'}],
    suggestions: [{text:'调整建议', reason:'原因'}],
    uncertain: ['资料不足、无法确定的地方']
  }
};

function goalPackData(g, scope){
  const d = {};
  if (scope.goal) d.goal = {goal_id: g.id, name: g.name, kind: GOAL_KIND[g.kind], status: GOAL_STATUS[g.status], result: g.result||'', baseline: g.baseline||'', start_date: g.startDate||'', deadline: g.deadline||'', weekly_hours: g.weeklyHours||'', why: g.why||'', obstacles: g.obstacles||'', done_criteria: g.doneCriteria||'', progress_percent: goalProgress(g.id), today: today()};
  if (scope.outcomes) d.outcomes = outcomesOf(g.id).map(o => ({outcome_id: o.id, name: o.name, weight: +o.weight||0, criteria: o.criteria||'', status: OUT_STATUS[o.status], percent: o.mode === 'percent' ? (+o.percent||0) : null, is_final: !!o.isFinal}));
  if (scope.plan){ const ap = activePlan(g.id); d.current_plan = ap ? {version: ap.versionName || 'V' + ap.version, tasks: (ap.tasks||[]).map(t => ({title: t.title, type: t.type, date: t.date, minutes: t.minutes||0}))} : null; }
  const ts = S.tasks.filter(t => t.goalId === g.id && t.status !== 'superseded');
  if (scope.exec){ const since = addDays(today(), -30); d.recent_tasks = ts.filter(t => t.date >= since && t.date <= today()).map(t => ({title: t.title, type: t.type, date: t.date, status: {todo:'未完成', done:'已完成', cancelled:'已取消'}[t.status], done_at: t.doneAt ? t.doneAt.slice(0,10) : '', note: t.log ? [t.log.actual, t.log.problem].filter(Boolean).join('；') : ''})); }
  if (scope.overdue) d.overdue_or_cancelled = ts.filter(t => isOverdue(t) || t.status === 'cancelled').map(t => ({title: t.title, date: t.date, status: t.status === 'cancelled' ? '已取消' : '逾期', cancel_reason: t.cancelReason||''}));
  if (scope.notes) d.notes = S.notes.filter(n => n.goalId === g.id).slice(-20).map(n => ({type: NOTE_T[n.type], date: n.date, text: n.text}));
  return d;
}
const PLAN_MODE = {exam:'备考类（阶段成果 + 每天任务 + 复习）', habit:'习惯养成类（每天一句打卡 + 标签，只做记录）'};
const isHabit = o => !!o && (o.mode === 'habit' || (!Array.isArray(o.tasks) && Array.isArray(o.items)));
function instructionText(type, extra){
  const common = [
    '你是 Growth 个人成长 App 的协作助手。下面是用户从 Growth 导出的资料包（JSON）。',
    '请只根据资料包里的数据工作，不要编造资料里没有的事实；不确定的内容写进结果里对应的说明字段。',
    '',
    '输出要求（非常重要）：',
    '1. 只输出一个合法的 JSON 对象，结构严格按照资料包中 output_format 的说明。',
    '2. 不要使用 Markdown，不要用 ``` 代码块包裹，不要加标题、解释或任何 JSON 以外的文字。',
    '3. collab_id 和 goal_id 必须原样复制资料包里的值。',
    '4. 日期一律用 YYYY-MM-DD 格式，数字字段填数字，不要加单位。',
    '5. 如果内容很多，可以直接生成 .json 文件供下载。',
    ''
  ];
  const task = {
    plan: ['本次任务：为目标「' + extra.goalName + '」制定计划草案。',
      '安排范围：' + extra.from + ' 至 ' + extra.to + '。',
      '要求：结合每周可投入时间分配每天的任务，单日预计耗时不要明显超过每周投入时间的日均值；任务要对应阶段成果（填 outcome_id）；每项任务写清具体内容、行动和完成标准；不要安排在截止日期之后。' + (extra.noOutcomes ? '\n这个目标还没有阶段成果：请在 new_outcomes 里建议 3 到 5 个阶段成果（权重合计 100，其中一个是最终成果），任务的 outcome_id 填对应的 ref。' : '\n已有阶段成果时，new_outcomes 填空数组 []。') + (extra.note ? '\n用户补充要求：' + extra.note : '')],
    habit: ['本次任务：为习惯养成目标「' + extra.goalName + '」制定打卡计划草案。',
      '安排范围：' + extra.from + ' 至 ' + extra.to + '。',
      '要求：这是习惯养成，不是备考：不要阶段成果、不要完成标准、不要复习题。items 按天安排，每条只写一句当天要做的最小行动（20 字以内，像标签一样简短），可以安排休息日（那天不写）；tags 写 1 到 3 个短标签；单日耗时不要明显超过每周投入时间的日均值，开始阶段宁可少一点；notes 写几条对养成这个习惯有用的方法或说明（每条一段文字，用户可以存进知识库），没有就填空数组；不要安排在截止日期之后。' + (extra.note ? '\n用户补充要求：' + extra.note : '')],
    knowledge: ['本次任务：把下面的学习内容整理成知识卡片和挖空题。',
      '学习内容：' + (extra.content || '见用户另外提供的资料'),
      '要求：每张卡片一个知识点，核心内容准确简洁；每张卡片配 1 到 3 道挖空题，挖空处用 ____ 表示，answers 列出所有可接受的写法。' + (extra.note ? '\n用户补充要求：' + extra.note : '')],
    growth: ['本次任务：根据资料包里的统计、每日复盘和遇到的问题，分析用户' + extra.label + '的成长情况。',
      '要求：先肯定做得好的地方，再指出问题，每条发现写明依据；建议要具体、可执行、语气温和。参考标准是用户自己定的，不是官方标准。你的建议只供参考，不会自动修改计划。' + (extra.note ? '\n用户补充要求：' + extra.note : '')],
    analysis: ['本次任务：分析目标「' + extra.goalName + '」最近的执行情况。',
      '要求：指出进度、逾期、取消背后的原因，每条发现写明依据；给出具体可执行的调整建议。你的建议只供用户参考，不会自动修改计划。' + (extra.note ? '\n用户补充要求：' + extra.note : '')]
  }[type];
  return common.concat(task, extra.ctx ? ['用户背景（请结合这些情况安排）：' + extra.ctx] : []).join('\n');
}
function viewAI(q){
  const list = S.collabs.slice().sort((a,b) => b.createdAt.localeCompare(a.createdAt)).filter(c => !q.g || c.goalId === q.g);
  const pend = S.collabs.filter(c => c.state === 'review').length;
  let h = '<div class="topbar"><button class="iconbtn" onclick="history.back()">‹</button><h1>AI 协作中心</h1></div>';
  h += '<div class="card" style="padding:12px"><div class="small">流程：Growth 整理资料包 → 你发给外部 AI → AI 返回 JSON → 导入 Growth 检查 → 你审核后决定是否应用。AI 不会直接修改任何数据。</div></div>';
  h += '<div class="two"><button class="card" style="text-align:left;border:none;margin:6px 0" onclick="aiExport()"><div style="font-size:22px">📤</div><b>导出资料</b><div class="small muted">生成提示词和资料包</div></button><button class="card" style="text-align:left;border:none;margin:6px 0" onclick="aiImport()"><div style="font-size:22px">📥</div><b>导入结果</b><div class="small muted">粘贴或选择 JSON 文件</div></button></div>';
  if (pend) h += '<div class="alert warn">有 ' + pend + ' 个 AI 结果等待你审核。</div>';
  h += '<div class="group-h">协作历史' + (q.g ? '（' + esc((byId('goals', q.g)||{}).name) + '）' : '') + '</div>';
  h += list.length ? list.map(c => '<div class="card" style="cursor:pointer;padding:12px" onclick="aiOpen(\'' + c.id + '\')"><div class="row"><b class="grow" style="font-size:14px">' + COLLAB_TYPES[c.type].name + '</b><span class="tag ' + ({review:'warn', waiting:'info', rejected:'gray', stashed:'gray'}[c.state]||'') + '">' + COLLAB_STATE[c.state] + '</span></div><div class="small muted">' + esc((byId('goals', c.goalId)||{}).name||'') + ' · ' + fmtT(c.createdAt) + ' · ' + c.id.slice(-6) + '</div></div>').join('') : '<div class="empty">还没有协作记录。</div>';
  return h;
}
function aiExport(pre){
  pre = pre || {};
  const gs = S.goals.filter(g => g.status === 'active' || g.status === 'paused');
  if (!gs.length) return toast('请先创建目标', true);
  const t = pre.taskId ? byId('tasks', pre.taskId) : null;
  const type0 = pre.type || 'plan';
  const def = {plan:['goal','outcomes','plan'], knowledge:['goal'], analysis:['goal','outcomes','plan','exec','overdue']};
  const box = sheet('<h3>导出资料</h3><label class="f">协作类型</label><select class="i" name="type">' + Object.entries(COLLAB_TYPES).filter(([k]) => k !== 'growth').map(([k,v]) => '<option value="' + k + '"' + (k === type0 ? ' selected' : '') + '>' + v.name + '</option>').join('') + '</select><div class="small muted" id="tdesc"></div>'
    + '<label class="f">目标</label><select class="i" name="goalId">' + goalOptions(pre.goalId || (t && t.goalId) || gs[0].id, g => g.status === 'active' || g.status === 'paused') + '</select>'
    + '<div id="ginfo"></div><div id="tfields"></div><label class="f">提供给 AI 的资料（敏感信息默认不导出）</label><div id="scopes"></div>'
    + '<label class="f">这次的补充要求（选填）</label><textarea class="i" name="note" style="min-height:56px" placeholder="只写这一次特别的要求"></textarea>'
    + '<div class="btns"><button class="btn primary grow" data-dl>下载 JSON 资料包</button><button class="btn grow" data-cp>复制全部文本</button></div><div class="small muted" style="margin-top:6px">简单任务：复制后直接粘贴到 AI 对话框。复杂任务：下载文件后上传给 AI。</div>');
  const tsel = $('[name=type]', box);
  const draw = () => {
    const ty = tsel.value; $('#tdesc', box).textContent = COLLAB_TYPES[ty].desc;
    $('#scopes', box).innerHTML = Object.entries(SCOPES).map(([k,v]) => '<label class="row small" style="gap:8px;padding:4px 0"><input type="checkbox" name="sc_' + k + '"' + (def[ty].includes(k) ? ' checked' : '') + '> ' + v + '</label>').join('');
    const g = byId('goals', $('[name=goalId]', box).value) || {};
    const pm = pre.mode || g.planMode || 'exam';
    $('#tfields', box).innerHTML = ty === 'plan' ? '<label class="f">计划类型</label><select class="i" name="mode">' + opt(PLAN_MODE, pm) + '</select><div class="small muted" data-pmd></div><div class="two"><div><label class="f">安排开始</label><input class="i" type="date" name="from" value="' + (pre.from || today()) + '"></div><div><label class="f">安排结束</label><input class="i" type="date" name="to" value="' + (pre.to || addDays(today(), 13)) + '"></div></div>'
      : ty === 'knowledge' ? '<label class="f">学习内容</label><textarea class="i" name="content" placeholder="可以粘贴教材段落、笔记，或写明章节">' + esc(pre.content || (t ? [t.title, t.content].filter(Boolean).join('：') : '')) + '</textarea>' : '';
  };
  const drawInfo = () => {
    const g = byId('goals', $('[name=goalId]', box).value) || {};
    const empty = !['result','baseline','why','obstacles','doneCriteria'].some(k => g[k]);
    $('#ginfo', box).innerHTML = (empty ? '<div class="alert warn" style="cursor:pointer" data-gi>目标信息还没填，填了 AI 给的结果会更贴合你 ›</div>' : '')
      + '<label class="row small" style="gap:8px;padding:8px 0 2px"><input type="checkbox" name="useCtx"' + (g.aiContext ? ' checked' : '') + '> 带上「给 AI 的背景」</label>'
      + '<textarea class="i" name="ctx" style="min-height:56px" placeholder="例如：容易拖延、在乎别人看法（可在「目标信息」里保存，以后自动填好）">' + esc(g.aiContext||'') + '</textarea><div class="small muted">这里改动只用于这一次导出；想长期修改，请到目标信息。</div>';
    const gi = $('[data-gi]', box); if (gi) gi.onclick = () => { closeSheet(); location.hash = '#/goal/' + g.id + '/info'; setTimeout(() => goalEdit(g.id), 300); };
    const ctx = $('[name=ctx]', box), use = $('[name=useCtx]', box);
    ctx.oninput = () => { if (ctx.value.trim()) use.checked = true; };
  };
  const drawMode = () => { const m = $('[name=mode]', box), d = $('[data-pmd]', box); if (!m || !d) return; const hb = m.value === 'habit';
    d.textContent = hb ? 'AI 只给每天一句简短的打卡内容和标签，不建阶段成果、不出复习题；打勾照样算连续学习和抽奖券，方法说明可以存进知识库。' : '原来的方式：阶段成果、每天的学习任务和完成标准。';
    const so = $('#scopes [name=sc_outcomes]', box); if (so) so.checked = !hb; };
  const draw2 = () => { draw(); const m = $('[name=mode]', box); if (m){ m.onchange = drawMode; drawMode(); } };
  tsel.onchange = draw2; $('[name=goalId]', box).onchange = () => { draw2(); drawInfo(); }; draw2(); drawInfo();
  const build = () => {
    const v = formVals(box); const g = byId('goals', v.goalId);
    if (v.type === 'plan' && (!v.from || !v.to || v.to < v.from)) { toast('请选择正确的安排日期范围', true); return null; }
    const scope = {}; Object.keys(SCOPES).forEach(k => scope[k] = v['sc_' + k]);
    const id = uid('collab'), hb = v.type === 'plan' && v.mode === 'habit', ik = hb ? 'habit' : v.type;
    const pack = {
      app: 'growth-plus', pack_version: 1, collab_id: id, type: v.type, mode: v.type === 'plan' ? (hb ? 'habit' : 'exam') : undefined, goal_id: g.id, task_id: t ? t.id : '', created_at: nowISO(),
      instruction: instructionText(ik, {goalName: g.name, noOutcomes: !outcomesOf(g.id).length, from: v.from, to: v.to, content: v.content, note: v.note, ctx: v.useCtx && v.ctx ? v.ctx.trim() : ''}),
      output_format: SCHEMA[ik],
      data: goalPackData(g, scope)
    };
    return {pack, rec: {id, type: v.type, mode: v.type === 'plan' ? (hb ? 'habit' : 'exam') : undefined, goalId: g.id, taskId: t ? t.id : '', state:'waiting', createdAt: pack.created_at, scope: Object.keys(scope).filter(k => scope[k]), request: v}};
  };
  const save = async (r, how) => { const g = byId('goals', r.rec.goalId); await commit([['collabs', r.rec]].concat(r.rec.type === 'plan' && g && (g.planMode || 'exam') !== r.rec.mode ? [['goals', Object.assign({}, g, {planMode: r.rec.mode})]] : []).concat([ev('ai', '导出 AI 资料包：' + COLLAB_TYPES[r.rec.type].name + (r.rec.mode === 'habit' ? '（习惯养成）' : '') + '（' + how + '）', {goalId: r.rec.goalId})])); };
  $('[data-dl]', box).onclick = async () => { const r = build(); if (!r) return; closeSheet(); await act(() => save(r, '文件')); download('growth-ai-' + r.rec.type + '-' + today() + '.json', JSON.stringify(r.pack, null, 2)); };
  $('[data-cp]', box).onclick = async () => { const r = build(); if (!r) return; try { await navigator.clipboard.writeText(JSON.stringify(r.pack, null, 2)); } catch(e){ return toast('复制失败，请改用下载文件', true); } closeSheet(); await act(() => save(r, '复制'), '已复制，粘贴到 AI 对话框即可'); };
}
// 去掉 AI 偶尔加上的 ``` 包裹和前后说明文字
function extractJSON(raw){
  let s = String(raw||'').trim().replace(/^\uFEFF/, '');
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) s = fence[1].trim();
  if (!s.startsWith('{')){ const i = s.indexOf('{'), j = s.lastIndexOf('}'); if (i >= 0 && j > i) s = s.slice(i, j+1); }
  return JSON.parse(s);
}
function aiImport(){
  const box = sheet('<h3>导入 AI 结果</h3><label class="f">粘贴 AI 返回的 JSON</label><textarea class="i" name="raw" style="min-height:150px;font-family:monospace;font-size:12.5px"></textarea><div id="ichk"></div><div class="btns"><label class="btn grow" style="text-align:center">选择 JSON 文件<input type="file" accept=".json,application/json,text/plain" style="display:none" data-f></label><button class="btn primary grow" data-ok>检查</button></div>');
  $('[data-f]', box).onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('[name=raw]', box).value = r.result; }; r.readAsText(f); };
  $('[data-ok]', box).onclick = () => {
    const raw = $('[name=raw]', box).value; const out = $('#ichk', box);
    if (!raw.trim()) return out.innerHTML = '<div class="alert warn">还没有内容。</div>';
    let obj; try { obj = extractJSON(raw); } catch(e){ return out.innerHTML = '<div class="alert danger">格式检查未通过：不是合法的 JSON（' + esc(e.message) + '）。可以让 AI「只输出纯 JSON，不要 Markdown」后重试。</div>'; }
    const {severe, warn, rec} = checkResult(obj);
    if (severe.length) return out.innerHTML = '<div class="alert danger"><b>不能导入：</b><br>' + severe.map(esc).join('<br>') + '</div>';
    closeSheet();
    const r = Object.assign({}, rec, {state:'review', result: obj, raw, importedAt: nowISO(), checkWarn: warn});
    act(() => commit([['collabs', r], ev('ai', '导入 AI 结果，等待审核', {goalId: r.goalId})]), '导入成功，请审核').then(() => setTimeout(() => aiOpen(r.id), 80));
  };
}
function checkResult(o){
  const severe = [], warn = [];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {severe:['结果不是一个 JSON 对象。'], warn};
  const rec = byId('collabs', o.collab_id);
  if (!o.collab_id) severe.push('缺少 collab_id，无法确认来自哪个资料包。');
  else if (!rec) severe.push('找不到对应的资料包（collab_id: ' + o.collab_id + '），可能来自别的设备或已恢复过数据。');
  else if (rec.state !== 'waiting'){
    const oldPlan = rec.planId ? byId('plans', rec.planId) : null;
    const canRe = ['review','stashed','rejected'].includes(rec.state) || (rec.type === 'plan' && (!oldPlan || oldPlan.state === 'draft'));
    if (!canRe) severe.push('这个资料包的结果已经导入过（' + COLLAB_STATE[rec.state] + '）' + (rec.type === 'plan' ? '，生成的计划已经正式生效' : '') + '，不能重复导入。请重新导出一个资料包。');
    else warn.push('这个资料包之前导入过（' + COLLAB_STATE[rec.state] + '），这次会用新结果替换旧结果' + (oldPlan ? '；采纳后，之前生成的草案会被删除' : '') + '。');
  }
  if (!COLLAB_TYPES[o.type]) severe.push('type 字段不正确。');
  else if (rec && rec.type !== o.type) severe.push('结果类型和资料包不一致。');
  if (rec && rec.type !== 'growth' && o.goal_id !== rec.goalId) severe.push('goal_id 和资料包里的目标不一致，AI 不能修改目标标识。');
  if (rec && rec.type !== 'growth' && !byId('goals', rec.goalId)) severe.push('对应的目标已不存在。');
  if (severe.length) return {severe, warn, rec};
  const dateOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d||'') && !isNaN(new Date(d + 'T00:00:00'));
  if (o.type === 'plan' && rec.mode === 'habit' && !isHabit(o)) warn.push('这个资料包是习惯养成类，但结果像备考类计划，会按备考类导入。');
  if (o.type === 'plan' && isHabit(o)){
    if (!Array.isArray(o.items) || !o.items.length) severe.push('items 为空或格式不对。');
    else o.items.forEach((t, i) => { const n = '第 ' + (i+1) + ' 条'; if (!t || !String(t.text||t.title||'').trim()) severe.push(n + '没有内容。'); if (!dateOk(t && t.date)) severe.push(n + '日期格式不对：' + ((t && t.date)||'空')); });
    (o.notes||[]).forEach((x, i) => { if (!x || !x.title || !x.text) warn.push('第 ' + (i+1) + ' 条说明缺少标题或内容，存知识库时会跳过。'); });
    const g = byId('goals', rec.goalId);
    if (g.deadline && (o.items||[]).some(t => t && t.date > g.deadline)) warn.push('有打卡排在目标截止日期之后。');
  } else if (o.type === 'plan'){
    const nos = Array.isArray(o.new_outcomes) ? o.new_outcomes : [], refs = new Set(nos.map(x => x && x.ref).filter(Boolean));
    nos.forEach((x, i) => { if (!x || !x.name) severe.push('建议新建的第 ' + (i+1) + ' 个阶段成果缺少名称。'); });
    if (nos.length){
      const sum = outcomesOf(rec.goalId).reduce((a, x) => a + (+x.weight||0), 0) + nos.reduce((a, x) => a + (+(x && x.weight)||0), 0);
      if (sum !== 100) warn.push('阶段成果权重合计 ' + sum + '%，不是 100%，可以在下面修改。');
      if (nos.filter(x => x && (x.is_final === true || x.is_final === 'true')).length > 1) warn.push('建议的最终成果不止一个，只会保留第一个。');
    }
    if (!Array.isArray(o.tasks) || !o.tasks.length) severe.push('tasks 为空或格式不对。');
    else o.tasks.forEach((t, i) => {
      const n = '第 ' + (i+1) + ' 项';
      if (!t.title) severe.push(n + '缺少 title。');
      if (!dateOk(t.date)) severe.push(n + '日期格式不对：' + (t.date||'空'));
      if (t.type && !TASK_TYPE[t.type]) warn.push(n + '类型「' + t.type + '」无法识别，将按学习任务处理。');
      if (t.outcome_id && !byId('outcomes', t.outcome_id) && !refs.has(t.outcome_id)) warn.push(n + '关联的阶段成果不存在，将不关联。');
      if (!t.standard) warn.push(n + '没有完成标准。');
    });
    const g = byId('goals', rec.goalId);
    if (g.deadline && (o.tasks||[]).some(t => t.date > g.deadline)) warn.push('有任务排在目标截止日期之后。');
  }
  if (o.type === 'knowledge'){
    if (!Array.isArray(o.cards) || !o.cards.length) severe.push('cards 为空或格式不对。');
    else o.cards.forEach((c, i) => { if (!c.title || !c.core) severe.push('第 ' + (i+1) + ' 张卡片缺少名称或核心内容。'); (c.cloze||[]).forEach((z, j) => { if (!z.question || !Array.isArray(z.answers) || !z.answers.length) warn.push('第 ' + (i+1) + ' 张卡片第 ' + (j+1) + ' 道挖空题不完整。'); else if (!z.question.includes('__')) warn.push('第 ' + (i+1) + ' 张卡片第 ' + (j+1) + ' 道题没有挖空标记。'); }); });
  }
  if (o.type === 'analysis' || o.type === 'growth'){ if (!o.summary && !(o.suggestions||[]).length) severe.push('分析结果没有内容。'); }
  return {severe, warn, rec};
}
function aiOpen(id){
  const c = byId('collabs', id); if (!c) return;
  const g = byId('goals', c.goalId) || {}; const o = c.result;
  let h = '<h3>' + COLLAB_TYPES[c.type].name + '</h3><div class="small muted">' + esc(g.name) + ' · 导出于 ' + fmtT(c.createdAt) + ' · <span class="tag">' + COLLAB_STATE[c.state] + '</span></div>';
  if (c.state === 'waiting') h += '<div class="alert info">资料包已导出，还没有导入结果。把 AI 返回的 JSON 通过「导入结果」放回来。</div><div class="btns"><button class="btn primary grow" data-a="imp">导入结果</button><button class="btn grow" data-a="re">重新导出</button></div>';
  if (o){
    if ((c.checkWarn||[]).length) h += '<div class="alert warn"><b>内容检查提醒：</b><br>' + c.checkWarn.map(esc).join('<br>') + '</div>';
    if (o.type === 'plan' && (o.new_outcomes||[]).length){
      const nos = o.new_outcomes, used = r => o.tasks.filter(t => t.outcome_id === r).length;
      const ws = outcomesOf(c.goalId).reduce((a, x) => a + (+x.weight||0), 0) + nos.filter(x => !x.skip).reduce((a, x) => a + (+x.weight||0), 0);
      h += '<div class="card" style="box-shadow:none"><b class="small">建议新建的阶段成果</b>' + (c.state === 'review' ? '<div class="small muted">采纳时一起建好，可以先修改或不要某一个。</div>' : '')
        + nos.map((x, i) => '<div class="item"' + (x.skip ? ' style="opacity:.45"' : '') + '><div class="grow"><div class="t small">' + esc(x.name) + (x.is_final === true || x.is_final === 'true' ? ' <span class="tag">最终成果</span>' : '') + ' · ' + (+x.weight||0) + '%' + (x.skip ? ' · 不要' : '') + '</div><div class="m">' + esc(x.criteria||'') + (used(x.ref) ? '（' + used(x.ref) + ' 项任务）' : '') + '</div></div>' + (c.state === 'review' ? '<button class="btn sm" data-a="oce" data-i="' + i + '">修改</button>' : '') + '</div>').join('')
        + '<div class="small ' + (ws === 100 ? 'muted' : '') + '" style="margin-top:4px' + (ws === 100 ? '' : ';color:var(--warn,#c77700)') + '">权重合计 ' + ws + '%' + (ws === 100 ? '' : '，建议调到 100%') + '</div></div>';
    }
    if (o.type === 'plan' && isHabit(o)) h += '<div class="small"><span class="tag">习惯养成</span></div>' + (o.summary ? '<div class="card" style="box-shadow:none">' + esc(o.summary) + '</div>' : '') + '<div class="card" style="box-shadow:none"><b class="small">打卡安排：' + esc(o.plan_name||'') + '（' + o.items.length + ' 天）</b>' + o.items.slice(0, 40).map(t => '<div class="small item"><div class="grow">' + esc(t.date) + ' · ' + esc(t.text||t.title) + ((t.tags||[]).length ? ' ' + t.tags.map(x => '<span class="tag">' + esc(x) + '</span>').join('') : '') + '</div></div>').join('') + (o.items.length > 40 ? '<div class="small muted">还有 ' + (o.items.length - 40) + ' 天</div>' : '') + '</div>'
      + ((o.notes||[]).length ? '<div class="card" style="box-shadow:none"><b class="small">方法与说明（' + o.notes.length + ' 条，采纳后可以选存进知识库）</b>' + o.notes.map(x => '<div class="small" style="margin-top:4px"><b>' + esc(x.title||'') + '</b>：' + esc(x.text||'') + '</div>').join('') + '</div>' : '') + ((o.assumptions||[]).length ? '<div class="small muted">AI 的假设：' + o.assumptions.map(esc).join('；') + '</div>' : '');
    else if (o.type === 'plan') h += (o.summary ? '<div class="card" style="box-shadow:none">' + esc(o.summary) + '</div>' : '') + '<div class="card" style="box-shadow:none"><b class="small">建议的计划：' + esc(o.plan_name||'') + '（' + o.tasks.length + ' 项任务）</b>' + o.tasks.slice(0, 40).map(t => '<div class="small item"><div class="grow">' + esc(t.date) + ' · ' + esc(t.title) + (t.minutes ? ' · ' + t.minutes + ' 分钟' : '') + '</div></div>').join('') + (o.tasks.length > 40 ? '<div class="small muted">还有 ' + (o.tasks.length - 40) + ' 项</div>' : '') + '</div>' + ((o.assumptions||[]).length ? '<div class="small muted">AI 的假设：' + o.assumptions.map(esc).join('；') + '</div>' : '');
    if (o.type === 'knowledge') h += o.cards.map(k => '<div class="card" style="box-shadow:none"><b>' + esc(k.title) + '</b><div class="small">' + esc(k.core) + '</div>' + (k.pitfalls ? '<div class="small muted">易错：' + esc(k.pitfalls) + '</div>' : '') + (k.cloze||[]).map(z => '<div class="small" style="margin-top:4px">✎ ' + esc(z.question) + ' <span class="muted">（' + esc((z.answers||[]).join(' / ')) + '）</span></div>').join('') + '</div>').join('');
    if (o.type === 'analysis' || o.type === 'growth') h += '<div class="card" style="box-shadow:none"><b class="small">总体判断</b><div class="small">' + esc(o.summary||'') + '</div></div>' + ((o.findings||[]).length ? '<div class="card" style="box-shadow:none"><b class="small">发现</b>' + o.findings.map(f => '<div class="small">· ' + esc(f.point) + (f.evidence ? ' <span class="muted">（依据：' + esc(f.evidence) + '）</span>' : '') + '</div>').join('') + '</div>' : '') + ((o.suggestions||[]).length ? '<div class="card" style="box-shadow:none"><b class="small">建议</b>' + o.suggestions.map(f => '<div class="small">· ' + esc(f.text) + (f.reason ? ' <span class="muted">（' + esc(f.reason) + '）</span>' : '') + '</div>').join('') + '</div>' : '') + ((o.uncertain||[]).length ? '<div class="small muted">无法确定：' + o.uncertain.map(esc).join('；') + '</div>' : '');
  }
  if (c.state === 'review'){
    const ap = {plan:'采纳为计划草案', knowledge:'采纳并存入知识库', analysis:'采纳（保存为参考）', growth:'采纳到总结里（仅参考）'}[c.type];
    h += '<div class="small muted" style="margin-top:8px">' + (c.type === 'plan' && isHabit(o) ? '采纳后生成一份打卡草案（每天一项，打勾算连续学习和抽奖券），你检查后点「正式生效」；有方法说明的话，接着可以选存进知识库（不出复习题）。' : {plan:'采纳后生成一份计划草案，你还要在计划里检查并点「正式生效」，正式计划才会改变。', knowledge:'采纳后会先预览卡片，你确认后存入知识库，挖空题从明天开始复习。', analysis:'分析只作参考，不会修改任何计划。', growth:'采纳后会显示在对应的周 / 月总结里，只作参考，不会修改计划。'}[c.type]) + '</div>';
    h += '<div class="btns"><button class="btn primary grow" data-a="ok">' + ap + '</button>' + (c.type === 'plan' ? '<button class="btn grow" data-a="mod">修改后采纳</button>' : '') + '</div><div class="btns"><button class="btn grow" data-a="stash">暂存</button><button class="btn grow danger" data-a="no">拒绝</button></div>';
  }
  if (c.state === 'stashed') h += '<div class="btns"><button class="btn primary grow" data-a="back">继续审核</button></div>';
  if (c.state === 'applied' || c.state === 'modified'){ if (c.planId && byId('plans', c.planId)) h += '<div class="btns"><button class="btn grow" data-a="plan">查看生成的计划</button></div>'; }
  if (c.raw) h += '<details style="margin-top:10px"><summary class="small muted">原始结果</summary><pre class="small" style="white-space:pre-wrap;word-break:break-all;background:#fff;padding:8px;border-radius:10px;max-height:240px;overflow:auto">' + esc(c.raw) + '</pre></details>';
  if (c.reviewLog) h += '<div class="small muted" style="margin-top:8px">' + c.reviewLog.map(l => esc(fmtT(l.at) + ' ' + l.text)).join('<br>') + '</div>';
  h += '<div class="btns" style="margin-top:14px"><button class="btn grow danger" data-a="del">删除这条记录</button></div>';
  const box = sheet(h);
  const log = (state, text, extra) => Object.assign({}, c, {state, reviewLog: (c.reviewLog||[]).concat([{at: nowISO(), text}])}, extra||{});
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a;
    if (k === 'del'){
      const tip = c.state === 'waiting' ? '这个资料包还在等结果，删除后，AI 返回的 JSON 就导不进来了，需要重新导出。' : '只删除这条协作记录，已经生成的计划、知识卡片和总结都不受影响。';
      if (!await confirmBox('删除这条协作记录？', tip + '删除后无法恢复。', '删除', true)) return;
      closeSheet();
      act(async () => { await dbDelete('collabs', c.id); S.collabs = S.collabs.filter(x => x.id !== c.id); await commit([ev('ai', '删除协作记录：' + COLLAB_TYPES[c.type].name, {goalId: c.goalId})]); }, '已删除');
      return;
    }
    if (k === 'oce'){ closeSheet(); setTimeout(() => newOutcomeEdit(c.id, +a.dataset.i), 60); return; }
    if (k === 'imp'){ closeSheet(); setTimeout(aiImport, 60); }
    if (k === 're' && c.type === 'growth'){ closeSheet(); setTimeout(() => growthAI(c.reportId), 60); return; }
    if (k === 're'){ closeSheet(); setTimeout(() => aiExport({type: c.type, goalId: c.goalId, taskId: c.taskId, mode: c.mode}), 60); }
    if (k === 'plan'){ closeSheet(); location.hash = '#/plan/' + c.planId; }
    if (k === 'stash'){ closeSheet(); act(() => commit([['collabs', log('stashed', '暂存')]]), '已暂存'); }
    if (k === 'back'){ closeSheet(); await act(() => commit([['collabs', log('review', '继续审核')]])); setTimeout(() => aiOpen(id), 60); }
    if (k === 'no'){ const r = await promptBox('拒绝这个结果', '原因（选填）'); if (r === null) return; closeSheet(); act(() => commit([['collabs', log('rejected', '拒绝' + (r ? '：' + r : ''))], ev('ai', '拒绝 AI 结果', {goalId: c.goalId})]), '已拒绝，原始结果仍保留在历史里'); }
    if (k === 'ok' || k === 'mod'){
      closeSheet();
      if (c.type === 'plan' && isHabit(o)){
        const tasks = o.items.filter(t => t && String(t.text||t.title||'').trim()).map(t => ({key: uid('k'), title: String(t.text||t.title).trim(), type: 'practice', date: t.date, minutes: +t.minutes||0, priority: 2, content: (t.tags||[]).length ? '标签：' + t.tags.join(' · ') : '', action: '', standard: '', outcomeId: '', tags: (t.tags||[]).map(String), habit: true, dependsOn: []}));
        const oldDraft = c.planId ? byId('plans', c.planId) : null;
        if (oldDraft && oldDraft.state === 'draft'){ await dbDelete('plans', oldDraft.id); S.plans = S.plans.filter(x => x.id !== oldDraft.id); }
        const p = {id: uid('pl'), goalId: c.goalId, name: o.plan_name || '习惯打卡草案', mode: 'habit', state:'draft', tasks, sourceNote:'外部 AI 导入 · 习惯养成（' + c.id.slice(-6) + '）', collabId: c.id, createdAt: nowISO()};
        await act(() => commit([['plans', p], ['collabs', log(k === 'mod' ? 'modified' : 'applied', (k === 'mod' ? '修改后采纳' : '采纳') + '：生成习惯打卡草案', {planId: p.id})], ev('ai', '采纳 AI 习惯计划，生成草案「' + p.name + '」', {goalId: c.goalId})]), '已生成打卡草案，检查后再正式生效');
        location.hash = '#/plan/' + p.id;
        const ns = (o.notes||[]).filter(x => x && x.title && x.text);
        if (ns.length && await confirmBox('把方法说明存进知识库？', '共 ' + ns.length + ' 条，作为普通卡片保存，不出复习题，只做记录。下一步可以挑选。', '去挑选')){
          setTimeout(() => kbPreview({errs: [], warn: [], cards: ns.map(x => ({title: String(x.title), core: String(x.text), keyPoints:'', difficulties:'', examples:'', pitfalls:'', tags: (x.tags||[]).map(String).filter(t => t && t.length <= 12), relatedNames: [], clozes: []}))}, {goalId: c.goalId, collabId: c.id, raw: c.raw, keepCollab: true}), 120);
        }
      } else if (c.type === 'plan'){
        // 先建 AI 建议的阶段成果（跳过标了「不要」的），把 ref 换成真正的 id
        const refMap = {}, ocItems = []; let fin = outcomesOf(c.goalId).some(x => x.isFinal), ord = outcomesOf(c.goalId).length;
        (o.new_outcomes||[]).filter(x => x && x.name && !x.skip).forEach(x => {
          const isF = !fin && (x.is_final === true || x.is_final === 'true'); if (isF) fin = true;
          const n = {id: uid('oc'), goalId: c.goalId, name: x.name, weight: +x.weight||0, criteria: x.criteria||'', mode: x.mode === 'percent' ? 'percent' : 'pass', kind: 'objective', status: 'todo', percent: 0, isFinal: isF, order: ord++, createdAt: nowISO()};
          if (x.ref) refMap[x.ref] = n.id; ocItems.push(['outcomes', n]);
        });
        const ocId = r => refMap[r] || (byId('outcomes', r) ? r : '');
        const tasks = o.tasks.map(t => ({key: uid('k'), title: t.title, type: TASK_TYPE[t.type] ? t.type : 'learn', date: t.date, minutes: +t.minutes||0, priority: [1,2,3].includes(+t.priority) ? +t.priority : 2, content: t.content||'', action: t.action||'', standard: t.standard||'', outcomeId: ocId(t.outcome_id), _dep: t.depends_on}));
        tasks.forEach(t => { t.dependsOn = (Number.isInteger(t._dep) && tasks[t._dep] && tasks[t._dep] !== t) ? [tasks[t._dep].key] : []; delete t._dep; });
        const oldDraft = c.planId ? byId('plans', c.planId) : null;
        if (oldDraft && oldDraft.state === 'draft'){ await dbDelete('plans', oldDraft.id); S.plans = S.plans.filter(x => x.id !== oldDraft.id); }
        const p = {id: uid('pl'), goalId: c.goalId, name: o.plan_name || 'AI 计划草案', state:'draft', tasks, sourceNote:'外部 AI 导入（' + c.id.slice(-6) + '）', collabId: c.id, createdAt: nowISO()};
        if (ocItems.length) ocItems.push(ev('goal', '采纳 AI 计划时新建 ' + ocItems.length + ' 个阶段成果', {goalId: c.goalId}));
        await act(() => commit(ocItems.concat([['plans', p], ['collabs', log(k === 'mod' ? 'modified' : 'applied', k === 'mod' ? '修改后采纳：生成草案，进入编辑' : '采纳：生成计划草案', {planId: p.id})], ev('ai', '采纳 AI 计划，生成草案「' + p.name + '」', {goalId: c.goalId})])), ocItems.length ? '已建好阶段成果并生成计划草案，检查后再正式生效' : '已生成计划草案，检查后再正式生效');
        location.hash = '#/plan/' + p.id;
      } else if (c.type === 'knowledge'){
        const p = parseKnowledge(o);
        if (p.errs.length) return toast(p.errs[0], true);
        setTimeout(() => kbPreview(p, {collabId: c.id, goalId: c.goalId, taskId: c.taskId, raw: c.raw}), 60);
      } else {
        const items = [['collabs', log('applied', c.type === 'knowledge' ? '采纳：保存 ' + o.cards.length + ' 张知识卡片' : '采纳为参考')], ev('ai', '采纳 AI ' + COLLAB_TYPES[c.type].name, {goalId: c.goalId})];
        const t = c.taskId && byId('tasks', c.taskId);
        if (c.type === 'growth' && c.reportId) items.push(['reports', Object.assign({}, byId('reports', c.reportId) || {id: c.reportId}, {ai: {summary: o.summary||'', suggestions: o.suggestions||[], collabId: c.id, at: nowISO()}})]);
        if (c.type === 'knowledge' && t) items.push(['tasks', Object.assign({}, t, {learnJson: c.raw, learnState: t.status === 'done' ? 'json_saved' : (t.learnState || 'saved_pending')})]);
        act(() => commit(items), '已采纳');
      }
    }
  });
}

// 采纳前修改 AI 建议的阶段成果（改的是这条协作记录里的建议，采纳时才真正建立）
function newOutcomeEdit(cid, i){
  const c = byId('collabs', cid); if (!c || !c.result) return;
  const x = c.result.new_outcomes[i]; const isF = x.is_final === true || x.is_final === 'true';
  const box = sheet('<h3>修改建议的阶段成果</h3><label class="f">成果名称</label><input class="i" name="name" value="' + esc(x.name||'') + '"><div class="two"><div><label class="f">权重（%）</label><input class="i" type="number" min="0" max="100" name="weight" value="' + esc(x.weight ?? '') + '"></div><div><label class="f">验收方式</label><select class="i" name="mode">' + opt({pass:'通过 / 未通过', percent:'按完成百分比'}, x.mode === 'percent' ? 'percent' : 'pass') + '</select></div></div>'
    + '<label class="f">验收标准</label><textarea class="i" name="criteria">' + esc(x.criteria||'') + '</textarea>'
    + '<label class="row" style="margin-top:12px;gap:8px"><input type="checkbox" name="isFinal" ' + (isF ? 'checked' : '') + '> 这是最终成果</label>'
    + '<label class="row" style="margin-top:8px;gap:8px"><input type="checkbox" name="skip" ' + (x.skip ? 'checked' : '') + '> 不要这个阶段成果（相关任务不关联）</label>'
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  const back = () => { closeSheet(); setTimeout(() => aiOpen(cid), 60); };
  $('[data-x]', box).onclick = back;
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box); if (!v.name) return toast('请填写成果名称', true);
    const nos = c.result.new_outcomes.map((y, j) => j === i ? Object.assign({}, y, {name: v.name, weight: +v.weight||0, mode: v.mode, criteria: v.criteria, is_final: !!v.isFinal, skip: !!v.skip}) : (v.isFinal ? Object.assign({}, y, {is_final: false}) : y));
    await act(() => commit([['collabs', Object.assign({}, c, {result: Object.assign({}, c.result, {new_outcomes: nos})})]]), '已修改');
    back();
  };
}
