// Growth 3.0 · 首页（简洁行动型）
const QUOTES = ['一点一点来，今天也在向前。','先完成，再完美。','把今天最重要的一件事做好就很棒。','慢慢走，也是在前进。','你做过的每一步都会留下痕迹。','专注当下这一项就够了。','今天的积累，是明天的底气。'];
function greeting(){ const h = new Date().getHours(); return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好'; }
function weekdayCN(){ return '星期' + '日一二三四五六'[new Date().getDay()]; }
function quote(){ const d = new Date(); const n = Math.floor((d - new Date(d.getFullYear(),0,1)) / (864e5 * 3)); return QUOTES[n % QUOTES.length]; } // 每三天换一句

function viewHome(){
  const name = LS.get('profile', {}).name;
  const formal = todayFormal(), todays = formal.filter(t => t.date === today());
  const doneN = todays.filter(t => t.status === 'done').length;
  const ag = activeGoals().length;
  let h = '<div class="greet"><h2>' + greeting() + (name ? '，' + esc(name) : '') + '</h2><p>' + today().replace(/-/g,'.') + ' · ' + weekdayCN() + '</p><div class="quote">' + esc(quote()) + '</div></div>';
  h += '<div class="stats">'
    + '<button class="stat" onclick="location.hash=\'#/plans\'"><small>正式任务</small><b>' + (todays.length ? doneN + '/' + todays.length : '—') + '</b><span>' + (todays.length ? '已完成' : '今天无正式任务') + '</span></button>'
    + homeReviewStat()
    + '<button class="stat" onclick="location.hash=\'#/goals\'"><small>进行中目标</small><b>' + ag + '</b><span>个目标</span></button></div>';

  // 重要提醒：重要的直接显示，普通的折叠
  const rs = reminders().filter(r => r.state === 'pending' || r.state === 'seen');
  const imp = rs.filter(r => r.level === 'important'), nor = rs.filter(r => r.level !== 'important');
  if (rs.length){
    let b = imp.map(remRow).join('');
    if (nor.length) b += '<details' + (imp.length ? '' : ' open') + '><summary class="small muted" style="padding:6px 0;cursor:pointer">普通提醒 ' + nor.length + ' 条</summary>' + nor.map(remRow).join('') + '</details>';
    h += section('rem', '重要提醒', b, {count: imp.length ? imp.length + ' 条待处理' : ''});
  }

  // 今日重点
  const fc = focusToday();
  let fb = fc.length ? fc.map((f, i) => '<div class="item"><span class="handle">' + (i+1) + '</span><div class="grow"><div class="t" ' + (f.taskId ? 'onclick="openTask(\'' + f.taskId + '\')" style="cursor:pointer"' : '') + '>' + esc(f.text) + '</div>' + (f.source === 'system' ? '<div class="m">系统推荐</div>' : '') + '</div>'
      + '<button class="mini" onclick="focusMove(' + i + ',-1)">↑</button><button class="mini" onclick="focusEdit(' + i + ')">改</button><button class="mini" onclick="focusDel(' + i + ')">✕</button></div>').join('')
    : '<div class="empty">今天还没有重点。可以自己加一条。</div>';
  fb += '<div class="btns"><button class="btn sm" onclick="focusAdd()">＋ 添加重点</button>' + (byId('focus', today()) ? '<button class="btn sm ghost" onclick="focusReset()">恢复系统推荐</button>' : '') + '</div><div class="small muted" style="margin-top:6px">重点只是提醒，不会创建任务，也不改变正式计划。</div>';
  h += section('focus', '今日重点', fb);

  // 今日正式任务：按目标分组，已完成折叠
  h += section('tasks', '今日正式任务', homeTasks(formal), {count: todays.length ? doneN + '/' + todays.length : ''});

  // 今日复习
  h += homeReviewSection();

  // 临时任务
  const temps = S.temps.filter(t => t.date === today() || (!t.done && t.date < today()));
  let tb = temps.length ? temps.map(t => '<div class="item ' + (t.done ? 'done' : '') + '"><button class="check ' + (t.done ? 'on' : '') + '" onclick="tempToggle(\'' + t.id + '\')">' + (t.done ? '✓' : '') + '</button><div class="grow"><div class="t">' + esc(t.title) + '</div>' + (t.date < today() ? '<div class="m">来自 ' + fmtD(t.date) + '</div>' : '') + '</div><button class="mini" onclick="tempDel(\'' + t.id + '\')">✕</button></div>').join('') : '<div class="empty">计划之外的事，可以记在这里。</div>';
  const later = S.temps.filter(t => !t.done && t.date > today()).sort((x, y) => x.date < y.date ? -1 : 1);
  if (later.length) tb += '<details style="margin-top:8px"><summary class="small muted">之后的待办 ' + later.length + ' 项</summary>' + later.map(t => '<div class="item"><div class="grow"><div class="t">' + esc(t.title) + '</div><div class="m">' + fmtD(t.date) + ' · ' + tempLeft(t.date) + '</div></div><button class="mini" onclick="tempDel(\'' + t.id + '\')">✕</button></div>').join('') + '</details>';
  tb += '<input class="i" id="tempIn" placeholder="添加临时任务" style="margin-top:8px" onkeydown="if(event.key===\'Enter\')tempAdd()"><div class="row" style="margin-top:8px;gap:8px"><span class="small muted">日期</span><input class="i grow" type="date" id="tempDate" value="' + today() + '" min="' + today() + '"><button class="btn sm primary" onclick="tempAdd()">添加</button></div><div class="small muted" style="margin-top:6px">默认今天；选以后的日期，到那天会出现在这里提醒你。临时任务单独统计，不计入正式任务完成率。</div>';
  h += section('temps', '临时任务', tb, {count: temps.length ? temps.filter(t => t.done).length + '/' + temps.length : ''});

  // 目标进度
  const mains = S.goals.filter(g => g.status === 'active' && g.kind !== 'sub');
  const subs = S.goals.filter(g => g.status === 'active' && g.kind === 'sub');
  let gb = mains.length ? mains.map(goalMini).join('') : '<div class="empty">还没有进行中的目标。</div>';
  if (subs.length) gb += '<details><summary class="small muted" style="padding:6px 0;cursor:pointer">小目标 ' + subs.length + ' 个</summary>' + subs.map(goalMini).join('') + '</details>';
  h += section('gprog', '目标进度', gb);

  // 快速记录
  h += section('quick', '快速记录', '<div class="two"><button class="btn" onclick="quickNote(\'study\')">📖 学习记录</button><button class="btn" onclick="quickNote(\'idea\')">💡 想法记录</button><button class="btn" onclick="quickNote(\'done\')">✅ 完成记录</button><button class="btn" onclick="quickNote(\'review\')">🌙 每日复盘</button></div><button class="btn block" style="margin-top:10px" onclick="location.hash=\'#/reward\'">🎁 奖励屋' + (ticketBalance() ? ' · ' + ticketBalance() + ' 张抽奖券' : '') + '</button>' + recentNotes());
  return h;
}
function remRow(r){
  return '<div class="alert ' + (r.level === 'important' ? 'warn' : 'info') + '"><div onclick="setRemState(\'' + r.key + '\',\'seen\');location.hash=\'' + r.go + '\'" style="cursor:pointer">' + esc(r.text) + (r.state === 'seen' ? ' <span class="tag gray">已查看</span>' : '') + '</div><div class="btns" style="margin-top:6px"><button class="btn sm" onclick="setRemState(\'' + r.key + '\',\'handled\');render()">已处理</button><button class="btn sm ghost" onclick="setRemState(\'' + r.key + '\',\'snoozed\');render()">暂不处理</button></div></div>';
}
function goalMini(g){ const p = goalProgress(g.id); return '<div class="item" onclick="location.hash=\'#/goal/' + g.id + '\'" style="cursor:pointer"><div class="grow"><div class="row"><div class="t grow">' + esc(g.name) + '</div><span class="small muted">' + p + '%</span></div>' + bar(p) + '<div class="m" style="margin-top:4px">当前阶段：' + esc(currentStage(g.id)) + '</div></div></div>'; }

function homeTasks(formal){
  if (!formal.length) return '<div class="empty">今天没有正式任务。可以去目标里制定计划，或者好好休息。</div>';
  const order = LS.get('homeOrder:' + today(), []);
  const groups = {};
  sortTasks(formal).forEach(t => (groups[t.goalId] = groups[t.goalId] || []).push(t));
  const gids = Object.keys(groups).sort((a,b) => goalPriority(byId('goals',a)) - goalPriority(byId('goals',b)));
  return gids.map(gid => {
    const g = byId('goals', gid); let list = groups[gid];
    list = list.slice().sort((a,b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
    const todo = list.filter(t => t.status !== 'done'), done = list.filter(t => t.status === 'done');
    return '<div class="group-h">目标：' + esc(g.name) + ' <span class="tag">' + GOAL_STATUS[g.status] + '</span></div>'
      + todo.map(taskRow).join('')
      + (done.length ? '<details><summary class="small muted" style="padding:6px 0;cursor:pointer">已完成 ' + done.length + ' 项</summary>' + done.map(taskRow).join('') + '</details>' : '');
  }).join('');
}
function taskRow(t){
  const od = isOverdue(t), dep = depsUnfinished(t).length;
  return '<div class="item ' + (t.status === 'done' ? 'done' : '') + '"><button class="check ' + (t.status === 'done' ? 'on' : '') + '" onclick="quickToggle(\'' + t.id + '\')">' + (t.status === 'done' ? '✓' : '') + '</button>'
    + '<div class="grow" onclick="openTask(\'' + t.id + '\')" style="cursor:pointer"><div class="t">' + esc(t.title) + '</div><div class="m">'
    + '<span class="tag gray">' + TASK_TYPE[t.type] + '</span>' + (t.minutes ? t.minutes + ' 分钟 ' : '') + (od ? '<span class="tag danger">逾期 ' + fmtD(t.date) + '</span>' : '')
    + (dep ? '<span class="tag warn">前置未完成</span>' : '') + (t.learnState === 'learned_pending' ? '<span class="tag info">待整理</span>' : t.learnState === 'saved_pending' ? '<span class="tag info">已保存待整理</span>' : '') + '</div></div>'
    + (t.status !== 'done' ? '<button class="mini" title="上移" onclick="homeMove(\'' + t.id + '\')">↑</button>' : '') + '</div>';
}
function homeMove(id){
  const formal = todayFormal(); const t = byId('tasks', id);
  let order = LS.get('homeOrder:' + today(), []);
  const same = sortTasks(formal.filter(x => x.goalId === t.goalId && x.status !== 'done'));
  let ids = same.map(x => x.id).sort((a,b) => { const ia = order.indexOf(a), ib = order.indexOf(b); return (ia<0?1e9:ia) - (ib<0?1e9:ib); });
  const i = ids.indexOf(id); if (i > 0){ [ids[i-1], ids[i]] = [ids[i], ids[i-1]]; }
  order = order.filter(x => !ids.includes(x)).concat(ids); LS.set('homeOrder:' + today(), order); render();
}
async function quickToggle(id){
  const t = byId('tasks', id); if (!t) return;
  if (t.status === 'done') return act(() => undoTask(t), '已撤销完成');
  if (t.type === 'learn') return openLearn(t);
  const dep = depsUnfinished(t); if (dep.length) toast('提醒：前置任务「' + dep[0].title + '」还没完成');
  act(() => completeTask(t), '已完成 ✓');
}
// 今日重点
async function focusAdd(){ const v = await promptBox('添加今日重点', '今天要优先关注什么？'); if (!v) return; act(() => saveFocus([...focusToday(), {id: uid('fc'), text: v, source:'user'}]), '已添加'); }
async function focusEdit(i){ const fc = focusToday().slice(); const v = await promptBox('修改重点', '内容', fc[i].text); if (!v) return; fc[i] = Object.assign({}, fc[i], {text: v, source:'user'}); act(() => saveFocus(fc), '已修改'); }
function focusDel(i){ const fc = focusToday().slice(); fc.splice(i,1); act(() => saveFocus(fc), '已删除这条重点'); }
function focusMove(i, d){ const fc = focusToday().slice(); const j = i + d; if (j < 0 || j >= fc.length) return; [fc[i], fc[j]] = [fc[j], fc[i]]; act(() => saveFocus(fc)); }
async function focusReset(){ await act(async () => { await dbDelete('focus', today()); S.focus = S.focus.filter(f => f.id !== today()); }, '已恢复系统推荐'); }
// 临时任务
function tempAdd(){ const el = $('#tempIn'); const v = el.value.trim(); if (!v) return; const dv = ($('#tempDate') || {}).value; const d = /^\d{4}-\d{2}-\d{2}$/.test(dv||'') && dv > today() ? dv : today(); act(() => commit([['temps', {id: uid('tp'), title: v, date: d, done: false, createdAt: nowISO()}]]), d === today() ? '已添加临时任务' : '已安排到 ' + fmtD(d)); }
function tempLeft(d){ const n = Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5); return n === 1 ? '明天' : n === 2 ? '后天' : n + ' 天后'; }
function tempToggle(id){ const t = byId('temps', id); act(() => commit([['temps', Object.assign({}, t, {done: !t.done, doneAt: t.done ? null : nowISO()})]])); }
async function tempDel(id){ if (!await confirmBox('删除临时任务', '确定删除这条临时任务吗？', '删除', true)) return; act(async () => { await dbDelete('temps', id); S.temps = S.temps.filter(t => t.id !== id); }, '已删除'); }
// 快速记录
const NOTE_T = {study:'学习记录', idea:'想法记录', done:'完成记录', review:'每日复盘'};
const REVIEW_Q = ['今天计划完成得怎么样？','额外完成了什么？','今天学到了什么？','遇到了什么问题？','今天做得不错的地方','明天准备怎样调整？'];
function quickNote(type){
  if (type === 'review') return dailyReview();
  const isR = type === 'review';
  const box = sheet('<h3>' + NOTE_T[type] + '</h3>' + (isR ? REVIEW_Q.map((q,i) => '<label class="f">' + q + '</label><textarea class="i" name="q' + i + '" style="min-height:56px"></textarea>').join('') : '<label class="f">关联目标（选填）</label><select class="i" name="goalId"><option value="">不关联</option>' + goalOptions('', g => g.status === 'active') + '</select><label class="f">内容</label><textarea class="i" name="text"></textarea>')
    + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn grow primary" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box);
    const text = isR ? REVIEW_Q.map((q,i) => v['q'+i] ? q + '\n' + v['q'+i] : '').filter(Boolean).join('\n\n') : v.text;
    if (!text){ toast('还没有填写内容', true); return; }
    closeSheet();
    await act(() => commit([['notes', {id: uid('nt'), type, text, goalId: v.goalId||'', date: today(), at: nowISO()}]]), isR ? '复盘已保存。今天也辛苦了，明天继续向前。' : '已保存');
  };
}
function recentNotes(){
  const ns = S.notes.slice().sort((a,b) => b.at.localeCompare(a.at)).slice(0,3);
  if (!ns.length) return '';
  return '<div style="margin-top:10px">' + ns.map(n => '<div class="item"><div class="grow"><div class="m">' + NOTE_T[n.type] + ' · ' + fmtT(n.at) + '</div><div class="t" style="white-space:pre-wrap;font-size:13.5px">' + esc(n.text.length > 90 ? n.text.slice(0,90) + '…' : n.text) + '</div></div></div>').join('') + '</div>';
}
