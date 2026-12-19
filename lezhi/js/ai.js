/* AI 乐知 —— 外部 AI + JSON：生成提示词 → 用户交给外部 AI → 粘贴返回的 JSON → 校验预览 → 确认导入 */
const AI_TASKS = {
  song_analysis: { name: '歌曲资料分析', desc: '调性、段落结构、难点句子、情感和听歌重点', needSong: true, icon: 'ai' },
  study_plan: { name: '学习方案生成', desc: '按你的情况，把这首歌拆成几步来学', needSong: true, icon: 'course' },
  line_guide: { name: '逐句讲解', desc: '每一句怎么唱、在哪换气、哪个字要注意', needSong: true, icon: 'mic' },
  qa: { name: '唱歌问题解答', desc: '气息、高音、音准、咬字……想问什么都行', needSong: false, icon: 'mic' }
};
const AI_STATUS = { waiting: '等待结果', imported: '已导入', dropped: '已放弃' };

const AIRec = {
  async all() { return (await DB.all('ai')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
  get(id) { return DB.get('ai', id); },
  put(r) { r.updatedAt = nowISO(); return DB.put('ai', r); }
};

/* 句号列表压缩成区间：1,2,3,5 → 1–3、5 */
function fmtLines(ls) {
  const a = [...new Set((ls || []).map(Number).filter(Number.isFinite))].sort((x, y) => x - y), out = [];
  for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j - i >= 2 ? a[i] + '–' + a[j] : j > i ? a[i] + '、' + a[j] : '' + a[i]); i = j; }
  return out.join('、');
}
function numberedLyrics(lyrics) {
  const out = []; let n = 0, para = 1;
  const blocks = (lyrics || '').trim().split(/\n\s*\n/);
  blocks.forEach((b, bi) => {
    const ls = b.split('\n').map(x => x.trim()).filter(Boolean);
    if (!ls.length) return;
    out.push(`【第${para++}段】`);
    ls.forEach(l => out.push(`${++n}. ${l}`));
  });
  return { text: out.join('\n'), count: n };
}

function buildPrompt(task, song, opt) {
  const reqId = opt.reqId;
  const rules = [
    '你是「乐知」唱歌学习 App 的 AI 助手，说话耐心、温和、专业，面向普通唱歌爱好者（可能是 50 岁左右、没有乐理基础的用户），用通俗中文。',
    '只能根据下面提供的资料和公认的常识回答。不要编造歌词、和弦、音符、时间点、调性或速度。',
    '你听不到任何音频，也没有听过用户的演唱，不要假装听过，不要评价用户唱得好不好。',
    '拿不准的内容必须把对应的 "uncertain" 设为 true，或写进 "uncertain" 列表，不要装作确定。',
    '不打分、不排名、不贴标签，不制造压力。涉及嗓子不适、疼痛时，提醒先休息、必要时就医。',
    '只输出一个 JSON 对象，不要任何解释文字，不要 Markdown，不要 ```代码块```。字段名保持英文，内容用中文。JSON 的引号、冒号、逗号一律用英文半角符号；内容里要引用词语请用「」，不要用双引号。',
    `"lezhi"、"v"、"request_id" 三个字段必须原样照抄（request_id = "${reqId}"）。`
  ];
  const ctx = {};
  if (song) {
    ctx.歌曲 = { 歌名: song.title, 歌手: song.artist || '未填', 版本: song.version || '未填', 用户确认的调性: song.key && song.key !== '不确定' ? song.key : '未确认' };
    if (opt.withLyrics && song.lyrics) { const nl = numberedLyrics(song.lyrics); ctx.歌词说明 = `共 ${nl.count} 句，已编号；引用句子时用编号`; ctx.歌词 = nl.text; }
    else ctx.歌词 = '（没有提供歌词。不要自行补写歌词，涉及具体句子时用文字描述位置）';
    if (opt.withLyrics && song.chords) ctx.和弦 = song.chords;
    if (opt.withMine) {
      const d = (song.difficulties || []).filter(x => !x.done).map(x => x.text);
      if (d.length) ctx.用户记录的难点 = d;
      if (opt.notes && opt.notes.length) ctx.用户的笔记 = opt.notes.slice(0, 5);
    }
  }
  const prof = LS.get('profile', {});
  if (opt.withMine && prof.aiBackground) ctx.用户背景 = prof.aiBackground;
  if (opt.extra) ctx.这次的补充要求 = opt.extra;
  if (task === 'qa') ctx.用户的问题 = opt.question;
  if (opt.lesson) ctx.用户正在学的基础课 = { 章节: `第 ${opt.lesson.ch} 章 ${CHAPTERS[opt.lesson.ch - 1]}`, 课程: opt.lesson.title, 学习目标: opt.lesson.goal, 课程要点: opt.lesson.sections.map(([h, p]) => h + '：' + p.replace(/<[^>]+>/g, '')) };
  if (opt.lineNo && song) { const nl = songLines(song); const L = nl[opt.lineNo - 1]; if (L) ctx.问题针对的句子 = `第 ${opt.lineNo} 句：${L.t}` + (nl[opt.lineNo - 2] ? `（上一句：${nl[opt.lineNo - 2].t}）` : '') + (nl[opt.lineNo] ? `（下一句：${nl[opt.lineNo].t}）` : ''); }
  if (task === 'summary' && opt.dataSummary) ctx.学习数据 = opt.dataSummary;

  let goal, schema;
  if (task === 'song_analysis') {
    goal = '请分析这首歌，帮用户在开始学唱前先「听懂」它：基本信息、段落结构、可能难唱的句子和原因、情感表达、听原唱时注意什么。';
    schema = {
      lezhi: 'song_analysis', v: 1, request_id: reqId,
      basic: {
        key: { value: '原唱常见调性，如 E；不知道就写空字符串', uncertain: true },
        tempo: { value: '如 慢板 约 70 拍/分钟', uncertain: true },
        time_signature: { value: '如 4/4', uncertain: true },
        style: '曲风，如 抒情流行',
        vocal_range: { low: '最低音，如 B3', high: '最高音，如 E5', uncertain: true }
      },
      sections: [{ name: '主歌1', line_start: 1, line_end: 4, feature: '这一段的特点，一句话' }],
      difficulties: [{ line: 3, type: '音高/气息/节奏/咬字/情感 选一个', text: '难在哪里', tip: '怎么练，一两句话' }],
      emotion: '整首歌的情感和演唱基调，两三句话',
      listening_tips: ['听原唱时注意的地方'],
      uncertain: ['你不确定的内容，逐条写']
    };
  } else if (task === 'study_plan') {
    goal = '请为用户制定这首歌的学习方案，按「先听懂歌曲 → 逐句学习 → 专项练习 → 完整演唱」的顺序拆成 4～8 个步骤，每步说清练哪几句、怎么练、大约几分钟。节奏要轻松，不催促。';
    schema = {
      lezhi: 'study_plan', v: 1, request_id: reqId,
      summary: '一句话总体建议',
      steps: [{ title: '步骤名称', stage: '听懂/逐句/专项/完整演唱 选一个', lines: [1, 2], how: '具体怎么练，两三句话', minutes: 10 }],
      daily_minutes: 20,
      cautions: ['需要注意的地方，比如保护嗓子'],
      uncertain: ['你不确定的内容']
    };
  } else if (task === 'line_guide') {
    goal = '请逐句讲解这首歌怎么唱：每一句都要有，说清这句怎么唱（气息、力度、情绪、咬字）、在哪里换气、哪个字或词要特别注意，外语或方言词给出发音提示。重复出现的句子可以写「同第 N 句」再补充不同之处。语言简短具体，像老师在旁边提醒。';
    schema = {
      lezhi: 'line_guide', v: 1, request_id: reqId,
      general: '整首歌的演唱要点，两三句话',
      lines: [{ line: 1, how: '这一句怎么唱，一两句话', breath: '在哪里换气，如「句首吸气」「“深”字后偷气」，没有就写空字符串', focus: '要注意的字或词和原因，没有就写空字符串', pronounce: '外语或方言词的发音提示，没有就写空字符串', level: '易/中/难 选一个', uncertain: false }],
      uncertain: ['你不确定的内容，逐条写']
    };
  } else if (task === 'summary') {
    goal = '请根据下面整理的学习数据，总结用户最近的学习情况：做得好的地方、反复出现的重点难点（如换气、高音、节奏）、可以优先练什么，并给出温和的下一步建议。只依据数据，不要猜测没有记录的练习，不打分。';
    schema = {
      lezhi: 'summary', v: 1, request_id: reqId,
      overview: '整体情况，两三句话',
      good: ['做得好的地方'],
      focus: [{ topic: '重点或难点，如 换气', detail: '具体表现和原因', songs: ['相关歌名'] }],
      next_steps: [{ title: '下一步做什么', how: '怎么做', minutes: 10 }],
      knowledge: ['相关的唱歌小知识，如换气方法'],
      uncertain: ['数据不足、你不确定的地方']
    };
  } else {
    goal = '请回答用户的唱歌问题：先直接回答，再给要点和可以马上做的小练习。';
    schema = {
      lezhi: 'qa', v: 1, request_id: reqId,
      question: '照抄用户的问题',
      answer: '直接回答，通俗易懂，3～6 句话',
      key_points: ['要点'],
      exercises: [{ name: '练习名称', how: '怎么做', minutes: 5 }],
      safety: '如果涉及嗓子健康的提醒，没有就写空字符串',
      uncertain: ['你不确定的内容']
    };
  }
  return [
    '【任务】' + goal, '',
    '【规则】', ...rules.map((r, i) => `${i + 1}. ${r}`), '',
    '【资料】', JSON.stringify(ctx, null, 2), '',
    '【请严格按这个 JSON 结构输出，示例里的说明文字要换成真实内容，数组可以有多项】',
    JSON.stringify(schema, null, 2)
  ].join('\n');
}

/* 解析外部 AI 返回 */
/* 宽松解析 AI 回答：兼容聊天软件复制时带来的 Markdown 转义（\[ \] \_ 等）、中文引号、全角标点、不换行空格、
 * 字符串里没转义的引号和换行、末尾多余逗号 */
function repairJSON(t) {
  t = t.replace(/\\([\[\]_*#>+\-.!(){}~`|])/g, '$1');
  let out = '', inStr = false;
  const nextSig = k => { while (k < t.length && /\s/.test(t[k])) k++; return t[k]; };
  for (let k = 0; k < t.length; k++) {
    let c = t[k];
    if (!inStr) {
      if (c === '"' || c === '“' || c === '”' || c === '＂') { inStr = true; out += '"'; continue; }
      if (c === '：') c = ':'; else if (c === '，') c = ','; else if (c === '\u00a0' || c === '\u3000' || c === '\u200b' || c === '\ufeff') c = ' ';
      out += c; continue;
    }
    if (c === '\\') { const d = t[k + 1]; if (d && '"\\/bfnrtu'.includes(d)) { out += c + d; k++; } else out += '\\\\'; continue; }
    if (c === '\n') { out += '\\n'; continue; }
    if (c === '\r' || c === '\t') { out += ' '; continue; }
    if (c === '"' || c === '”' || c === '＂') {
      const n = nextSig(k + 1);
      if (n === undefined || n === ',' || n === ':' || n === '}' || n === ']' || n === '，' || n === '：') { inStr = false; out += '"'; }
      else out += c === '"' || c === '＂' ? '\\"' : c;
      continue;
    }
    out += c;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}
function parseAIJSON(raw) {
  let t = (raw || '').trim();
  if (!t) throw new Error('还没有粘贴内容');
  t = t.replace(/```[a-zA-Z]*/g, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('没有找到 JSON 内容。请确认复制的是 AI 的完整回答');
  t = t.slice(a, b + 1);
  let obj;
  try { obj = JSON.parse(t); } catch (e) {
    try { obj = JSON.parse(repairJSON(t)); }
    catch (e2) {
      const open = (t.match(/[{[]/g) || []).length, close = (t.match(/[}\]]/g) || []).length;
      throw new Error(open > close ? '内容不完整，像是少复制了结尾。请用 AI 回答下方的「复制」按钮复制全部，或让 AI「只输出完整的 JSON」再试' : '有些格式乐知没能读懂。可以让 AI「只输出一个标准 JSON，不要 Markdown」再试');
    }
  }
  if (!obj || typeof obj !== 'object') throw new Error('内容不是 JSON 对象');
  if (!AI_TASKS[obj.lezhi] && obj.lezhi !== 'lyrics' && obj.lezhi !== 'chords') throw new Error('这不是乐知需要的结果（缺少 lezhi 字段）');
  return obj;
}
const arr = x => Array.isArray(x) ? x : [];
const str = x => (x == null ? '' : typeof x === 'object' ? (x.value != null ? String(x.value) : '') : String(x)).trim();
const unc = x => !!(x && typeof x === 'object' && x.uncertain);

/* ---------- AI 乐知主页 ---------- */
async function renderAI(v) {
  const recs = await AIRec.all();
  const songs = await Songs.all();
  const titleOf = id => (songs.find(s => s.id === id) || {}).title;
  v.innerHTML = `
    <div class="hello"><h1>AI 乐知</h1><p>乐知整理好资料和提示词，你交给常用的 AI（豆包、DeepSeek、Kimi、ChatGPT 等），再把它的回答粘贴回来。</p></div>
    <div class="list">${Object.entries(AI_TASKS).map(([k, t]) => `
      <a class="row" href="#/ai-new/${k}" style="min-height:84px"><span class="ic olive" style="flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center">${ICON[t.icon].replace('<svg', '<svg style="width:26px;height:26px;fill:none;stroke:var(--olive-d);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"')}</span>
      <div class="grow"><div class="t">${t.name}</div><div class="d" style="white-space:normal">${t.desc}</div></div><span class="chev">›</span></a>`).join('')}</div>
    <a class="btn btn-soft btn-block" href="#/ai-import" style="margin-top:14px">粘贴 AI 返回的结果</a>

    <div class="sec-title"><h2>使用步骤</h2></div>
    <div class="card" style="font-size:.95rem;line-height:1.8">
      1. 选一个任务，乐知生成提示词<br>2. 点「复制提示词」，打开你常用的 AI，粘贴发送<br>3. 等 AI 回答完，全选复制它的回答<br>4. 回到乐知，点「粘贴结果」，检查后确认导入
      <p class="note">乐知不会自动联网调用 AI，你的资料只在你自己复制时才会发出去。</p>
    </div>

    <div class="sec-title"><h2>记录</h2></div>
    <section>${recs.length ? `<div class="list">${recs.map(r => `
      <a class="row" href="#/ai-rec/${r.id}"><div class="grow"><div class="t">${AI_TASKS[r.task].name}${r.songId && titleOf(r.songId) ? ' ·《' + esc(titleOf(r.songId)) + '》' : ''}</div>
      <div class="d">${r.task === 'qa' && r.question ? esc(r.question.slice(0, 24)) + ' · ' : ''}${fmtWhen(r.createdAt)}</div></div>
      <span class="chip ${r.status === 'imported' ? 'practiced' : r.status === 'waiting' ? 'practicing' : ''}">${AI_STATUS[r.status]}</span></a>`).join('')}</div>` : '<div class="empty"><b>还没有记录</b>生成的提示词和导入的结果都会保存在这里。</div>'}</section>`;
}

/* ---------- 新建任务：选歌 → 选项 → 生成提示词 ---------- */
async function renderAINew(v) {
  const { id: task, q } = parseHash();
  const T = AI_TASKS[task]; if (!T) { location.replace('#/ai'); return; }
  const songs = (await Songs.all()).sort((a, b) => (b.lastOpenAt || b.updatedAt || '').localeCompare(a.lastOpenAt || a.updatedAt || ''));
  const pre = q.get('song') || (songs[0] && songs[0].id) || '';
  const lineNo = +q.get('line') || 0, lineSong = lineNo ? songs.find(x => x.id === pre) : null;
  const lesson = q.get('lesson') && typeof LESSONS !== 'undefined' ? LESSONS.find(x => x.id === q.get('lesson')) : null;
  if (T.needSong && !songs.length) {
    v.innerHTML = `<div class="hello"><h1>${T.name}</h1></div><div class="empty"><b>先添加一首歌</b>这个任务需要一首歌的资料。</div><a class="btn btn-primary btn-block" href="#/song-edit/new" style="margin-top:14px">添加歌曲</a>`; return;
  }
  v.innerHTML = `
    <div class="hello"><h1>${T.name}</h1><p>${T.desc}</p></div>
    ${task === 'summary' ? `<div class="field"><label>总结的时间范围</label><select id="aDays"><option value="7">最近 7 天</option><option value="30" selected>最近 30 天</option><option value="90">最近 90 天</option><option value="0">全部</option></select><p class="note">不选歌曲就总结全部歌曲；选了就只总结那一首。</p></div>` : ''}
    ${task === 'qa' && lesson ? `<div class="card" style="background:var(--champagne-2);margin-bottom:12px"><div class="muted">关于基础课</div><b>第 ${lesson.ch} 章 · ${esc(lesson.title)}</b></div>` : ''}
    ${task === 'qa' && lineNo && lineSong ? `<div class="card" style="background:var(--champagne-2);margin-bottom:12px"><div class="muted">针对《${esc(lineSong.title)}》第 ${lineNo} 句</div><b>${esc((songLines(lineSong)[lineNo - 1] || {}).t || '')}</b></div>` : ''}
    ${task === 'qa' ? `<div class="field"><label>你的问题 <span class="req">*</span></label><textarea id="aQ" style="min-height:110px" placeholder="${lineNo ? '例如：这句的高音总是上不去，怎么唱更轻松？' : '例如：唱高音时嗓子发紧怎么办？'}"></textarea></div>` : ''}
    <div class="field"><label>${T.needSong ? '选择歌曲 <span class="req">*</span>' : '关联歌曲<small>选填，问题和某首歌有关时选</small>'}</label>
      <select id="aSong">${T.needSong ? '' : '<option value="">不关联歌曲</option>'}${songs.map(s => `<option value="${s.id}" ${s.id === pre && (T.needSong || q.get('song')) && !lesson ? 'selected' : ''}>${esc(s.title)}${s.artist ? ' - ' + esc(s.artist) : ''}</option>`).join('')}</select>
      <div id="songHint" class="note"></div></div>
    <div class="card" style="padding:6px 16px;margin-bottom:16px">
      <label class="item" style="align-items:center"><input type="checkbox" id="aLyr" checked style="width:24px;height:24px;accent-color:var(--olive)"><div class="grow">带上歌词和和弦<span class="when">AI 才能指出具体哪一句</span></div></label>
      <label class="item" style="align-items:center"><input type="checkbox" id="aMine" checked style="width:24px;height:24px;accent-color:var(--olive)"><div class="grow">带上我的难点、笔记和背景<span class="when">建议会更贴合你</span></div></label>
    </div>
    <div class="field"><label>我的背景<small>选填，保存后每次都会带上</small></label><textarea id="aBg" style="min-height:80px" placeholder="例如：唱歌业余爱好，高音容易破，平时声音偏低">${esc(LS.get('profile', {}).aiBackground || '')}</textarea></div>
    <div class="field"><label>这次的补充要求<small>选填</small></label><textarea id="aExtra" style="min-height:80px" placeholder="${task === 'study_plan' ? '例如：每天只有 15 分钟，想两周学会' : '例如：重点讲副歌'}"></textarea></div>
    <button class="btn btn-primary btn-block" id="genBtn">生成提示词</button>`;
  const $ = x => document.getElementById(x);
  const hint = async () => {
    const s = songs.find(x => x.id === $('aSong').value);
    $('songHint').textContent = !s ? '' : (s.lyrics ? `已有歌词（${numberedLyrics(s.lyrics).count} 句）` : '这首歌还没有歌词，AI 不会编写歌词，分析会比较笼统') + (s.chords ? '，已有和弦' : '');
  };
  $('aSong').onchange = hint; hint();
  $('genBtn').onclick = async () => {
    const songId = $('aSong').value;
    if (T.needSong && !songId) { toast('请选择歌曲'); return; }
    const question = task === 'qa' ? $('aQ').value.trim() : '';
    if (task === 'qa' && !question) { toast('请先写下你的问题'); $('aQ').focus(); return; }
    const p = LS.get('profile', {}); p.aiBackground = $('aBg').value.trim(); LS.set('profile', p);
    const song = songId ? await Songs.get(songId) : null;
    const notes = song ? (await DB.all('notes')).filter(n => n.songId === song.id && !n.deleted).map(n => n.text) : [];
    const dataSummary = task === 'summary' ? await buildDataSummary(songId, $('aDays') ? +$('aDays').value : 30) : null;
    const reqId = 'LZ' + Date.now().toString(36).toUpperCase();
    if (task === 'line_guide' && !(song && song.lyrics && song.lyrics.trim())) { toast('这首歌还没有歌词，先补歌词才能逐句讲解'); return; }
    const ln = lineSong && song && song.id === lineSong.id ? lineNo : 0;
    const prompt = buildPrompt(task, song, { reqId, withLyrics: task === 'line_guide' || $('aLyr').checked, withMine: $('aMine').checked, extra: $('aExtra').value.trim(), question, notes, dataSummary, lineNo: ln, lesson });
    await AIRec.put({ id: reqId, task, songId: songId || null, question, lineNo: ln || null, lessonId: lesson ? lesson.id : null, prompt, status: 'waiting', createdAt: nowISO() });
    location.replace('#/ai-rec/' + reqId + '?new=1');
  };
}

/* ---------- 记录详情：复制提示词 / 粘贴结果 / 查看已导入 ---------- */
async function renderAIRec(v) {
  const { id, q } = parseHash();
  const r = await AIRec.get(id);
  if (!r) { v.innerHTML = '<div class="empty"><b>找不到这条记录</b></div>'; return; }
  const song = r.songId ? await Songs.get(r.songId) : null;
  const T = AI_TASKS[r.task];
  v.innerHTML = `
    <div class="hello"><h1>${T.name}</h1><p>${song ? '《' + esc(song.title) + '》 · ' : ''}${fmtWhen(r.createdAt)} · <span class="chip ${r.status === 'imported' ? 'practiced' : 'practicing'}">${AI_STATUS[r.status]}</span></p></div>
    ${r.status === 'imported' ? `<section id="resultBox"></section>` : `
    <div class="card">
      <h3 class="ct">第 1 步 · 复制提示词</h3>
      <p class="muted" style="margin:0 0 12px">复制后打开豆包、DeepSeek、Kimi 或 ChatGPT，粘贴发送。</p>
      <button class="btn btn-primary btn-block" id="copyP">复制提示词</button>
      <details style="margin-top:12px"><summary class="muted" style="min-height:40px;display:flex;align-items:center">看看提示词内容</summary><textarea readonly style="width:100%;min-height:220px;border:1px solid var(--line);border-radius:12px;padding:10px;font-size:.82rem;margin-top:6px">${esc(r.prompt)}</textarea></details>
    </div>
    <div class="card">
      <h3 class="ct">第 2 步 · 粘贴 AI 的回答</h3>
      <textarea id="paste" style="width:100%;min-height:150px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;font-size:.95rem" placeholder="把 AI 的完整回答粘贴到这里"></textarea>
      <div class="btn-row"><button class="btn btn-ghost" id="pasteBtn">从剪贴板粘贴</button><button class="btn btn-primary" id="checkBtn">检查结果</button></div>
    </div>
    <section id="previewBox"></section>`}
    <div class="btn-row" style="margin-top:18px">${r.status === 'imported' ? `<button class="btn btn-ghost" id="copyP">再复制一次提示词</button>` : `<button class="btn btn-ghost" id="dropBtn">${r.status === 'dropped' ? '恢复' : '放弃这次'}</button>`}<button class="btn btn-danger" id="delRec">删除记录</button></div>`;
  const $ = x => document.getElementById(x);
  $('copyP').onclick = async () => { try { await navigator.clipboard.writeText(r.prompt); toast('提示词已复制，去 AI 那里粘贴吧'); } catch (e) { sheetText('提示词', r.prompt); } };
  $('delRec').onclick = async () => { if (!confirm('删除这条记录？已导入到歌曲里的内容不受影响。')) return; await DB.del('ai', r.id); toast('已删除'); location.replace('#/ai'); };
  if ($('dropBtn')) $('dropBtn').onclick = async () => { r.status = r.status === 'dropped' ? 'waiting' : 'dropped'; await AIRec.put(r); route(); };
  if (r.status === 'imported') { showResult($('resultBox'), r, song); return; }
  if (q.get('new')) setTimeout(() => toast('提示词已生成，点「复制提示词」'), 300);
  $('pasteBtn').onclick = async () => { try { $('paste').value = await navigator.clipboard.readText(); } catch (e) { toast('无法读取剪贴板，请长按输入框手动粘贴'); } };
  $('checkBtn').onclick = () => {
    let obj; try { obj = parseAIJSON($('paste').value); } catch (e) { $('previewBox').innerHTML = `<div class="card" style="border-color:#F0C9C4"><b style="color:var(--danger)">没能读懂这段内容</b><p class="muted" style="margin:6px 0 0">${esc(e.message)}</p></div>`; return; }
    if (obj.lezhi !== r.task) { $('previewBox').innerHTML = `<div class="card"><b style="color:var(--danger)">任务类型不一致</b><p class="muted">这是「${AI_TASKS[obj.lezhi].name}」的结果，但这条记录是「${T.name}」。请到 AI 乐知首页用「粘贴 AI 返回的结果」导入。</p></div>`; return; }
    if (obj.request_id && obj.request_id !== r.id) toast('编号和这条记录不一样，请确认是不是这次的回答');
    previewAndImport($('previewBox'), r, song, obj);
  };
}

/* 预览与确认导入 */
function previewAndImport(box, r, song, obj) {
  const nLines = song && song.lyrics ? numberedLyrics(song.lyrics).count : 0;
  const lineOk = n => Number.isInteger(+n) && +n >= 1 && (!nLines || +n <= nLines);
  const uncList = arr(obj.uncertain).map(str).filter(Boolean);
  const warn = [];
  let html = '';
  if (r.task === 'song_analysis') {
    const b = obj.basic || {};
    const keyVal = str(b.key), userKey = song && song.key && song.key !== '不确定' ? song.key : '';
    const secs = arr(obj.sections).filter(s => str(s.name));
    const badSec = secs.filter(s => !lineOk(s.line_start) || !lineOk(s.line_end) || +s.line_end < +s.line_start);
    if (badSec.length) warn.push(`${badSec.length} 个段落的句子编号不在歌词范围内，已跳过`);
    const okSecs = secs.filter(s => !badSec.includes(s));
    const diffs = arr(obj.difficulties).filter(d => str(d.text));
    const breaths = arr(obj.breathing).filter(d => lineOk(d.line) && str(d.position));
    if (arr(obj.breathing).length > breaths.length) warn.push((arr(obj.breathing).length - breaths.length) + ' 个换气点的句子编号不对，已跳过');
    obj._breaths = breaths;
    html = `<div class="card"><h3 class="ct">基本信息</h3>
      ${[['调性', b.key], ['速度', b.tempo], ['拍号', b.time_signature], ['音域', b.vocal_range ? { value: [str(b.vocal_range.low), str(b.vocal_range.high)].filter(Boolean).join(' ～ '), uncertain: b.vocal_range.uncertain } : null]].filter(x => str(x[1])).map(x => `<div class="item"><div class="grow"><b>${x[0]}</b>：${esc(str(x[1]))} ${unc(x[1]) ? '<span class="chip" style="background:#FBF1DC;color:#A0722C">不确定</span>' : ''}</div></div>`).join('') || '<div class="muted">AI 没有给出</div>'}
      ${str(b.style) ? `<div class="item"><div class="grow"><b>曲风</b>：${esc(str(b.style))}</div></div>` : ''}
      ${keyVal ? `<label class="item" style="align-items:center"><input type="checkbox" data-imp="key" ${userKey ? '' : 'checked'} style="width:24px;height:24px;accent-color:var(--olive)"><div class="grow">${userKey ? `你已确认调性是 ${esc(userKey)}，勾选才会改成 ${esc(keyVal)}` : `把歌曲调性设为 ${esc(keyVal)}`}${unc(b.key) ? '（AI 不确定，建议核对）' : ''}</div></label>` : ''}
    </div>
    ${okSecs.length ? `<div class="card"><h3 class="ct">段落结构 <label style="font-size:.85rem;font-weight:400"><input type="checkbox" data-imp="sections" ${song && song.sections && song.sections.length ? '' : 'checked'} style="accent-color:var(--olive)"> 导入</label></h3>${song && song.sections && song.sections.length ? '<p class="note" style="margin:0 0 6px">这首歌已有段落划分，勾选才会替换</p>' : ''}${okSecs.map(s => `<div class="item"><div class="grow"><b>${esc(str(s.name))}</b> · 第 ${+s.line_start}–${+s.line_end} 句<span class="when">${esc(str(s.feature))}</span></div></div>`).join('')}</div>` : ''}
    ${arr(obj.key_points).length ? `<div class="card"><h3 class="ct">学唱重点</h3>${arr(obj.key_points).map(t => `<div class="item"><div class="grow">· ${esc(str(t))}</div></div>`).join('')}</div>` : ''}
    ${breaths.length ? `<div class="card"><h3 class="ct">换气点 <label style="font-size:.85rem;font-weight:400"><input type="checkbox" data-imp="breaths" checked style="accent-color:var(--olive)"> 导入</label></h3>${breaths.map(d => `<div class="item"><div class="grow"><b>第 ${+d.line} 句</b> ${esc(str(d.position))} ${str(d.way) ? `<span class="chip">${esc(str(d.way))}</span>` : ''}${unc(d) ? ' <span class="chip" style="background:#FBF1DC;color:#A0722C">不确定</span>' : ''}<span class="when">${esc(str(d.tip))}</span></div></div>`).join('')}${arr(obj.breathing_knowledge).map(t => `<p class="note">提示：${esc(str(t))}</p>`).join('')}</div>` : ''}
    ${diffs.length ? `<div class="card"><h3 class="ct">可能的难点 <span class="muted">勾选的加入难点清单</span></h3>${diffs.map((d, i) => `<label class="item"><input type="checkbox" data-diff="${i}" checked style="width:24px;height:24px;accent-color:var(--olive);margin-top:2px"><div class="grow">${lineOk(d.line) ? `<b>第 ${+d.line} 句</b> ` : ''}${str(d.type) ? `<span class="chip">${esc(str(d.type))}</span> ` : ''}${esc(str(d.text))}<span class="when">${esc(str(d.tip))}</span></div></label>`).join('')}</div>` : ''}
    ${str(obj.emotion) || arr(obj.listening_tips).length ? `<div class="card"><h3 class="ct">情感与听歌重点</h3>${str(obj.emotion) ? `<p style="margin:0 0 8px">${esc(str(obj.emotion))}</p>` : ''}${arr(obj.listening_tips).map(t => `<div class="item"><div class="grow">· ${esc(str(t))}</div></div>`).join('')}</div>` : ''}`;
    obj._okSecs = okSecs; obj._diffs = diffs;
  } else if (r.task === 'study_plan') {
    const steps = arr(obj.steps).filter(s => str(s.title));
    if (!steps.length) warn.push('没有找到学习步骤');
    html = `<div class="card"><h3 class="ct">学习方案</h3>${str(obj.summary) ? `<p style="margin:0 0 8px">${esc(str(obj.summary))}</p>` : ''}${obj.daily_minutes ? `<p class="muted" style="margin:0 0 6px">建议每天约 ${+obj.daily_minutes || esc(str(obj.daily_minutes))} 分钟</p>` : ''}
      ${steps.map((s, i) => `<div class="item"><span class="chip practicing" style="flex:none">${i + 1}</span><div class="grow"><b>${esc(str(s.title))}</b>${str(s.stage) ? ` <span class="chip">${esc(str(s.stage))}</span>` : ''}<span class="when">${arr(s.lines).filter(lineOk).length ? '第 ' + fmtLines(arr(s.lines).filter(lineOk)) + ' 句 · ' : ''}${s.minutes ? (+s.minutes || '') + ' 分钟 · ' : ''}${esc(str(s.how))}</span></div></div>`).join('')}
      ${arr(obj.cautions).map(c => `<p class="note">⚠ ${esc(str(c))}</p>`).join('')}</div>
      ${song && song.aiPlan ? '<p class="note">导入后会替换这首歌原来的学习方案。</p>' : ''}`;
    obj._steps = steps;
  } else if (r.task === 'line_guide') {
    const all = arr(obj.lines).filter(x => str(x.how));
    const ok = all.filter(x => lineOk(x.line));
    if (all.length > ok.length) warn.push((all.length - ok.length) + ' 句的编号不在歌词范围内，已跳过');
    if (nLines && ok.length < nLines) warn.push(`歌词共 ${nLines} 句，AI 讲解了 ${ok.length} 句；没讲到的句子可以之后单独问 AI`);
    if (!ok.length) warn.push('没有找到逐句讲解');
    const nl = song ? songLines(song) : [];
    html = `<div class="card"><h3 class="ct">逐句讲解 <span class="muted">${ok.length} 句</span></h3>${str(obj.general) ? `<p style="margin:0 0 8px">${esc(str(obj.general))}</p>` : ''}
      ${ok.map(x => `<div class="item"><span class="chip practicing" style="flex:none">${+x.line}</span><div class="grow">${nl[+x.line - 1] ? `<b>${esc(nl[+x.line - 1].t)}</b>` : ''}${str(x.level) ? ` <span class="chip">${esc(str(x.level))}</span>` : ''}${unc(x) ? ' <span class="chip" style="background:#FBF1DC;color:#A0722C">不确定</span>' : ''}<span class="when" style="color:var(--ink-2)">${esc(str(x.how))}</span>${str(x.breath) ? `<span class="when">换气：${esc(str(x.breath))}</span>` : ''}${str(x.focus) ? `<span class="when">注意：${esc(str(x.focus))}</span>` : ''}${str(x.pronounce) ? `<span class="when">发音：${esc(str(x.pronounce))}</span>` : ''}</div></div>`).join('')}</div>
      ${song && song.lineGuide ? '<p class="note">导入后会替换这首歌原来的逐句讲解。</p>' : ''}`;
    obj._lg = ok;
  } else if (r.task === 'summary') {
    html = summaryHTML(obj);
    if (!str(obj.overview)) warn.push('AI 没有给出总结内容');
  } else {
    html = `<div class="card"><h3 class="ct">${esc(str(obj.question) || r.question)}</h3><p style="margin:0 0 10px;white-space:pre-wrap">${esc(str(obj.answer))}</p>
      ${arr(obj.key_points).map(k => `<div class="item"><div class="grow">· ${esc(str(k))}</div></div>`).join('')}
      ${arr(obj.exercises).length ? `<h3 class="ct" style="margin-top:12px">小练习</h3>${arr(obj.exercises).map(e => `<div class="item"><div class="grow"><b>${esc(str(e.name))}</b>${e.minutes ? ' · ' + (+e.minutes || '') + ' 分钟' : ''}<span class="when">${esc(str(e.how))}</span></div></div>`).join('')}` : ''}
      ${str(obj.safety) ? `<p class="note">⚠ ${esc(str(obj.safety))}</p>` : ''}</div>
      ${song ? `<label class="card" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="qaNote" ${r.lineNo ? 'checked' : ''} style="width:24px;height:24px;accent-color:var(--olive)">${r.lineNo ? `同时存为第 ${r.lineNo} 句的笔记` : `同时存为《${esc(song.title)}》的歌曲笔记`}</label>` : ''}`;
    if (!str(obj.answer)) warn.push('AI 没有给出回答内容');
  }
  box.innerHTML = `${warn.length ? `<div class="card" style="background:#FFF8EA;border-color:#F2DDB0">${warn.map(w => `<div>⚠ ${esc(w)}</div>`).join('')}</div>` : ''}
    ${html}
    ${uncList.length ? `<div class="card" style="background:#FBFAFE"><h3 class="ct">AI 不确定的内容</h3>${uncList.map(u => `<div class="item"><div class="grow">? ${esc(u)}</div></div>`).join('')}</div>` : ''}
    <button class="btn btn-primary btn-block" id="doImport" style="margin-top:14px">确认导入</button>
    <p class="note" style="text-align:center">导入的都是建议，之后可以修改、暂不采用或不再推荐。</p>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('doImport').onclick = async () => {
    const at = nowISO();
    if (r.task === 'song_analysis' && song) {
      const s = await Songs.get(song.id);
      const b = obj.basic || {};
      if (box.querySelector('[data-imp=key]')?.checked) { const hit = matchKey(str(b.key)); if (hit) s.key = hit; else toast('调性「' + str(b.key) + '」无法识别，未修改'); }
      if (box.querySelector('[data-imp=sections]')?.checked) s.sections = obj._okSecs.map(x => ({ name: str(x.name), start: +x.line_start, end: +x.line_end, feature: str(x.feature), source: 'ai' }));
      s.difficulties = s.difficulties || [];
      box.querySelectorAll('[data-diff]').forEach(cb => { if (!cb.checked) return; const d = obj._diffs[+cb.dataset.diff]; s.difficulties.push({ id: uid('d'), text: (lineOk(d.line) ? '第' + (+d.line) + '句：' : '') + str(d.text), tip: str(d.tip), line: lineOk(d.line) ? +d.line : null, source: 'ai', done: false, createdAt: at }); });
      if (box.querySelector('[data-imp=breaths]')?.checked) s.breaths = obj._breaths.map(d => ({ line: +d.line, position: str(d.position), way: str(d.way), tip: str(d.tip), uncertain: unc(d), source: 'ai' }));
      s.aiAnalysis = { keyPoints: arr(obj.key_points).map(str).filter(Boolean), breathKnowledge: arr(obj.breathing_knowledge).map(str).filter(Boolean), basic: { key: str(b.key), tempo: str(b.tempo), time_signature: str(b.time_signature), style: str(b.style), range: b.vocal_range ? [str(b.vocal_range.low), str(b.vocal_range.high)].filter(Boolean).join(' ～ ') : '' }, emotion: str(obj.emotion), tips: arr(obj.listening_tips).map(str).filter(Boolean), uncertain: uncList, reqId: r.id, at };
      await Songs.save(s);
    } else if (r.task === 'study_plan' && song) {
      const s = await Songs.get(song.id);
      s.aiPlan = { summary: str(obj.summary), daily: +obj.daily_minutes || null, cautions: arr(obj.cautions).map(str).filter(Boolean), steps: obj._steps.map(x => ({ id: uid('st'), title: str(x.title), stage: str(x.stage), lines: arr(x.lines).filter(lineOk).map(Number), how: str(x.how), minutes: +x.minutes || null, state: 'new' })), reqId: r.id, at };
      await Songs.save(s);
    } else if (r.task === 'line_guide' && song) {
      const s = await Songs.get(song.id);
      const items = {}; obj._lg.forEach(x => { items[+x.line] = { how: str(x.how), breath: str(x.breath), focus: str(x.focus), pronounce: str(x.pronounce), level: str(x.level), uncertain: unc(x) }; });
      s.lineGuide = { sig: linesSig(songLines(s)), general: str(obj.general), items, uncertain: uncList, reqId: r.id, at };
      await Songs.save(s);
    } else if (r.task === 'qa') {
      if (song && document.getElementById('qaNote')?.checked) await DB.put('notes', { id: uid('note'), songId: song.id, lineIdx: r.lineNo ? r.lineNo - 1 : undefined, lineText: r.lineNo && songLines(song)[r.lineNo - 1] ? songLines(song)[r.lineNo - 1].t : undefined, text: '【问】' + (str(obj.question) || r.question) + '\n【答】' + str(obj.answer) + (arr(obj.key_points).length ? '\n' + arr(obj.key_points).map(x => '· ' + str(x)).join('\n') : ''), source: 'ai', createdAt: at, updatedAt: at });
    }
    r.result = obj; delete r.result._okSecs; delete r.result._diffs; delete r.result._steps; delete r.result._breaths; delete r.result._lg;
    r.status = 'imported'; r.importedAt = at; await AIRec.put(r);
    toast('已导入');
    location.replace(song && r.task === 'line_guide' ? '#/learn/' + encodeURIComponent(song.id) + '?tab=line' : song && r.lineNo ? '#/learn/' + encodeURIComponent(song.id) + '?tab=line&line=' + (r.lineNo - 1) : song && (r.task === 'song_analysis' || r.task === 'study_plan') ? '#/song/' + encodeURIComponent(song.id) : '#/ai-rec/' + r.id);
  };
}

function showResult(box, r, song) {
  const o = r.result || {};
  if (r.task === 'summary') { box.innerHTML = summaryHTML(o); return; }
  if (r.task === 'qa') {
    box.innerHTML = `<div class="card"><h3 class="ct">${esc(str(o.question) || r.question)}</h3><p style="margin:0 0 10px;white-space:pre-wrap">${esc(str(o.answer))}</p>
      ${arr(o.key_points).map(k => `<div class="item"><div class="grow">· ${esc(str(k))}</div></div>`).join('')}
      ${arr(o.exercises).length ? `<h3 class="ct" style="margin-top:12px">小练习</h3>${arr(o.exercises).map(e => `<div class="item"><div class="grow"><b>${esc(str(e.name))}</b>${e.minutes ? ' · ' + (+e.minutes || '') + ' 分钟' : ''}<span class="when">${esc(str(e.how))}</span></div></div>`).join('')}` : ''}
      ${str(o.safety) ? `<p class="note">⚠ ${esc(str(o.safety))}</p>` : ''}
      ${arr(o.uncertain).length ? `<p class="note">AI 不确定：${arr(o.uncertain).map(x => esc(str(x))).join('；')}</p>` : ''}</div>`;
  } else {
    box.innerHTML = `<div class="card"><b>已导入${song ? '到《' + esc(song.title) + '》' : ''}</b><p class="muted" style="margin:6px 0 12px">${fmtWhen(r.importedAt)} 导入。可以在歌曲详情里查看和调整。</p>${song ? `<a class="btn btn-primary btn-block" href="${r.task === 'line_guide' ? '#/learn/' + encodeURIComponent(song.id) + '?tab=line' : '#/song/' + encodeURIComponent(song.id)}">${r.task === 'line_guide' ? '去逐句学习' : '打开歌曲'}</a>` : '<p class="muted">这首歌已删除</p>'}</div>`;
  }
}

/* ---------- 全局导入：自动按编号找到对应记录 ---------- */
async function renderAIImport(v) {
  v.innerHTML = `<div class="hello"><h1>粘贴 AI 返回的结果</h1><p>乐知会按结果里的编号，自动找到对应的那次提问。</p></div>
    <textarea id="paste" style="width:100%;min-height:200px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;font-size:.95rem" placeholder="把 AI 的完整回答粘贴到这里"></textarea>
    <div class="btn-row"><button class="btn btn-ghost" id="pasteBtn">从剪贴板粘贴</button><button class="btn btn-primary" id="checkBtn">检查结果</button></div>
    <section id="msg" style="margin-top:12px"></section>`;
  const $ = x => document.getElementById(x);
  $('pasteBtn').onclick = async () => { try { $('paste').value = await navigator.clipboard.readText(); } catch (e) { toast('无法读取剪贴板，请长按输入框手动粘贴'); } };
  $('checkBtn').onclick = async () => {
    let obj; try { obj = parseAIJSON($('paste').value); } catch (e) { $('msg').innerHTML = `<div class="card"><b style="color:var(--danger)">没能读懂这段内容</b><p class="muted" style="margin:6px 0 0">${esc(e.message)}</p></div>`; return; }
    if (obj.lezhi === 'lyrics' || obj.lezhi === 'chords') { const w = obj.lezhi === 'lyrics' ? '歌词' : '和弦'; $('msg').innerHTML = `<div class="card"><b>这是${w}结果</b><p class="muted" style="margin:6px 0 0">请到歌曲的「编辑」页，在${w}下面点「粘贴 AI 整理的${w}」导入。</p></div>`; return; }
    const r = obj.request_id ? await AIRec.get(String(obj.request_id)) : null;
    if (!r) { $('msg').innerHTML = `<div class="card"><b style="color:var(--danger)">找不到对应的提问</b><p class="muted" style="margin:6px 0 0">结果里的编号「${esc(str(obj.request_id) || '无')}」在记录里没有。可能那条记录被删了，或者 AI 改了编号。请到对应的记录里粘贴，或重新生成提示词。</p></div>`; return; }
    if (r.status === 'imported') { $('msg').innerHTML = `<div class="card"><b>这次的结果已经导入过了</b><a class="btn btn-ghost btn-block" style="margin-top:10px" href="#/ai-rec/${r.id}">查看记录</a></div>`; return; }
    if (r.task !== obj.lezhi) { $('msg').innerHTML = `<div class="card"><b style="color:var(--danger)">任务类型和记录不一致</b></div>`; return; }
    const song = r.songId ? await Songs.get(r.songId) : null;
    previewAndImport($('msg'), r, song, obj);
  };
}

/* ---------- 歌曲详情里的 AI 卡片（分析 + 学习方案，可修改 / 暂不采用 / 不再推荐） ---------- */
function aiCardsHTML(s) {
  let h = '';
  const a = s.aiAnalysis;
  if (a) {
    const b = a.basic || {};
    h += `<div class="card"><h3 class="ct">歌曲分析 <span class="chip">AI 建议</span></h3>
      ${[['调性', b.key], ['速度', b.tempo], ['拍号', b.time_signature], ['曲风', b.style], ['音域', b.range]].filter(x => x[1]).map(x => `<span class="chip" style="margin:0 6px 6px 0">${x[0]} ${esc(x[1])}</span>`).join('')}
      ${(s.sections || []).length ? `<div style="margin-top:6px">${s.sections.map(x => `<div class="item"><div class="grow"><b>${esc(x.name)}</b> · 第 ${x.start}–${x.end} 句${x.feature ? `<span class="when">${esc(x.feature)}</span>` : ''}</div></div>`).join('')}</div>` : ''}
      ${(a.keyPoints || []).length ? `<h3 class="ct" style="margin-top:12px">学唱重点</h3>${a.keyPoints.map(t => `<div class="item"><div class="grow">· ${esc(t)}</div></div>`).join('')}` : ''}
      ${(s.breaths || []).length ? `<h3 class="ct" style="margin-top:12px">换气点</h3>${s.breaths.map(d => `<div class="item"><div class="grow"><b>第 ${d.line} 句</b> ${esc(d.position)} ${d.way ? `<span class="chip">${esc(d.way)}</span>` : ''}${d.uncertain ? ' <span class="chip" style="background:#FBF1DC;color:#A0722C">不确定</span>' : ''}${d.tip ? `<span class="when">${esc(d.tip)}</span>` : ''}</div></div>`).join('')}` : ''}
      ${(a.breathKnowledge || []).map(t => `<p class="note">提示：${esc(t)}</p>`).join('')}
      ${a.emotion ? `<p style="margin:8px 0">${esc(a.emotion)}</p>` : ''}
      ${a.tips.map(t => `<div class="item"><div class="grow">· ${esc(t)}</div></div>`).join('')}
      ${a.uncertain.length ? `<p class="note">AI 不确定：${a.uncertain.map(esc).join('；')}</p>` : ''}
      <div class="btn-row"><a class="btn btn-ghost" href="#/ai-new/song_analysis?song=${encodeURIComponent(s.id)}">重新分析</a><button class="btn btn-ghost" data-ai="clearAnalysis">不用这份分析</button></div></div>`;
  }
  const p = s.aiPlan;
  if (p) {
    const vis = p.steps.filter(x => x.state !== 'never');
    const hidden = p.steps.length - vis.length;
    h += `<div class="card"><h3 class="ct">学习建议 <span class="chip">AI 建议</span></h3>
      ${p.summary ? `<p style="margin:0 0 6px">${esc(p.summary)}</p>` : ''}${p.daily ? `<p class="muted" style="margin:0 0 6px">每天约 ${p.daily} 分钟</p>` : ''}
      ${vis.map((x, i) => `<div class="item" style="${x.state === 'later' ? 'opacity:.55' : ''}"><span class="chip ${x.state === 'adopted' ? 'practiced' : 'practicing'}" style="flex:none">${i + 1}</span>
        <div class="grow"><b>${esc(x.title)}</b>${x.stage ? ` <span class="chip">${esc(x.stage)}</span>` : ''}${x.state === 'adopted' ? ' <span class="chip practiced">已采用</span>' : x.state === 'later' ? ' <span class="chip">暂不采用</span>' : ''}
        <span class="when">${x.lines && x.lines.length ? '第 ' + fmtLines(x.lines) + ' 句 · ' : ''}${x.minutes ? x.minutes + ' 分钟 · ' : ''}${esc(x.how)}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          ${x.state !== 'adopted' ? `<button class="mini-btn" data-st="${x.id}" data-to="adopted">采用</button>` : ''}
          <button class="mini-btn" data-ed-step="${x.id}">修改</button>
          ${x.state !== 'later' ? `<button class="mini-btn" data-st="${x.id}" data-to="later">暂不采用</button>` : `<button class="mini-btn" data-st="${x.id}" data-to="new">恢复</button>`}
          <button class="mini-btn danger" data-st="${x.id}" data-to="never">不再推荐</button></div></div></div>`).join('')}
      ${hidden ? `<button class="mini-btn" data-ai="showNever" style="margin-top:8px">显示 ${hidden} 条不再推荐的</button>` : ''}
      ${p.cautions.map(c => `<p class="note">⚠ ${esc(c)}</p>`).join('')}
      <div class="btn-row"><a class="btn btn-ghost" href="#/ai-new/study_plan?song=${encodeURIComponent(s.id)}">重新生成</a><button class="btn btn-ghost" data-ai="clearPlan">不用这份方案</button></div></div>`;
  }
  if (!a || !p) {
    h += `<div class="card" style="background:var(--champagne-2)"><h3 class="ct">让 AI 乐知帮你</h3><div class="btn-row" style="margin-top:0">
      ${!a ? `<a class="btn btn-soft" href="#/ai-new/song_analysis?song=${encodeURIComponent(s.id)}">分析这首歌</a>` : ''}
      ${!p ? `<a class="btn btn-soft" href="#/ai-new/study_plan?song=${encodeURIComponent(s.id)}">生成学习方案</a>` : ''}</div></div>`;
  }
  return h;
}
function bindAICards(root, s) {
  const save = async () => { await Songs.save(s); route(); };
  root.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => { const st = s.aiPlan.steps.find(x => x.id === b.dataset.st); st.state = b.dataset.to; await save(); toast({ adopted: '已采用', later: '暂不采用', never: '不再推荐这一条', new: '已恢复' }[b.dataset.to]); });
  root.querySelectorAll('[data-ed-step]').forEach(b => b.onclick = () => {
    const st = s.aiPlan.steps.find(x => x.id === b.dataset.edStep);
    openSheet(`<h3>修改这一步</h3>
      <div class="field"><label>名称</label><input type="text" id="stT" value="${esc(st.title)}"></div>
      <div class="field"><label>怎么练</label><textarea id="stH" style="min-height:110px">${esc(st.how)}</textarea></div>
      <div class="field"><label>大约几分钟</label><input type="text" inputmode="numeric" id="stM" value="${st.minutes || ''}"></div>
      <div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="stSave">保存</button></div>`, w => {
      w.querySelector('#stSave').onclick = async () => { st.title = w.querySelector('#stT').value.trim() || st.title; st.how = w.querySelector('#stH').value.trim(); st.minutes = +w.querySelector('#stM').value || null; st.edited = true; closeSheet(); await save(); toast('已保存'); };
    });
  });
  root.querySelectorAll('[data-ai]').forEach(b => b.onclick = async () => {
    const k = b.dataset.ai;
    if (k === 'showNever') { s.aiPlan.steps.forEach(x => { if (x.state === 'never') x.state = 'later'; }); return save(); }
    if (k === 'clearAnalysis') { if (!confirm('不用这份分析？段落划分会保留，难点清单不受影响。')) return; delete s.aiAnalysis; return save(); }
    if (k === 'clearPlan') { if (!confirm('不用这份学习方案？')) return; delete s.aiPlan; return save(); }
  });
}

function matchKey(v) {
  const norm = x => x.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/\s|大调|小调|调|major|minor/gi, '').toUpperCase();
  let t = norm(v); if (/^[A-G](#|B)?M$/.test(t)) t = t.slice(0, -1);
  return KEYS.find(k => k.split('/').some(y => norm(y) === t)) || null;
}

function summaryHTML(o) {
  return `<div class="card"><h3 class="ct">学习情况总结</h3>${str(o.overview) ? `<p style="margin:0 0 8px">${esc(str(o.overview))}</p>` : ''}
    ${arr(o.good).length ? `<h3 class="ct" style="margin-top:10px">做得好的地方</h3>${arr(o.good).map(t => `<div class="item"><div class="grow">✓ ${esc(str(t))}</div></div>`).join('')}` : ''}
    ${arr(o.focus).length ? `<h3 class="ct" style="margin-top:10px">重点难点</h3>${arr(o.focus).map(f => `<div class="item"><div class="grow"><b>${esc(str(f.topic))}</b>${arr(f.songs).length ? ' · ' + arr(f.songs).map(x => '《' + esc(str(x)) + '》').join('') : ''}<span class="when">${esc(str(f.detail))}</span></div></div>`).join('')}` : ''}
    ${arr(o.next_steps).length ? `<h3 class="ct" style="margin-top:10px">下一步</h3>${arr(o.next_steps).map(n => `<div class="item"><div class="grow"><b>${esc(str(n.title))}</b>${n.minutes ? ' · ' + (+n.minutes || '') + ' 分钟' : ''}<span class="when">${esc(str(n.how))}</span></div></div>`).join('')}` : ''}
    ${arr(o.knowledge).map(t => `<p class="note">提示：${esc(str(t))}</p>`).join('')}
    ${arr(o.uncertain).length ? `<p class="note">AI 不确定：${arr(o.uncertain).map(x => esc(str(x))).join('；')}</p>` : ''}</div>`;
}

/* 学习数据总结：歌曲、状态、难点、换气点、笔记、作品、练习记录 */
async function buildDataSummary(songId, days) {
  const since = days ? new Date(Date.now() - days * 864e5).toISOString() : '';
  const inRange = x => !since || (x || '') >= since;
  let songs = await Songs.all(); if (songId) songs = songs.filter(s => s.id === songId);
  const notes = (await DB.all('notes')).filter(n => !n.deleted);
  const works = (await DB.all('works')).filter(w => !w.deleted);
  const recs = (await DB.all('records')).filter(r => !r.deleted && inRange(r.startAt || r.createdAt));
  const out = { 范围: days ? `最近 ${days} 天` : '全部', 歌曲数: songs.length };
  out.歌曲 = songs.map(s => {
    const sr = recs.filter(r => r.songId === s.id);
    const mins = Math.round(sr.reduce((a, r) => a + (r.seconds || 0), 0) / 60);
    const o = { 歌名: s.title, 歌手: s.artist || '', 学习状态: STATUS[s.status || 'none'].name, 收藏: !!s.fav };
    const und = (s.difficulties || []).filter(d => !d.done).map(d => d.text), done = (s.difficulties || []).filter(d => d.done).map(d => d.text);
    if (und.length) o.未解决的难点 = und; if (done.length) o.已解决的难点 = done;
    if ((s.breaths || []).length) o.已标的换气点数 = s.breaths.length;
    if (s.aiPlan) o.学习方案 = s.aiPlan.steps.filter(x => x.state !== 'never').map(x => x.title + (x.state === 'adopted' ? '（已采用）' : x.state === 'later' ? '（暂不采用）' : ''));
    const sn = notes.filter(n => n.songId === s.id && inRange(n.updatedAt || n.createdAt)).map(n => n.text.slice(0, 120));
    if (sn.length) o.笔记 = sn.slice(0, 5);
    const sw = works.filter(w => w.songId === s.id && inRange(w.createdAt));
    o.录音作品数 = sw.length; if (sw.some(w => w.note)) o.录音备注 = sw.filter(w => w.note).map(w => w.note).slice(0, 5);
    o.练习次数 = sr.length; o.练习分钟 = mins;
    return o;
  });
  const free = recs.filter(r => !r.songId);
  if (free.length) out.其他练习 = { 次数: free.length, 分钟: Math.round(free.reduce((a, r) => a + (r.seconds || 0), 0) / 60) };
  if (!recs.length) out.说明 = '练习计时功能还在开发，目前没有练习时长记录，请只根据状态、难点和笔记总结';
  return out;
}

/* 歌词提取提示词：用户可同时发给 AI 歌词截图/网页文字，AI 提取并按乐知格式输出 */
function buildLyricsPrompt(info) {
  const song = { 歌名: info.title || '（未填）', 歌手: info.artist || '（未填）', 版本: info.version || '（未填）' };
  const schema = {
    lezhi: 'lyrics', v: 1, found: true,
    title: '歌名', artist: '歌手',
    source: '歌词来自哪里：用户提供的图片/文字，或你已知的公开歌词',
    sections: [{ name: '段落名，如 主歌1 / 副歌 / 桥段', lines: ['一行一句歌词'] }],
    uncertain_lines: ['你不确定是否准确的句子，原样照抄'],
    note: '其他说明，没有就写空字符串'
  };
  return [
    '【任务】请帮我整理下面这首歌的歌词，输出给「乐知」唱歌学习 App 导入。',
    '',
    '【歌曲】', JSON.stringify(song, null, 2), '',
    '【规则】',
    '1. 如果我在这条消息里附带了歌词截图、图片或文字，请只从我给的内容里提取歌词，逐字照录，不要改写。',
    '2. 如果我没有附带歌词，只有在你确定知道这首歌完整、准确的歌词时才输出；不确定就把 found 设为 false，sections 留空数组，不要编造或凭印象补写。',
    '3. 每行一句，按演唱时的自然断句分行；按主歌、副歌、桥段等分段；重复演唱的段落照实写出，不要写「重复副歌」这类省略说明。',
    '4. 去掉作词作曲、演唱者、时间标记 [00:12]、广告、网址等非歌词内容；不要标拼音和注释。',
    '5. 拿不准的句子原样写进 uncertain_lines。',
    '6. 只输出一个 JSON 对象，不要任何解释文字，不要 Markdown，不要代码块。引号、冒号、逗号用英文半角；内容里引用词语用「」。',
    '',
    '【输出格式】', JSON.stringify(schema, null, 2)
  ].join('\n');
}

function buildChordsPrompt(info) {
  const song = { 歌名: info.title || '（未填）', 歌手: info.artist || '（未填）', 版本: info.version || '（未填）', 用户确认的调性: info.key && info.key !== '不确定' ? info.key : '未确认' };
  if (info.lyrics) song.已有歌词 = info.lyrics;
  const schema = {
    lezhi: 'chords', v: 1, found: true,
    title: '歌名', key: '和弦谱的调，如 C；不知道写空字符串', capo: '变调夹几品，没有写空字符串',
    source: '和弦来自哪里：用户提供的和弦谱/吉他谱，或你已知的公开和弦谱',
    sections: [{ name: '段落名，如 前奏 / 主歌1 / 副歌', progression: '这一段的和弦进行，如 C Am F G', lines: [{ lyric: '对应的歌词句子，前奏间奏写空字符串', chords: '这一句上的和弦，按顺序用空格分开，如 C Am' }] }],
    uncertain: ['你不确定的和弦或段落'],
    note: '其他说明，没有就写空字符串'
  };
  return [
    '【任务】请帮我整理下面这首歌的和弦，输出给「乐知」唱歌学习 App 导入，用于弹唱练习。',
    '',
    '【歌曲】', JSON.stringify(song, null, 2), '',
    '【规则】',
    '1. 如果我在这条消息里附带了和弦谱、吉他谱、钢琴谱截图或文字，请只从我给的内容里提取和弦，照原样记录，不要改编或简化。',
    '2. 如果我没有附带和弦谱，只有在你确定知道这首歌常见的公开和弦谱时才输出；不确定就把 found 设为 false，sections 留空数组，不要凭感觉编和弦。',
    '3. 和弦用标准写法（C、Am、G7、F/G、Bm7-5 等），按段落整理；每一段写和弦进行，能对应到歌词句子的就逐句写出。',
    '4. 写清楚这份和弦谱是什么调、有没有变调夹，不要自行移调。',
    '5. 拿不准的和弦或段落写进 uncertain。',
    '6. 只输出一个 JSON 对象，不要任何解释文字，不要 Markdown，不要代码块。引号、冒号、逗号用英文半角；内容里引用词语用「」。',
    '',
    '【输出格式】', JSON.stringify(schema, null, 2)
  ].join('\n');
}
