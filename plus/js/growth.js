// Growth 2.0 Plus · 第三阶段：成长档案（读取其他模块已有数据，不重复填写）
const REF = {plan: 80, acc: 60}; // 个人初始参考标准，不是考试官方标准
const refPlan = () => +LS.get('refPlan', REF.plan) || REF.plan;
const refAcc = () => +LS.get('refAcc', REF.acc) || REF.acc;
const GTAB = {overview:'总览', stats:'学习统计', daily:'每日复盘', week:'周总结', month:'月总结', year:'年度报告', scores:'测试成绩'};

/* ---------- 时间段 ---------- */
function weekStart(k){ const d = new Date(k + 'T00:00:00'); const w = (d.getDay() + 6) % 7; return addDays(k, -w); }
function monthStart(k){ return k.slice(0, 7) + '-01'; }
function monthEnd(k){ const d = new Date(k.slice(0,4), +k.slice(5,7), 0); return dkey(d); }
function addMonths(k, n){ const d = new Date(+k.slice(0,4), +k.slice(5,7) - 1 + n, 1); return dkey(d); }
function period(kind, off){
  const t = today(); off = +off || 0;
  if (kind === 'week'){ const f = addDays(weekStart(t), off * 7); return {from: f, to: addDays(f, 6), label: fmtD(f) + ' – ' + fmtD(addDays(f, 6)), id: 'week-' + isoWeek(new Date(f + 'T00:00:00'))}; }
  if (kind === 'month'){ const f = addMonths(monthStart(t), off); return {from: f, to: monthEnd(f), label: f.slice(0,4) + ' 年 ' + (+f.slice(5,7)) + ' 月', id: 'month-' + f.slice(0,7)}; }
  const y = +t.slice(0,4) + off; return {from: y + '-01-01', to: y + '-12-31', label: y + ' 年', id: 'year-' + y, year: y};
}
const inR = (d, p) => d && d >= p.from && d <= p.to;
const pct = (a, b) => b ? Math.round(a / b * 100) : null;
const pctTxt = v => v == null ? '暂无记录' : v + '%';

/* ---------- 统计 ---------- */
function metrics(p){
  const end = p.to < today() ? p.to : today();
  const formal = S.tasks.filter(t => t.status !== 'superseded' && t.date >= p.from && t.date <= end);
  const planned = formal.filter(t => t.status !== 'cancelled'), done = planned.filter(t => t.status === 'done');
  const doneAll = S.tasks.filter(t => t.status === 'done' && t.doneAt && inR(dkey(t.doneAt), p));
  const rv = S.reviews.filter(r => inR(r.day, p) && r.result !== 'skip'), right = rv.filter(r => r.result === 'right').length;
  const sc = S.scores.filter(s => inR(s.date, p));
  const mins = doneAll.reduce((s, t) => s + (+((t.log||{}).mins)||0), 0);
  const notes = S.notes.filter(n => n.type === 'review' && inR(n.date, p));
  return {
    planned: planned.length, done: done.length, cancelled: formal.filter(t => t.status === 'cancelled').length, overdue: planned.filter(isOverdue).length,
    planRate: pct(done.length, planned.length), doneAll: doneAll.length,
    temps: S.temps.filter(t => t.done && inR(t.date, p)).length,
    reviews: rv.length, right, acc: pct(right, rv.length),
    scores: sc, scoreAcc: sc.length ? Math.round(sc.reduce((s, x) => s + x.score / x.total * 100, 0) / sc.length) : null,
    newCards: S.cards.filter(c => c.createdAt && inR(dkey(c.createdAt), p)).length,
    mastered: S.events.filter(e => e.type === 'kb' && inR(dkey(e.at), p) && /→ 已掌握/.test(e.text)).length,
    passed: S.acceptances.filter(a => inR(dkey(a.at), p) && a.result === OUT_STATUS.passed),
    mins: mins || null, reviewDays: new Set(notes.map(n => n.date)).size, notes,
    goalsDone: S.goals.filter(g => g.status === 'done' && g.doneAt && inR(dkey(g.doneAt), p))
  };
}
function buckets(unit, n){
  const t = today(), out = [];
  for (let i = n - 1; i >= 0; i--){
    if (unit === 'day'){ const d = addDays(t, -i); out.push({from: d, to: d, label: (+d.slice(8)) + ''}); }
    if (unit === 'week'){ const f = addDays(weekStart(t), -7 * i); out.push({from: f, to: addDays(f, 6), label: fmtD(f).replace('月', '/').replace('日', '')}); }
    if (unit === 'month'){ const f = addMonths(monthStart(t), -i); out.push({from: f, to: monthEnd(f), label: (+f.slice(5,7)) + '月'}); }
  }
  return out.map(b => Object.assign(b, {m: metrics(b)}));
}
function streak(){ let n = 0, d = today(); const has = new Set(S.notes.filter(x => x.type === 'review').map(x => x.date)); if (!has.has(d)) d = addDays(d, -1); while (has.has(d)){ n++; d = addDays(d, -1); } return n; }

/* ---------- 图表（SVG，无外部依赖） ---------- */
function chart(labels, vals, o){
  o = o || {}; const W = 340, H = 140, L = 26, B = 20, T = 10, n = vals.length, max = o.max || Math.max(1, ...vals.filter(v => v != null)) ;
  const x = i => L + (W - L - 6) * (i + .5) / n, y = v => T + (H - T - B) * (1 - v / max), bw = Math.max(4, (W - L - 6) / n * .58);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block">';
  [0, .5, 1].forEach(f => { const v = Math.round(max * f); s += '<line x1="' + L + '" x2="' + (W-4) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#ECE7DC"/><text x="' + (L-4) + '" y="' + (y(v)+4) + '" font-size="9" text-anchor="end" fill="#7D857E">' + v + (o.unit||'') + '</text>'; });
  if (o.ref != null) s += '<line x1="' + L + '" x2="' + (W-4) + '" y1="' + y(o.ref) + '" y2="' + y(o.ref) + '" stroke="#C08A2E" stroke-dasharray="4 3"/><text x="' + (W-6) + '" y="' + (y(o.ref)-3) + '" font-size="9" text-anchor="end" fill="#C08A2E">参考 ' + o.ref + (o.unit||'') + '</text>';
  if (o.line){
    const pts = vals.map((v, i) => v == null ? null : [x(i), y(v)]);
    let d = '', pen = false; pts.forEach(p => { if (!p){ pen = false; return; } d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' '; pen = true; });
    s += '<path d="' + d + '" fill="none" style="stroke:var(--forest)" stroke-width="2.2" stroke-linejoin="round"/>' + pts.map(p => p ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" style="fill:var(--forest)"/>' : '').join('');
  } else vals.forEach((v, i) => { if (v == null) return; const h = Math.max(1.5, (H - T - B) * v / max); s += '<rect x="' + (x(i) - bw/2).toFixed(1) + '" y="' + (H - B - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" style="fill:' + (o.ref != null && v < o.ref ? 'var(--sage)' : 'var(--forest)') + '"/>'; });
  const step = Math.ceil(n / 8);
  labels.forEach((l, i) => { if (i % step === 0 || i === n - 1) s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" text-anchor="middle" fill="#7D857E">' + esc(l) + '</text>'; });
  return s + '</svg>' + (vals.every(v => v == null || v === 0) ? '<div class="small muted" style="text-align:center">暂无记录</div>' : '');
}
function chartCard(title, note, svg){ return '<div class="card"><div class="row"><b class="grow" style="font-size:14.5px">' + title + '</b></div>' + (note ? '<div class="small muted" style="margin-bottom:4px">' + note + '</div>' : '') + svg + '</div>'; }
function statBox(label, val, sub){ return '<div class="stat"><small>' + label + '</small><b' + (String(val).length > 5 ? ' class="soft"' : '') + '>' + val + '</b><span>' + (sub||'&nbsp;') + '</span></div>'; }

/* ---------- 文字分析（根据数据生成，简短直白） ---------- */
function analyze(m, prev, word){
  const s = [];
  if (m.planRate == null) s.push(word + '没有安排正式任务。');
  else {
    s.push(word + '正式任务完成 ' + m.done + '/' + m.planned + '，完成率 ' + m.planRate + '%，' + (m.planRate >= refPlan() ? '达到' : '低于') + '你的参考标准 ' + refPlan() + '%。');
    if (prev && prev.planRate != null){ const d = m.planRate - prev.planRate; if (Math.abs(d) >= 5) s.push('和上一期相比' + (d > 0 ? '提高了 ' : '下降了 ') + Math.abs(d) + ' 个百分点。'); else s.push('和上一期差不多。'); }
  }
  if (m.cancelled) s.push('取消了 ' + m.cancelled + ' 项任务。');
  if (m.overdue) s.push('还有 ' + m.overdue + ' 项任务逾期未处理。');
  if (m.reviews) s.push('复习 ' + m.reviews + ' 次，正确率 ' + m.acc + '%，' + (m.acc >= refAcc() ? '达到' : '低于') + '参考 ' + refAcc() + '%。');
  else s.push('这段时间没有复习记录。');
  if (m.scoreAcc != null) s.push('测试 ' + m.scores.length + ' 次，平均得分率 ' + m.scoreAcc + '%。');
  if (m.newCards) s.push('新增知识卡片 ' + m.newCards + ' 张。');
  if (m.passed.length) s.push('有 ' + m.passed.length + ' 个阶段成果验收达标。');
  if (m.mins) s.push('记录的学习时间共 ' + Math.round(m.mins / 6) / 10 + ' 小时。');
  return s.join('');
}
function suggest(m){
  const s = [];
  if (m.planRate != null && m.planRate < refPlan()) s.push(m.cancelled + m.overdue > 2 ? '取消和逾期偏多，可以把每天的任务量减少一些，先保证能完成。' : '完成率还没到参考线，可以把最重要的一两项放进「今日重点」，优先完成。');
  if (m.planRate != null && m.planRate >= 95 && m.planned >= 5) s.push('计划完成得很稳，可以考虑适当增加一点难度或任务量。');
  if (m.reviews && m.acc < refAcc()) s.push('复习正确率偏低，建议先回看待巩固的卡片，再做挖空题。');
  if (!m.reviews && S.clozes.length) s.push('最近没有复习，每天抽 10 分钟做今日复习会更稳。');
  const weak = S.cards.filter(c => !c.archived && c.mastery === 'weak').length; if (weak) s.push('有 ' + weak + ' 张待巩固的卡片，可以重点处理。');
  if (!m.reviewDays) s.push('可以试着每天写两三句复盘，方便之后回顾。');
  if (!s.length) s.push('保持现在的节奏就很好。');
  return s;
}
function problemsOf(p){
  const out = [];
  S.notes.filter(n => n.type === 'review' && inR(n.date, p) && n.qa && n.qa[3]).forEach(n => out.push({d: n.date, t: n.qa[3], src: '复盘'}));
  S.tasks.filter(t => t.log && t.log.problem && inR(t.date, p)).forEach(t => out.push({d: t.date, t: t.log.problem, src: t.title}));
  return out.sort((a,b) => a.d.localeCompare(b.d));
}
function adjustsOf(p){ return S.notes.filter(n => n.type === 'review' && inR(n.date, p) && n.qa && n.qa[5]).map(n => ({d: n.date, t: n.qa[5]})); }

/* ---------- 页面 ---------- */
function viewGrowth(q){
  const tab = GTAB[q.t] ? q.t : 'overview', off = +q.p || 0;
  let h = '<div class="topbar"><h1>成长档案</h1><button class="iconbtn" onclick="growthSettings()">⚙️</button></div>';
  h += '<div class="tabs">' + Object.entries(GTAB).map(([k, v]) => '<button class="' + (k === tab ? 'on' : '') + '" onclick="location.hash=\'#/growth?t=' + k + '\'">' + v + '</button>').join('') + '</div>';
  h += ({overview: gvOverview, stats: gvStats, daily: gvDaily, week: gvWeek, month: gvMonth, year: gvYear, scores: gvScores})[tab](off, q);
  return h;
}
function pager(t, off, label){ return '<div class="row" style="margin:4px 0 8px"><button class="iconbtn" onclick="location.hash=\'#/growth?t=' + t + '&p=' + (off - 1) + '\'">‹</button><b class="grow" style="text-align:center">' + label + (off === 0 ? '' : '') + '</b><button class="iconbtn" ' + (off >= 0 ? 'disabled style="opacity:.3"' : 'onclick="location.hash=\'#/growth?t=' + t + '&p=' + (off + 1) + '\'"') + '>›</button></div>'; }

function gvOverview(){
  const p = period('month', 0), m = metrics(p), wk = buckets('week', 8);
  const cs = S.cards.filter(c => !c.archived), st = {}; cs.forEach(c => st[c.mastery||'new'] = (st[c.mastery||'new']||0) + 1);
  let h = '<div class="group-h">总体成长 · 本月</div><div class="stats" style="margin:6px 0">' + statBox('计划完成率', pctTxt(m.planRate), '参考 ' + refPlan() + '%') + statBox('复习正确率', pctTxt(m.acc), '参考 ' + refAcc() + '%') + statBox('连续复盘', streak(), '天') + '</div>';
  h += '<div class="card small" style="line-height:1.75">' + esc(analyze(m, metrics(period('month', -1)), '本月')) + '</div>';
  h += '<div class="group-h">学习趋势 · 近 8 周</div>' + chartCard('计划完成率', '虚线是你的参考标准，低于参考的柱子颜色更浅', chart(wk.map(b => b.label), wk.map(b => b.m.planRate), {max: 100, ref: refPlan(), unit: '%'})) + chartCard('复习正确率', '', chart(wk.map(b => b.label), wk.map(b => b.m.acc), {max: 100, ref: refAcc(), unit: '%', line: true}));
  h += '<div class="group-h">知识掌握情况</div><div class="card">' + (cs.length ? '<div style="display:flex;height:14px;border-radius:99px;overflow:hidden;background:var(--leaf2)">' + [['mastered','#2F5D46'],['learning','#8FA98F'],['weak','#C08A2E'],['new','#D6D0C3']].map(([k, c]) => st[k] ? '<i style="width:' + (st[k] / cs.length * 100) + '%;background:' + c + '"></i>' : '').join('') + '</div><div class="small" style="margin-top:8px">' + [['mastered','#2F5D46'],['learning','#8FA98F'],['weak','#C08A2E'],['new','#D6D0C3']].map(([k, c]) => '<span style="margin-right:10px"><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:' + c + '"></i> ' + MASTERY[k] + ' ' + (st[k]||0) + '</span>').join('') + '</div><div class="small muted" style="margin-top:4px">共 ' + cs.length + ' 张卡片 · 本月新增 ' + m.newCards + ' 张</div>' : '<div class="empty">知识库还没有卡片。</div>') + '</div>';
  const gs = S.goals.filter(g => g.status === 'active');
  h += '<div class="group-h">阶段成果情况</div><div class="card">' + (gs.length ? gs.map(g => { const os = outcomesOf(g.id); return '<div class="item" style="display:block;cursor:pointer" onclick="location.hash=\'#/goal/' + g.id + '/growth\'"><div class="row small"><b class="grow">' + esc(g.name) + '</b><span>' + goalProgress(g.id) + '%</span></div>' + bar(goalProgress(g.id)) + '<div class="m" style="margin-top:3px">阶段成果 ' + os.filter(o => o.status === 'passed').length + '/' + os.length + ' 已达标 · 当前：' + esc(currentStage(g.id)) + '</div></div>'; }).join('') : '<div class="empty">还没有进行中的目标。</div>') + '</div>';
  return h;
}
let GU = 'week';
function gvStats(){
  const n = {day: 14, week: 8, month: 6}[GU], bs = buckets(GU, n), lb = bs.map(b => b.label);
  const word = {day:'天', week:'周', month:'个月'}[GU];
  let h = '<div class="seg" style="margin:4px 0 8px">' + [['day','每日'],['week','每周'],['month','每月']].map(([k, v]) => '<button class="' + (GU === k ? 'on' : '') + '" onclick="GU=\'' + k + '\';render()">' + v + '</button>').join('') + '</div>';
  h += chartCard('计划完成率', '近 ' + n + ' ' + word + '，参考 ' + refPlan() + '%', chart(lb, bs.map(b => b.m.planRate), {max: 100, ref: refPlan(), unit: '%'}));
  h += chartCard('复习正确率', '参考 ' + refAcc() + '%', chart(lb, bs.map(b => b.m.acc), {max: 100, ref: refAcc(), unit: '%', line: true}));
  h += chartCard('测试得分率', '保留每次原始成绩，可在「测试成绩」查看单次和科目情况', chart(lb, bs.map(b => b.m.scoreAcc), {max: 100, ref: refAcc(), unit: '%', line: true}));
  h += chartCard('完成任务数', '包括正式任务；临时任务单独统计', chart(lb, bs.map(b => b.m.doneAll)));
  h += chartCard('复习题数', '', chart(lb, bs.map(b => b.m.reviews)));
  const hasMin = bs.some(b => b.m.mins);
  h += chartCard('学习时间（分钟）', '在任务的「记录执行情况」里填写实际用时，不填也没关系', hasMin ? chart(lb, bs.map(b => b.m.mins || 0)) : '<div class="empty">暂无记录</div>');
  const cs = S.cards.filter(c => !c.archived);
  h += '<div class="card"><b style="font-size:14.5px">知识掌握</b><div class="stats" style="margin:8px 0 0">' + statBox('已掌握', cs.filter(c => c.mastery === 'mastered').length, '张') + statBox('待巩固', cs.filter(c => c.mastery === 'weak').length, '张') + statBox('学习中', cs.filter(c => c.mastery === 'learning').length, '张') + '</div></div>';
  const os = S.outcomes.filter(o => goalOk(o.goalId));
  h += '<div class="card"><b style="font-size:14.5px">阶段成果完成情况</b><div class="small" style="margin-top:6px">' + (os.length ? Object.entries(OUT_STATUS).map(([k, v]) => v + ' ' + os.filter(o => o.status === k).length).join(' · ') : '暂无记录') + '</div></div>';
  return h;
}

/* ---------- 每日复盘 ---------- */
function gvDaily(){
  const ns = S.notes.filter(n => n.type === 'review').sort((a,b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const td = ns.find(n => n.date === today());
  let h = '<div class="card"><div class="row"><div class="grow"><b>' + (td ? '今天已经复盘了' : '今天还没有复盘') + '</b><div class="small muted">已连续复盘 ' + streak() + ' 天 · 复盘不会自动修改正式计划</div></div><button class="btn ' + (td ? '' : 'primary') + ' sm" onclick="dailyReview()">' + (td ? '修改' : '写复盘') + '</button></div></div>';
  h += ns.length ? ns.slice(0, 60).map(n => '<div class="card" style="padding:12px 14px"><div class="row"><b class="grow small">' + fmtD(n.date) + ' ' + '日一二三四五六'.charAt(new Date(n.date + 'T00:00:00').getDay()).replace(/^/, '周') + '</b>' + memBtn('复盘：' + fmtD(n.date), (n.qa && (n.qa[4] || n.qa[2])) || n.text, n.date, 'n_' + n.id) + (n.date === today() ? '' : '<button class="mini" onclick="dailyReview(\'' + n.id + '\')">改</button>') + '</div><div class="small" style="white-space:pre-wrap;margin-top:4px">' + esc(n.text) + '</div>' + (n.feedback ? '<div class="small muted" style="margin-top:6px">🌱 ' + esc(n.feedback) + '</div>' : '') + '</div>').join('') : '<div class="card"><div class="empty">还没有复盘记录。</div></div>';
  return h;
}
function dailyFeedback(d){
  const m = metrics({from: d, to: d}), s = [];
  if (m.planRate == null) s.push('今天没有正式任务');
  else s.push('正式任务完成 ' + m.done + '/' + m.planned + '（' + m.planRate + '%）' + (m.planRate >= refPlan() ? '，达到参考标准' : m.planRate >= refPlan() - 20 ? '，离参考标准不远' : ''));
  if (m.reviews) s.push('复习 ' + m.reviews + ' 题，正确率 ' + m.acc + '%');
  if (m.temps) s.push('还额外完成了 ' + m.temps + ' 项临时任务');
  const k = streak(); 
  return s.join('，') + '。' + (k >= 2 ? '已经连续复盘 ' + k + ' 天。' : '') + '明天的调整已经记下，不会自动改计划。';
}
function dailyReview(id){
  const n = id ? byId('notes', id) : S.notes.find(x => x.type === 'review' && x.date === today());
  const qa = (n && n.qa) || [];
  const box = sheet('<h3>每日复盘' + (n && n.date !== today() ? ' · ' + fmtD(n.date) : '') + '</h3><div class="small muted">每题都可以只写一两句，空着也没关系。</div>' + REVIEW_Q.map((q, i) => '<label class="f">' + q + '</label><textarea class="i" name="q' + i + '" style="min-height:52px">' + esc(qa[i] || (!n || n.qa ? '' : (i === 0 ? n.text : ''))) + '</textarea>').join('') + '<div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    const v = formVals(box), arr = REVIEW_Q.map((q, i) => v['q' + i] || '');
    if (!arr.some(Boolean)) return toast('还没有填写内容', true);
    const text = REVIEW_Q.map((q, i) => arr[i] ? q + '\n' + arr[i] : '').filter(Boolean).join('\n\n');
    const date = n ? n.date : today();
    closeSheet();
    const fb = dailyFeedback(date);
    const o = Object.assign({}, n || {id: uid('nt'), type: 'review', date, at: nowISO()}, {text, qa: arr, feedback: fb, updatedAt: nowISO()});
    await act(() => commit([['notes', o]]));
    sheet('<h3>复盘已保存 🌱</h3><div class="small" style="line-height:1.8">' + esc(fb) + '</div><div class="small muted" style="margin-top:6px">今天也辛苦了，明天继续向前。</div><div class="btns"><button class="btn primary block" onclick="closeSheet()">好的</button></div>');
  };
}

/* ---------- 周 / 月 总结 ---------- */
function goalLines(p){
  const gs = S.goals.filter(g => g.status !== 'dropped');
  return gs.map(g => { const ts = S.tasks.filter(t => t.goalId === g.id && t.status !== 'superseded' && t.status !== 'cancelled' && t.date >= p.from && t.date <= (p.to < today() ? p.to : today())); const pg = S.progress.filter(x => x.goalId === g.id && inR(dkey(x.at), p)).sort((a,b) => a.at.localeCompare(b.at)); return {g, total: ts.length, done: ts.filter(t => t.status === 'done').length, from: pg.length ? pg[0].from : null, to: pg.length ? pg[pg.length-1].to : null}; }).filter(x => x.total || x.from != null);
}
function reportBox(p, kind){
  const r = byId('reports', p.id) || {};
  let h = '<div class="card"><b style="font-size:14.5px">我的' + kind + '</b><div class="small muted">写下自己的感受和下一步打算（选填）。</div><textarea class="i" id="rpt" style="margin-top:6px" placeholder="这段时间最大的收获、不满意的地方、接下来想怎么调整">' + esc(r.text||'') + '</textarea><div class="btns"><button class="btn primary grow" onclick="reportSave(\'' + p.id + '\')">保存</button><button class="btn grow" onclick="growthAI(\'' + p.id + '\')">🤖 让 AI 分析</button></div>' + (r.savedAt ? '<div class="small muted" style="margin-top:4px">上次保存：' + fmtT(r.savedAt) + '</div>' : '') + '</div>';
  if (r.ai) h += '<div class="card"><b style="font-size:14.5px">AI 分析（你已采纳为参考）</b><div class="small" style="margin-top:4px">' + esc(r.ai.summary||'') + '</div>' + (r.ai.suggestions||[]).map(s => '<div class="small">· ' + esc(s.text) + '</div>').join('') + '<div class="small muted" style="margin-top:4px">只是参考，不会自动修改计划。</div></div>';
  return h;
}
function reportSave(id, extra){
  const r = byId('reports', id) || {id};
  const o = Object.assign({}, r, extra || {text: ($('#rpt')||{}).value || ''}, {savedAt: nowISO()});
  act(() => commit([['reports', o]]), '已保存');
}
function gvWeek(off){
  const p = period('week', off), m = metrics(p), prev = metrics(period('week', off - 1));
  let h = pager('week', off, p.label + (off === 0 ? '（本周）' : ''));
  h += '<div class="stats" style="margin:6px 0">' + statBox('计划完成率', pctTxt(m.planRate), m.planned ? m.done + '/' + m.planned : '') + statBox('复习正确率', pctTxt(m.acc), m.reviews ? m.reviews + ' 题' : '') + statBox('复盘', m.reviewDays, '天') + '</div>';
  const days = []; for (let i = 0; i < 7; i++) days.push(addDays(p.from, i));
  h += chartCard('每天完成率', '', chart(days.map(d => '一二三四五六日'.charAt(i0(d))), days.map(d => d > today() ? null : metrics({from: d, to: d}).planRate), {max: 100, ref: refPlan(), unit: '%'}));
  h += '<div class="card"><b style="font-size:14.5px">本周计划执行情况</b><div class="small" style="line-height:1.75;margin-top:4px">' + esc(analyze(m, prev, '本周')) + '</div></div>';
  const gl = goalLines(p);
  h += '<div class="card"><b style="font-size:14.5px">任务完成情况</b>' + (gl.length ? gl.map(x => '<div class="item"><div class="grow"><div class="t small">' + esc(x.g.name) + '</div><div class="m">完成 ' + x.done + '/' + x.total + (x.from != null ? ' · 进度 ' + x.from + '% → ' + x.to + '%' : '') + '</div></div></div>').join('') : '<div class="empty">本周没有任务记录。</div>') + (m.temps ? '<div class="small muted">另外完成临时任务 ' + m.temps + ' 项。</div>' : '') + '</div>';
  h += '<div class="card"><b style="font-size:14.5px">知识掌握情况</b><div class="small" style="margin-top:4px">新增卡片 ' + m.newCards + ' 张 · 复习 ' + m.reviews + ' 题 · 改为已掌握 ' + m.mastered + ' 张 · 目前待巩固 ' + S.cards.filter(c => !c.archived && c.mastery === 'weak').length + ' 张</div></div>';
  const pr = problemsOf(p);
  h += '<div class="card"><b style="font-size:14.5px">遇到的问题</b>' + (pr.length ? pr.map(x => '<div class="small item"><div class="grow">' + esc(x.t) + '<div class="m">' + fmtD(x.d) + ' · ' + esc(x.src) + '</div></div></div>').join('') : '<div class="empty">本周复盘和任务记录里没有写问题。</div>') + '</div>';
  const ad = adjustsOf(p);
  h += '<div class="card"><b style="font-size:14.5px">下周可以调整的方向</b>' + suggest(m).map(s => '<div class="small">· ' + esc(s) + '</div>').join('') + (ad.length ? '<div class="small muted" style="margin-top:6px">你在复盘里写过：</div>' + ad.map(x => '<div class="small">· ' + esc(x.t) + ' <span class="muted">（' + fmtD(x.d) + '）</span></div>').join('') : '') + '<div class="small muted" style="margin-top:6px">只是建议，计划由你决定是否调整。</div></div>';
  return h + reportBox(p, '周总结');
}
const i0 = d => (new Date(d + 'T00:00:00').getDay() + 6) % 7;
function gvMonth(off){
  const p = period('month', off), m = metrics(p), prev = metrics(period('month', off - 1));
  let h = pager('month', off, p.label);
  h += '<div class="stats" style="margin:6px 0">' + statBox('计划完成率', pctTxt(m.planRate), '参考 ' + refPlan() + '%') + statBox('复习正确率', pctTxt(m.acc), '参考 ' + refAcc() + '%') + statBox('完成任务', m.doneAll, '项') + '</div>';
  const days = []; for (let d = p.from; d <= p.to; d = addDays(d, 1)) days.push(d);
  h += chartCard('学习趋势：每日完成任务数', '', chart(days.map(d => +d.slice(8) + ''), days.map(d => d > today() ? null : S.tasks.filter(t => t.status === 'done' && t.doneAt && dkey(t.doneAt) === d).length)));
  const wk = []; for (let f = weekStart(p.from); f <= p.to; f = addDays(f, 7)) wk.push({from: f < p.from ? p.from : f, to: addDays(f, 6) > p.to ? p.to : addDays(f, 6)});
  h += chartCard('复习正确率（按周）', '', chart(wk.map(w => fmtD(w.from).replace('月','/').replace('日','')), wk.map(w => metrics(w).acc), {max: 100, ref: refAcc(), unit: '%', line: true}));
  const gl = goalLines(p);
  h += '<div class="card"><b style="font-size:14.5px">本月目标推进</b>' + (gl.length ? gl.map(x => '<div class="item"><div class="grow"><div class="t small">' + esc(x.g.name) + '</div><div class="m">任务 ' + x.done + '/' + x.total + (x.from != null ? ' · 进度 ' + x.from + '% → ' + x.to + '%' : ' · 进度没有变化') + '</div></div></div>').join('') : '<div class="empty">本月没有目标推进记录。</div>') + '</div>';
  h += '<div class="card"><b style="font-size:14.5px">完整分析</b><div class="small" style="line-height:1.8;margin-top:4px">' + esc(analyze(m, prev, '本月')) + '</div></div>';
  h += '<div class="card"><b style="font-size:14.5px">知识掌握变化</b><div class="small" style="margin-top:4px">新增卡片 ' + m.newCards + ' 张，改为已掌握 ' + m.mastered + ' 张；复习 ' + m.reviews + ' 题' + (m.reviews ? '（正确率 ' + m.acc + '%' + (prev.acc != null ? '，上月 ' + prev.acc + '%' : '') + '）' : '') + '。' + (m.scoreAcc != null ? '测试平均得分率 ' + m.scoreAcc + '%。' : '') + '</div></div>';
  h += '<div class="card"><b style="font-size:14.5px">执行情况</b><div class="small" style="margin-top:4px">安排 ' + m.planned + ' 项 · 完成 ' + m.done + ' 项 · 取消 ' + m.cancelled + ' 项 · 逾期 ' + m.overdue + ' 项 · 临时任务 ' + m.temps + ' 项 · 复盘 ' + m.reviewDays + ' 天 · 学习时间 ' + (m.mins ? Math.round(m.mins / 6) / 10 + ' 小时' : '暂无记录') + '</div></div>';
  h += '<div class="card"><b style="font-size:14.5px">本月成果</b>' + (m.passed.length || m.goalsDone.length ? m.goalsDone.map(g => '<div class="item"><div class="grow t small">🎯 完成目标「' + esc(g.name) + '」</div>' + memBtn('完成目标「' + g.name + '」', g.result || '', dkey(g.doneAt), 'g_' + g.id) + '</div>').join('') + m.passed.map(a => { const o = byId('outcomes', a.outcomeId) || {}; return '<div class="item"><div class="grow"><div class="t small">🏅 ' + esc(o.name || '阶段成果') + ' 验收达标</div><div class="m">' + fmtD(dkey(a.at)) + (a.evidence ? ' · ' + esc(a.evidence) : '') + '</div></div>' + memBtn('「' + (o.name||'阶段成果') + '」验收达标', a.evidence || '', dkey(a.at), 'a_' + a.id) + '</div>'; }).join('') : '<div class="empty">本月还没有验收达标的成果。</div>') + '</div>';
  h += '<div class="card"><b style="font-size:14.5px">下个月的建议</b>' + suggest(m).map(s => '<div class="small">· ' + esc(s) + '</div>').join('') + '</div>';
  return h + reportBox(p, '月总结');
}

/* ---------- 年度报告 ---------- */
function gvYear(off){
  const p = period('year', off), m = metrics(p), r = byId('reports', p.id) || {};
  let h = pager('year', off, p.label);
  h += '<div class="card" style="background:var(--forest);color:#fff"><div class="small" style="opacity:.8">' + p.year + ' 年度成长</div><div style="font-size:15px;line-height:1.9;margin-top:4px">完成任务 <b style="font-size:22px">' + m.doneAll + '</b> 项 · 复习 <b style="font-size:22px">' + m.reviews + '</b> 题<br>新增知识卡片 <b style="font-size:22px">' + m.newCards + '</b> 张 · 复盘 <b style="font-size:22px">' + m.reviewDays + '</b> 天</div></div>';
  h += '<div class="stats" style="margin:6px 0">' + statBox('计划完成率', pctTxt(m.planRate), '') + statBox('复习正确率', pctTxt(m.acc), '') + statBox('测试得分率', pctTxt(m.scoreAcc), m.scores.length ? m.scores.length + ' 次' : '') + '</div>';
  const ms = []; for (let i = 0; i < 12; i++){ const f = p.year + '-' + pad(i+1) + '-01'; ms.push({from: f, to: monthEnd(f)}); }
  const mm = ms.map(x => x.from > today() ? null : metrics(x));
  h += chartCard('学习和执行变化：每月完成率', '', chart(ms.map((x, i) => (i+1) + ''), mm.map(x => x && x.planned ? x.planRate : null), {max: 100, ref: refPlan(), unit: '%'}));
  h += chartCard('每月复习题数', '', chart(ms.map((x, i) => (i+1) + ''), mm.map(x => x ? x.reviews : null)));
  const gd = m.goalsDone, ga = S.goals.filter(g => g.createdAt && inR(dkey(g.createdAt), p));
  h += '<div class="card"><b style="font-size:14.5px">目标完成情况</b><div class="small" style="margin-top:4px">今年新建目标 ' + ga.length + ' 个，完成 ' + gd.length + ' 个，阶段成果达标 ' + m.passed.length + ' 个。</div>' + gd.map(g => '<div class="small">🎯 ' + esc(g.name) + '</div>').join('') + '</div>';
  h += '<div class="card"><b style="font-size:14.5px">年度成长分析</b><div class="small" style="line-height:1.8;margin-top:4px">' + esc(analyze(m, metrics(period('year', off - 1)), '今年')) + '</div>' + (() => { const best = mm.map((x, i) => ({i, x})).filter(o => o.x && o.x.planned).sort((a,b) => b.x.planRate - a.x.planRate)[0]; return best ? '<div class="small" style="margin-top:4px">完成率最高的是 ' + (best.i+1) + ' 月（' + best.x.planRate + '%）。</div>' : ''; })() + '</div>';
  h += '<div class="card"><b style="font-size:14.5px">年度故事</b><div class="small muted">用自己的话写下这一年。</div><textarea class="i" id="ystory" style="margin-top:6px;min-height:110px">' + esc(r.story||'') + '</textarea></div>';
  h += '<div class="card"><b style="font-size:14.5px">写给下一年的自己</b><textarea class="i" id="yletter" style="margin-top:6px;min-height:90px">' + esc(r.letter||'') + '</textarea><div class="btns"><button class="btn primary block" onclick="reportSave(\'' + p.id + '\', {story: $(\'#ystory\').value, letter: $(\'#yletter\').value})">保存</button></div></div>';
  const mem = S.memories.filter(x => (x.date||'').slice(0,4) === String(p.year)).sort((a,b) => a.date.localeCompare(b.date));
  h += '<div class="card"><div class="row"><b class="grow" style="font-size:14.5px">年度记忆收藏夹</b><button class="btn sm" onclick="memAdd(' + p.year + ')">＋ 添加</button></div><div class="small muted">在复盘、月总结的成果旁点 ☆ 也能收藏。</div>' + (mem.length ? mem.map(x => '<div class="item"><div class="grow"><div class="t small">⭐ ' + esc(x.title) + '</div>' + (x.text ? '<div class="m" style="white-space:pre-wrap">' + esc(x.text.length > 120 ? x.text.slice(0, 120) + '…' : x.text) + '</div>' : '') + '<div class="m">' + fmtD(x.date) + '</div></div><button class="mini" onclick="memDel(\'' + x.id + '\')">✕</button></div>').join('') : '<div class="empty">还没有收藏。</div>') + '</div>';
  return h;
}
function memBtn(title, text, date, src){
  const on = S.memories.find(x => x.src === src);
  return '<button class="mini" style="color:' + (on ? 'var(--warn)' : 'var(--muted)') + '" onclick="memToggle(' + esc(JSON.stringify({title, text, date, src})) + ')">' + (on ? '★' : '☆') + '</button>';
}
async function memToggle(o){
  const on = S.memories.find(x => x.src === o.src);
  if (on) return act(async () => { await dbDelete('memories', on.id); S.memories = S.memories.filter(x => x.id !== on.id); }, '已取消收藏');
  act(() => commit([['memories', Object.assign({id: uid('mm'), at: nowISO()}, o)]]), '已收藏到 ' + o.date.slice(0,4) + ' 年度记忆');
}
async function memAdd(year){
  const box = sheet('<h3>添加年度记忆</h3><label class="f">标题</label><input class="i" name="title" placeholder="比如：第一次模拟考过线"><label class="f">日期</label><input class="i" type="date" name="date" value="' + (String(year) === today().slice(0,4) ? today() : year + '-12-31') + '"><label class="f">内容（选填）</label><textarea class="i" name="text"></textarea><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const v = formVals(box); if (!v.title || !v.date) return toast('请填写标题和日期', true); closeSheet(); act(() => commit([['memories', {id: uid('mm'), title: v.title, text: v.text, date: v.date, src: 'manual', at: nowISO()}]]), '已收藏'); };
}
async function memDel(id){ if (!await confirmBox('删除这条记忆？', '只删除收藏，不影响原来的记录。', '删除', true)) return; act(async () => { await dbDelete('memories', id); S.memories = S.memories.filter(x => x.id !== id); }, '已删除'); }

/* ---------- 测试成绩 ---------- */
function gvScores(){
  const list = S.scores.slice().sort((a,b) => b.date.localeCompare(a.date));
  let h = '<div class="btns" style="margin-top:0"><button class="btn primary block" onclick="scoreEdit()">＋ 记录一次测试成绩</button></div>';
  if (!list.length) return h + '<div class="card"><div class="empty">还没有测试成绩。模拟考、练习卷、章节测验都可以记在这里，原始分数会一直保留。</div></div>';
  const ms = buckets('month', 6);
  h += chartCard('月度平均得分率', '参考 ' + refAcc() + '%（你自己的参考标准，不是官方标准）', chart(ms.map(b => b.label), ms.map(b => b.m.scoreAcc), {max: 100, ref: refAcc(), unit: '%', line: true}));
  const groups = {}; list.forEach(s => { const k = s.subjectId || ''; (groups[k] = groups[k] || []).push(s); });
  h += '<div class="card"><b style="font-size:14.5px">按科目</b>' + Object.entries(groups).map(([k, arr]) => { const avg = Math.round(arr.reduce((t, s) => t + s.score / s.total * 100, 0) / arr.length); const last = arr[0]; return '<div class="item"><div class="grow"><div class="t small">' + esc(k ? subjName(k) || '已删除的分类' : '未分科目') + '</div><div class="m">' + arr.length + ' 次 · 平均 ' + avg + '% · 最近 ' + Math.round(last.score / last.total * 100) + '%（' + fmtD(last.date) + '）</div></div><span class="tag ' + (avg >= refAcc() ? '' : 'warn') + '">' + avg + '%</span></div>'; }).join('') + '</div>';
  h += '<div class="group-h">每次成绩</div><div class="card" style="padding:4px 14px">' + list.map(s => { const pc = Math.round(s.score / s.total * 100); return '<div class="item" style="cursor:pointer" onclick="scoreEdit(\'' + s.id + '\')"><div class="grow"><div class="t small">' + esc(s.name) + '</div><div class="m">' + fmtD(s.date) + ' · ' + s.score + ' / ' + s.total + (s.subjectId ? ' · ' + esc(subjName(s.subjectId)) : '') + (s.goalId && byId('goals', s.goalId) ? ' · ' + esc(byId('goals', s.goalId).name) : '') + (s.note ? '<br>' + esc(s.note) : '') + '</div></div><b style="color:' + (pc >= refAcc() ? 'var(--forest)' : 'var(--warn)') + '">' + pc + '%</b></div>'; }).join('') + '</div>';
  return h;
}
function scoreEdit(id){
  const s = id ? byId('scores', id) : {date: today(), total: 100};
  const box = sheet('<h3>' + (id ? '修改成绩' : '记录测试成绩') + '</h3><label class="f">测试名称</label><input class="i" name="name" value="' + esc(s.name||'') + '" placeholder="比如：药理学第三章测验">'
    + '<div class="two"><div><label class="f">得分</label><input class="i" type="number" inputmode="decimal" name="score" value="' + esc(s.score ?? '') + '"></div><div><label class="f">满分</label><input class="i" type="number" inputmode="decimal" name="total" value="' + esc(s.total ?? 100) + '"></div></div>'
    + '<label class="f">日期</label><input class="i" type="date" name="date" value="' + esc(s.date) + '">'
    + '<label class="f">科目分类（选填）</label><select class="i" name="subjectId"><option value="">不选</option>' + S.subjects.map(x => '<option value="' + x.id + '"' + (x.id === s.subjectId ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>'
    + '<label class="f">关联目标（选填）</label><select class="i" name="goalId"><option value="">不关联</option>' + goalOptions(s.goalId, g => g.status !== 'dropped') + '</select>'
    + '<label class="f">备注（选填）</label><input class="i" name="note" value="' + esc(s.note||'') + '">'
    + '<div class="btns">' + (id ? '<button class="btn danger" data-del>删除</button>' : '') + '<button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  const del = $('[data-del]', box); if (del) del.onclick = async () => { if (!await confirmBox('删除这次成绩？', '删除后无法恢复。', '删除', true)) return; closeSheet(); act(async () => { await dbDelete('scores', id); S.scores = S.scores.filter(x => x.id !== id); await commit([ev('score', '删除测试成绩「' + s.name + '」')]); }, '已删除'); };
  $('[data-ok]', box).onclick = () => {
    const v = formVals(box), sc = parseFloat(v.score), tt = parseFloat(v.total);
    if (!v.name) return toast('请填写测试名称', true);
    if (!(tt > 0)) return toast('满分要大于 0', true);
    if (isNaN(sc) || sc < 0 || sc > tt) return toast('得分要在 0 到满分之间', true);
    if (!v.date) return toast('请选择日期', true);
    const o = Object.assign({}, s, {id: s.id || uid('sc'), name: v.name, score: sc, total: tt, date: v.date, subjectId: v.subjectId, goalId: v.goalId, note: v.note, updatedAt: nowISO(), createdAt: s.createdAt || nowISO()});
    closeSheet(); act(() => commit([['scores', o], ev('score', (id ? '修改' : '记录') + '测试成绩「' + v.name + '」' + sc + '/' + tt, {goalId: v.goalId || undefined})]), '已保存');
  };
}
function growthSettings(){
  const box = sheet('<h3>个人参考标准</h3><div class="small muted">这是你给自己定的参考线，不是考试官方标准，随时可以改。</div><label class="f">计划完成率参考（%）</label><input class="i" type="number" name="p" value="' + refPlan() + '"><label class="f">正确率参考（%）</label><input class="i" type="number" name="a" value="' + refAcc() + '"><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { const v = formVals(box), a = +v.p, b = +v.a; if (!(a > 0 && a <= 100 && b > 0 && b <= 100)) return toast('请输入 1 到 100 之间的数字', true); LS.set('refPlan', a); LS.set('refAcc', b); closeSheet(); toast('已保存'); render(); };
}

/* ---------- AI 分析周 / 月总结 ---------- */
function growthAI(pid){
  const kind = pid.split('-')[0], off = (() => { for (let i = 0; i > -600; i--){ if (period(kind, i).id === pid) return i; } return 0; })();
  const p = period(kind, off), m = metrics(p);
  const box = sheet('<h3>让 AI 分析' + p.label + '</h3><div class="small muted">会导出这段时间的统计、每日复盘、遇到的问题和你写的总结。AI 的结果导回来后由你审核，只作参考，不会修改计划。</div><label class="f">补充要求（选填）</label><textarea class="i" name="note" style="min-height:56px"></textarea><div class="btns"><button class="btn primary grow" data-dl>下载 JSON 资料包</button><button class="btn grow" data-cp>复制全部文本</button></div>');
  const build = () => {
    const v = formVals(box), id = uid('collab');
    const data = {period: {kind: {week:'周', month:'月'}[kind], from: p.from, to: p.to}, reference: {plan_rate: refPlan(), accuracy: refAcc()},
      stats: {planned: m.planned, done: m.done, cancelled: m.cancelled, overdue: m.overdue, plan_rate: m.planRate, temp_done: m.temps, reviews: m.reviews, review_accuracy: m.acc, tests: m.scores.map(s => ({name: s.name, date: s.date, score: s.score, total: s.total})), new_cards: m.newCards, study_minutes: m.mins, review_days: m.reviewDays},
      goals: goalLines(p).map(x => ({name: x.g.name, tasks_done: x.done, tasks_total: x.total, progress_from: x.from, progress_to: x.to})),
      daily_reviews: m.notes.map(n => ({date: n.date, text: n.text})), problems: problemsOf(p).map(x => ({date: x.d, text: x.t})), my_summary: (byId('reports', p.id) || {}).text || ''};
    const pack = {app: 'growth-plus', pack_version: 1, collab_id: id, type: 'growth', goal_id: '', created_at: nowISO(), instruction: instructionText('growth', {label: p.label, note: v.note}), output_format: SCHEMA.growth, data};
    return {pack, rec: {id, type: 'growth', goalId: '', reportId: p.id, state: 'waiting', createdAt: pack.created_at, request: v}};
  };
  const save = async (r, how) => { await commit([['collabs', r.rec], ev('ai', '导出 AI 资料包：' + p.label + '总结分析（' + how + '）')]); };
  $('[data-dl]', box).onclick = async () => { const r = build(); closeSheet(); await act(() => save(r, '文件')); download('growth-ai-summary-' + p.id + '.json', JSON.stringify(r.pack, null, 2)); };
  $('[data-cp]', box).onclick = async () => { const r = build(); try { await navigator.clipboard.writeText(JSON.stringify(r.pack, null, 2)); } catch(e){ return toast('复制失败，请改用下载文件', true); } closeSheet(); await act(() => save(r, '复制'), '已复制，粘贴到 AI 对话框即可'); };
}
