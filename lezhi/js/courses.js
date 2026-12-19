/* 阶段 4：基础课程 —— 八章目录，每章一节核心课。每节：学习目标 · 知识讲解 · 示范 · 实际练习 · 知识小测（不计分）· AI 辅助讲解 · 个人笔记 */
const CHAPTERS = ['唱歌前的准备', '认识音高与音准', '节奏与节拍', '呼吸与气息', '发声与声音控制', '咬字与歌词表达', '歌曲演唱技巧', '完整歌曲实战'];
const LESSONS = [
  { id: 'c1', ch: 1, title: '唱前 5 分钟：放松、站好、开嗓', minutes: 8,
    goal: '知道唱歌时身体怎么放松、怎么站，学会两个简单的开嗓动作。',
    sections: [
      ['为什么要先准备', '嗓子靠一组很小的肌肉发声，和跑步前要热身一样，直接开唱容易发紧、发累。花 3～5 分钟准备，后面会唱得更轻松。'],
      ['站好或坐好', '站着唱：双脚与肩同宽，膝盖微微放松不要锁死，头顶像被一根线轻轻往上提，下巴自然收，不往前伸也不往上抬，肩膀放下。<br>坐着唱：坐在椅子前半部分，背离开椅背，两脚踩实地面。'],
      ['先让身体放松', '耸肩到耳朵停 3 秒，再一下放下，做 3 次；慢慢低头、抬头、左右转转脖子；像打哈欠一样张开嘴，感觉喉咙里面变宽。'],
      ['两个开嗓动作', '<b>唇颤音</b>：嘴唇放松轻轻合上，吹气让嘴唇「嘟噜噜」地抖动，同时带一点声音，从低滑到高再滑回来。嘴唇抖不起来时，可以用两根手指轻轻托住两边脸颊。<br><b>哼鸣</b>：闭上嘴，牙齿微微分开，轻轻发「嗯——」，感觉鼻梁和嘴唇有一点麻麻的振动。'],
      ['注意', '嗓子疼、沙哑、感冒时不要硬练，先休息；不舒服持续几天，请去看医生。']
    ],
    demo: { type: 'glide', text: '跟着滑音做唇颤音：声音从低到高再回来，你用「嘟噜噜」跟着走。' },
    practice: { type: 'warmup' },
    quiz: [
      { q: '唱歌时，肩膀应该怎样？', o: ['抬起来，更有力气', '自然放下，保持放松', '往前缩，护住胸口'], a: 1, why: '肩膀一抬，脖子和喉咙也会跟着紧，声音就容易挤。' },
      { q: '嗓子已经疼了，怎么办比较好？', o: ['多练几遍就好了', '先休息，持续不舒服就去看医生', '喝冰水马上接着唱'], a: 1, why: '疼和哑是嗓子在提醒你休息，硬练可能让情况更糟。' }
    ] },
  { id: 'c2', ch: 2, title: '听出高低，唱准一个音', minutes: 10,
    goal: '明白什么是音高和音准，学会「先听准、再唱准」的方法。',
    sections: [
      ['什么是音高', '声音有高有低，就像楼梯有一级一级的台阶。do re mi fa sol la si 就是一级一级往上走。'],
      ['什么是音准', '音准就是你唱出来的音，和要唱的那个音一样高。唱高了叫「偏高」，唱低了叫「偏低」，大家常说的「跑调」就是偏得比较多。'],
      ['为什么会跑调', '大多是两个原因：一是没听准，心里那个音本来就不对；二是听准了，但嗓子还控制不好。绝大多数人都可以通过练习慢慢改善。'],
      ['练习方法', '先安静听一遍标准音，在心里默唱；再用「啊——」或「嗯——」小声地唱出来并拉长；唱的时候一边听自己，一边往标准音靠。小声唱比大声唱更容易唱准。'],
      ['乐知能帮你什么', '「标准音模唱」会实时显示你唱得准、偏高还是偏低。它只是参考，听不清时会直接告诉你。']
    ],
    demo: { type: 'stairs', text: '听一听 do re mi fa sol：每一个都比前一个高一级。' },
    practice: { type: 'ear3', text: '先做 3 道听音题热热耳朵，再去试试模唱。' },
    quiz: [
      { q: '「音准」指的是什么？', o: ['唱得够不够大声', '唱的音和要唱的音一样高', '唱得快不快'], a: 1, why: '音准只和高低有关，和音量、速度无关。' },
      { q: '想唱准一个音，第一步应该？', o: ['马上大声唱出来', '先认真听，在心里默唱', '一直重复唱到嗓子累'], a: 1, why: '先听准，嗓子才知道往哪里去。' }
    ] },
  { id: 'c3', ch: 3, title: '跟上拍子：节拍与速度', minutes: 8,
    goal: '能听出歌曲稳定的拍子，跟着节拍器拍手、数拍。',
    sections: [
      ['什么是节拍', '音乐里有一个稳定的「心跳」，一下一下均匀地走，这就是拍子。跟着音乐点头、拍手，点的就是拍子。'],
      ['拍号', '最常见的是 4/4 拍：每一小节有 4 拍，数「1 2 3 4」，第 1 拍最重。还有 3/4 拍，数「1 2 3」，像华尔兹。'],
      ['速度', '速度用「每分钟多少拍」表示，数字越大越快。抒情歌常在每分钟 60～80 拍，欢快的歌更快。'],
      ['怎么练', '先拍手或用脚轻点地，跟着节拍器数出声「1 2 3 4」；稳了以后，一边拍一边念歌词；最后再唱。'],
      ['常见问题', '「抢拍」是唱得比伴奏早，「拖拍」是唱得比伴奏晚。长音一定要唱满拍数再换下一句，换气也要提前一点。']
    ],
    demo: { type: 'metro', text: '听一听 4/4 拍：「嗒 嗒 嗒 嗒」，第一下声音更高，是重拍。' },
    practice: { type: 'tap8', text: '打开节拍器，跟着点 8 下，看看早了还是晚了。' },
    quiz: [
      { q: '4/4 拍每一小节有几拍？', o: ['2 拍', '3 拍', '4 拍'], a: 2, why: '下面的 4 表示以四分音符为一拍，上面的 4 表示每小节 4 拍。' },
      { q: '4/4 拍里通常哪一拍最重？', o: ['第 1 拍', '第 2 拍', '第 4 拍'], a: 0, why: '每小节的第 1 拍是重拍，第 3 拍次重。' }
    ] },
  { id: 'c4', ch: 4, title: '腹式呼吸与换气', minutes: 10,
    goal: '学会吸气时肚子和腰向外扩、肩膀不动，知道歌里该在哪里换气。',
    sections: [
      ['两种呼吸', '平时着急时容易「胸式呼吸」：吸气时肩膀、胸口往上提，气吸得浅，唱长句就不够。唱歌更推荐「腹式呼吸」：吸气时肚子、腰两侧和后背像气球一样向外扩，肩膀保持不动。'],
      ['找感觉', '一只手放在肚子上，用鼻子慢慢吸气，感觉手被肚子轻轻推出去；再用嘴慢慢呼气，手跟着收回来。躺着做更容易找到感觉。'],
      ['控制呼气', '唱歌靠的是把气「慢慢地、均匀地」送出去。可以练「嘶——」：吸饱后，像轮胎慢慢漏气一样发出均匀的「嘶」声，越稳越好。'],
      ['在哪里换气', '在逗号、句尾、长音前换气，不要在一个词的中间换。句子之间时间短时，可以张嘴快速吸一小口，叫「偷气」。'],
      ['注意', '吸气不要吸到撑得难受，七八分饱就够；练到头晕就停下休息。']
    ],
    demo: { type: 'breath', text: '看着图：吸气时肚子向外鼓，呼气时慢慢收回，肩膀一直不动。' },
    practice: { type: 'breath' },
    quiz: [
      { q: '腹式呼吸吸气时，肩膀应该？', o: ['向上提起', '保持不动', '往后夹紧'], a: 1, why: '肩膀一提就变成了胸式呼吸，气吸得浅。' },
      { q: '下面哪里适合换气？', o: ['一个词的中间', '句尾或逗号处', '长音唱到一半'], a: 1, why: '在句子自然停顿的地方换气，歌词意思不会被打断。' }
    ] },
  { id: 'c5', ch: 5, title: '哼鸣：找到舒服的声音', minutes: 8,
    goal: '用哼鸣找到不挤、不喊的声音，再把它带到歌词里。',
    sections: [
      ['什么是好听的声音', '对普通爱好者来说，舒服、自然、不挤不喊，就是好声音。唱完喉咙不累，是最重要的标准。'],
      ['哼鸣怎么做', '闭上嘴，牙齿微微分开，舌头放松平放，轻轻发「嗯——」。鼻梁、嘴唇、脸颊有麻麻的振动感，说明声音位置不错。'],
      ['从哼鸣到唱词', '先哼「嗯——」，再慢慢张嘴变成「妈——」，尽量保持刚才那种轻松和振动感。'],
      ['声音大小', '小声唱好比大声唱更难，也更能练控制。先把小声唱稳，再慢慢加大，不要用喊的方式求响亮。'],
      ['唱高音', '往高处走时，更要放松，不要伸脖子、抬下巴。实在够不着，就换一个更低的版本来唱，这一点都不丢人。']
    ],
    demo: { type: 'hum', text: '听一组「do re mi re do」，用「嗯——」跟着哼。' },
    practice: { type: 'hum' },
    quiz: [
      { q: '哼鸣时，哪种感觉说明位置不错？', o: ['喉咙发紧', '鼻梁和嘴唇有麻麻的振动', '肚子很用力'], a: 1, why: '振动感在面部前方，说明声音没有卡在喉咙里。' },
      { q: '高音唱不上去时，比较好的做法是？', o: ['伸长脖子用力喊', '放松，或者换一个更低的版本', '憋气硬顶上去'], a: 1, why: '用力喊容易伤嗓子；选适合自己的音高才能唱得舒服。' }
    ] },
  { id: 'c6', ch: 6, title: '咬字：字头、字腹、字尾', minutes: 8,
    goal: '知道一个字唱出来分三部分，长音时拉长的是哪一部分。',
    sections: [
      ['一个字分三段', '<b>字头</b>：开头的声母，要清楚、利落；<b>字腹</b>：中间的主要韵母，声音拉长的就是它；<b>字尾</b>：最后的收音，轻轻地收回来。'],
      ['看几个例子', '「深」= sh（字头）+ e（字腹）+ n（字尾）：拉长时一直唱「e——」，快结束时再轻轻收「n」。<br>「爱」= a（字腹）+ i（字尾）：拉长时唱「a——」，最后才滑到「i」。<br>「心」= x（字头）+ i（字腹）+ n（字尾）。'],
      ['常见问题', '长音一开始就把字尾唱出来，比如「深」变成「森嗯——」，听起来就闷；或者字头太含糊，别人听不清唱的是什么。'],
      ['练习方法', '先像念诗一样慢慢读歌词；再把每个字拉长读，注意字腹；最后带上旋律唱。']
    ],
    demo: { type: 'words', words: [['深', 'sh', 'e', 'n'], ['爱', '', 'a', 'i'], ['心', 'x', 'i', 'n'], ['月', 'y', 'ue', ''], ['亮', 'l', 'ia', 'ng']], text: '拉长时停在中间那一格（字腹）上。' },
    practice: { type: 'read' },
    quiz: [
      { q: '唱长音时，主要拉长的是哪一部分？', o: ['字头', '字腹', '字尾'], a: 1, why: '字腹是一个字最响亮、最好拉长的部分。' },
      { q: '「爱」唱长音时，比较好的唱法是？', o: ['一直唱「a——」，最后滑到「i」', '一开始就唱「i——」', '只唱「a」不收尾'], a: 0, why: '字腹 a 拉长，字尾 i 轻轻收，字才完整又好听。' }
    ] },
  { id: 'c7', ch: 7, title: '唱出感情：轻重、快慢和停顿', minutes: 8,
    goal: '理解一首歌的起伏，用轻重和停顿把感情唱出来。',
    sections: [
      ['先读懂歌词', '唱之前先把歌词当作一段话读一读：在说什么事？对谁说？是开心、想念还是遗憾？心里有了画面，声音自然会跟着变。'],
      ['主歌和副歌', '主歌多像在讲故事，可以轻一点、像说话；副歌是情绪最满的地方，声音可以更饱满。'],
      ['轻重', '一句里最重要的字可以稍微重一点，句尾通常轻轻收。不是每个字都用一样的力气。'],
      ['停顿也是表达', '换气的小停顿、句子之间的留白，都会让歌更有味道。不要怕安静。'],
      ['从模仿开始', '先跟着原唱模仿轻重和气口，熟练以后再慢慢加入自己的感觉。']
    ],
    demo: { type: 'none', text: '回到你喜欢的一首歌，听原唱时留意：哪句最轻？哪句最响？在哪里停顿？' },
    practice: { type: 'song', text: '挑一首自己的歌，在逐句学习里找一句最有感情的，试着唱出轻重。' },
    quiz: [
      { q: '一首歌里，情绪通常最饱满的是？', o: ['主歌', '副歌', '前奏'], a: 1, why: '副歌一般是全曲的高潮。' },
      { q: '句尾一般怎么处理比较自然？', o: ['越唱越重', '轻轻地收', '突然停住'], a: 1, why: '句尾轻收，像说完一句话自然落下。' }
    ] },
  { id: 'c8', ch: 8, title: '用一首歌，把学到的都用上', minutes: 15,
    goal: '按乐知的流程完整学一首歌：听懂、逐句、专项、完整演唱。',
    sections: [
      ['第 1 步：选歌', '选一首你喜欢、音不太高、节奏不太快的歌。添加时尽量带上歌词和原唱音频。'],
      ['第 2 步：听懂', '在「歌曲分析」里完整听两三遍，可以让 AI 乐知帮你分析段落和难点。'],
      ['第 3 步：逐句', '在「逐句学习」里一句一句听、跟唱，难的句子打开单句循环、放慢速度。'],
      ['第 4 步：专项', '把难点放进「专项练习」，用前面学过的呼吸、哼鸣、咬字方法单独练。'],
      ['第 5 步：完整演唱', '在「完整演唱」里从头唱一遍并录下来，回放听一听，写一句笔记。下次再录一遍，对比自己的进步。']
    ],
    demo: { type: 'none', text: '这一课没有示范，你自己的歌就是最好的教材。' },
    practice: { type: 'song', text: '现在就打开一首歌，开始第 2 步。' },
    quiz: [
      { q: '学一首新歌，乐知建议的第一步是？', o: ['直接录完整演唱', '先完整听懂这首歌', '先背和弦'], a: 1, why: '先听懂，心里有了这首歌，后面每一步都更快。' }
    ] }
];

const CourseState = {
  get(id) { return LS.get('course.' + id, {}); },
  set(id, patch) { const s = Object.assign(this.get(id), patch); LS.set('course.' + id, s); return s; }
};

function renderCourses(v) {
  const done = LESSONS.filter(l => CourseState.get(l.id).done).length;
  v.innerHTML = `<div class="hello"><h1>基础课程</h1><p>想学哪章点哪章，不计分、不排名。${done ? `已学完 ${done} 节。` : ''}</p></div>
    <div class="list">${CHAPTERS.map((c, i) => { const ls = LESSONS.filter(l => l.ch === i + 1); const st = ls[0] ? CourseState.get(ls[0].id) : {}; return `<a class="row" href="${ls[0] ? '#/lesson/' + ls[0].id : '#/courses'}"><span class="ic olive" style="flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;color:var(--olive-d)">${i + 1}</span><div class="grow"><div class="t">${c}</div><div class="d">${ls[0] ? esc(ls[0].title) + ' · ' + ls[0].minutes + ' 分钟' : '制作中'}</div></div>${st.done ? '<span class="chip practiced">学完了</span>' : st.openedAt ? '<span class="chip practicing">学过</span>' : '<span class="chev">›</span>'}</a>`; }).join('')}</div>
    <p class="note" style="margin-top:12px">每章先做了一节核心课，更多课程会陆续补充。</p>`;
}

async function renderLesson(v) {
  const { id } = parseHash();
  const L = LESSONS.find(x => x.id === id);
  if (!L) { location.replace('#/courses'); return; }
  { const tb = document.getElementById('topTitle').querySelector('button'); if (tb) tb.textContent = '‹ 第 ' + L.ch + ' 章'; }
  const st = CourseState.set(L.id, { openedAt: CourseState.get(L.id).openedAt || nowISO(), lastAt: nowISO() });
  LS.set('lastLearn', { type: 'course', id: L.id, title: L.title, sub: '第 ' + L.ch + ' 章 · ' + CHAPTERS[L.ch - 1], route: '#/lesson/' + L.id, at: nowISO() });
  const S = trackSession('course', L.id, L.title);
  const notes = (await DB.all('notes')).filter(n => n.lessonId === L.id && !n.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const songs = await Songs.all();
  const next = LESSONS[LESSONS.indexOf(L) + 1];
  v.innerHTML = `
    <div class="hello"><div class="muted">第 ${L.ch} 章 · ${CHAPTERS[L.ch - 1]} · 约 ${L.minutes} 分钟</div><h1 style="margin-top:4px">${esc(L.title)}</h1></div>
    <div class="card goal"><b>学习目标</b><p>${esc(L.goal)}</p></div>
    <div class="sec-title"><h2>知识讲解</h2></div>
    <div class="card lesson-text">${L.sections.map(([h, p]) => `<h3>${h}</h3><p>${p}</p>`).join('')}</div>
    ${L.demo.type !== 'none' ? `<div class="sec-title"><h2>示范</h2></div><div class="card" id="demoBox"></div>` : `<div class="card" style="margin-top:12px;background:var(--champagne-2)"><p style="margin:0">${esc(L.demo.text)}</p></div>`}
    <div class="sec-title"><h2>实际练习</h2></div><div class="card" id="pracBox"></div>
    <div class="sec-title"><h2>知识小测</h2><span class="muted" style="font-size:.85rem">不计分，选完马上看解释</span></div>
    <div class="card" id="quizBox">${L.quiz.map((q, i) => `<div class="quiz" data-q="${i}"><b>${i + 1}. ${esc(q.q)}</b>${q.o.map((o, k) => `<button class="qo" data-k="${k}">${esc(o)}</button>`).join('')}<p class="why" hidden></p></div>`).join('')}</div>
    <div class="sec-title"><h2>AI 辅助讲解</h2></div>
    <div class="card"><p class="muted" style="margin:0 0 12px">哪里没看懂，或者想知道「我这种情况怎么办」，可以问 AI，乐知会带上这节课的内容。</p><a class="btn btn-soft" href="#/ai-new/qa?lesson=${L.id}">问 AI</a></div>
    <div class="sec-title"><h2>我的笔记</h2><button id="lnAdd">+ 写笔记</button></div>
    <div class="card" id="lnList">${notes.length ? notes.map(n => `<div class="item"><div class="grow">${esc(n.text)}<span class="when">${fmtWhen(n.createdAt)}</span></div></div>`).join('') : '<div class="muted">学到的要点、自己的感受，都可以记下来。</div>'}</div>
    <button class="btn ${st.done ? 'btn-ghost' : 'btn-primary'} btn-block" id="doneBtn" style="margin-top:18px">${st.done ? '已学完 · 再点取消' : '这节学完了'}</button>
    ${next ? `<a class="btn btn-ghost btn-block" href="#/lesson/${next.id}" style="margin-top:10px">下一章：${esc(next.title)} ›</a>` : ''}`;
  const $ = x => document.getElementById(x);
  // 示范
  const demo = $('demoBox');
  if (demo) {
    const d = L.demo;
    if (d.type === 'glide') { demo.innerHTML = `<p class="dm">${esc(d.text)}</p><button class="btn btn-primary" id="dGo">播放滑音</button>`; $('dGo').onclick = () => Audio2.glide(48, 60, 4); }
    if (d.type === 'stairs') { demo.innerHTML = `<p class="dm">${esc(d.text)}</p><div class="stairs">${['do', 're', 'mi', 'fa', 'sol'].map((n, i) => `<span style="height:${30 + i * 16}px" data-i="${i}">${n}</span>`).join('')}</div><button class="btn btn-primary" id="dGo">播放</button>`; $('dGo').onclick = () => { const ms = [60, 62, 64, 65, 67]; const t = Audio2.ac().currentTime; ms.forEach((m, i) => { Audio2.note(m, .7, { at: t + i * .6 }); setTimeout(() => { demo.querySelectorAll('.stairs span').forEach((s, k) => s.classList.toggle('on', k === i)); }, i * 600); }); }; }
    if (d.type === 'metro') { const met = Metronome(b => demo.querySelectorAll('.beat-dots i').forEach((x, i) => x.classList.toggle('on', i === b))); met.bpm = 72; demo.innerHTML = `<p class="dm">${esc(d.text)}</p><div class="beat-dots"><i class="acc"></i><i></i><i></i><i></i></div><button class="btn btn-primary" id="dGo" style="margin-top:10px">播放节拍</button>`; $('dGo').onclick = () => { if (met.running) { met.stop(); $('dGo').textContent = '播放节拍'; } else { Sound.stopAll(); met.start(); $('dGo').textContent = '停止'; } }; }
    if (d.type === 'breath') demo.innerHTML = `<p class="dm">${esc(d.text)}</p>${BREATH_SVG}`;
    if (d.type === 'hum') { demo.innerHTML = `<p class="dm">${esc(d.text)}</p><div class="seg small" id="hv" style="margin-bottom:10px"><button data-b="48" class="on">偏低的声音</button><button data-b="57">偏高的声音</button></div><button class="btn btn-primary" id="dGo">播放</button>`; let hb = 48; $('hv').querySelectorAll('button').forEach(b => b.onclick = () => { hb = +b.dataset.b; $('hv').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }); $('dGo').onclick = () => playPattern(hb); }
    if (d.type === 'words') demo.innerHTML = `<p class="dm">${esc(d.text)}</p><table class="words"><tr><th></th><th>字头</th><th>字腹</th><th>字尾</th></tr>${d.words.map(w => `<tr><td><b>${w[0]}</b></td><td>${w[1] || '—'}</td><td class="hl">${w[2]}</td><td>${w[3] || '—'}</td></tr>`).join('')}</table>`;
  }
  // 练习
  mountLessonPractice($('pracBox'), L, S, songs);
  // 小测
  v.querySelectorAll('.quiz').forEach(qd => {
    const q = L.quiz[+qd.dataset.q];
    qd.querySelectorAll('.qo').forEach(b => b.onclick = () => {
      if (qd.dataset.done) return; qd.dataset.done = 1;
      const k = +b.dataset.k; b.classList.add(k === q.a ? 'right' : 'wrong'); qd.querySelectorAll('.qo')[q.a].classList.add('right');
      const w = qd.querySelector('.why'); w.hidden = false; w.textContent = (k === q.a ? '答对了。' : '正确答案是「' + q.o[q.a] + '」。') + q.why;
    });
  });
  // 笔记
  $('lnAdd').onclick = () => openSheet(`<h3>写笔记</h3><p class="muted">${esc(L.title)}</p><textarea id="lnTx" style="width:100%;min-height:150px;border:1px solid #D9D6E3;border-radius:14px;padding:12px;line-height:1.7"></textarea><div class="btn-row"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" id="lnSave">保存</button></div>`, w => {
    w.querySelector('#lnSave').onclick = async () => { const t = w.querySelector('#lnTx').value.trim(); if (!t) { toast('笔记还是空的'); return; } await DB.put('notes', { id: uid('note'), lessonId: L.id, lessonTitle: L.title, text: t, createdAt: nowISO(), updatedAt: nowISO() }); closeSheet(); toast('笔记已保存'); route(); };
    setTimeout(() => w.querySelector('#lnTx').focus(), 200);
  });
  $('doneBtn').onclick = () => { const d = !CourseState.get(L.id).done; CourseState.set(L.id, { done: d, doneAt: d ? nowISO() : null }); toast(d ? '学完一节，真不错' : '已取消'); route(); };
  window._leave = () => S.end();
}

function playPattern(base) {
  const t = Audio2.ac().currentTime, pat = [0, 2, 4, 2, 0];
  for (let r = 0; r < 4; r++) pat.forEach((d, i) => Audio2.note(base + r + d, .55, { at: t + r * 3.4 + i * .6, sustain: true }));
}

const BREATH_SVG = `<svg class="breath-svg" viewBox="0 0 220 200" aria-label="腹式呼吸示意">
  <circle cx="110" cy="38" r="22" fill="none" stroke="#1A1A1A" stroke-width="2.5"/>
  <path d="M70 72 Q110 60 150 72 L150 72" fill="none" stroke="#1A1A1A" stroke-width="2.5"/>
  <line x1="70" y1="72" x2="70" y2="150" stroke="#1A1A1A" stroke-width="2.5"/><line x1="150" y1="72" x2="150" y2="150" stroke="#1A1A1A" stroke-width="2.5"/>
  <ellipse class="belly" cx="110" cy="128" rx="34" ry="22" fill="#F0EAFC" stroke="#7C4DDB" stroke-width="2.5"/>
  <text x="110" y="133" text-anchor="middle" font-size="12" fill="#5E33B8">肚子</text>
  <text x="182" y="76" font-size="11" fill="#8A8990">肩不动</text><line x1="152" y1="72" x2="178" y2="72" stroke="#8A8990" stroke-dasharray="3 3"/>
  <text class="bt" x="110" y="190" text-anchor="middle" font-size="14" fill="#1A1A1A"></text>
</svg>`;

function mountLessonPractice(box, L, S, songs) {
  const p = L.practice;
  if (p.type === 'warmup') {
    const steps = [['耸肩放松', 20, '耸肩到耳朵，停 3 秒，放下。'], ['转转脖子', 20, '慢慢低头、抬头、左右转。'], ['唇颤音', 40, '跟着滑音「嘟噜噜」。'], ['哼鸣', 40, '闭嘴轻轻「嗯——」，跟着琴声。']];
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">一共约 2 分钟，跟着提示做。</p><div id="wuList">${steps.map((s, i) => `<div class="item wu" data-i="${i}"><span class="chip">${s[1]} 秒</span><div class="grow"><b>${s[0]}</b><span class="when">${s[2]}</span></div></div>`).join('')}</div><div class="tn-read" id="wuNow"></div><button class="btn btn-primary btn-block" id="wuGo">开始热身</button>`;
    let tm = 0, run = false;
    const stop = () => { run = false; clearInterval(tm); Audio2.stopAll(); box.querySelector('#wuGo').textContent = '开始热身'; box.querySelectorAll('.wu').forEach(x => x.classList.remove('on')); };
    Sound.onStop(stop);
    box.querySelector('#wuGo').onclick = () => {
      if (run) return stop(); run = true; box.querySelector('#wuGo').textContent = '停止';
      let i = 0, left = steps[0][1];
      const enter = () => { box.querySelectorAll('.wu').forEach((x, k) => x.classList.toggle('on', k === i)); if (steps[i][0] === '唇颤音') { Audio2.glide(48, 60, 4); setTimeout(() => run && Audio2.glide(50, 62, 4), 5000); setTimeout(() => run && Audio2.glide(52, 64, 4), 10000); } if (steps[i][0] === '哼鸣') playPattern(LS.get('pitch.voice', 'low') === 'low' ? 48 : 57); };
      enter(); box.querySelector('#wuNow').textContent = steps[0][0] + ' · ' + left + ' 秒';
      tm = setInterval(() => { left--; if (left <= 0) { i++; if (i >= steps.length) { stop(); box.querySelector('#wuNow').textContent = '热身完成，嗓子准备好了'; S.count++; CourseState.set(L.id, { practiced: true }); return; } left = steps[i][1]; enter(); } box.querySelector('#wuNow').textContent = steps[i][0] + ' · ' + left + ' 秒'; }, 1000);
    };
  } else if (p.type === 'ear3') {
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">${esc(p.text)}</p><div class="tn-read" id="eqN">第 1 / 3 题</div><button class="btn btn-primary btn-block" id="eqPlay">听题</button><div class="ear-ans"><button class="btn btn-ghost" data-a="up">第二个高</button><button class="btn btn-ghost" data-a="down">第二个低</button></div><p class="why" id="eqWhy"></p><a class="btn btn-soft btn-block" href="#/practice/pitch" style="margin-top:10px">去标准音模唱</a>`;
    let n = 0, q = null, ans = false;
    const mk = () => { const b = 55 + Math.floor(Math.random() * 8), s = 3 + Math.floor(Math.random() * 3); q = Math.random() < .5 ? { m1: b, m2: b + s, a: 'up' } : { m1: b + s, m2: b, a: 'down' }; ans = false; box.querySelectorAll('[data-a]').forEach(x => x.className = 'btn btn-ghost'); };
    mk();
    box.querySelector('#eqPlay').onclick = () => { const t = Audio2.ac().currentTime; Audio2.note(q.m1, .9, { sustain: true, at: t }); Audio2.note(q.m2, .9, { sustain: true, at: t + 1.1 }); };
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      if (ans) return; ans = true; const ok = b.dataset.a === q.a; b.className = 'btn ' + (ok ? 'btn-primary' : 'btn-danger');
      box.querySelector('#eqWhy').textContent = (ok ? '对了！' : '第二个音其实更' + (q.a === 'up' ? '高' : '低') + '。');
      n++; S.count++;
      setTimeout(() => { if (n >= 3) { box.querySelector('#eqN').textContent = '3 道题做完了'; CourseState.set(L.id, { practiced: true }); return; } box.querySelector('#eqN').textContent = `第 ${n + 1} / 3 题`; box.querySelector('#eqWhy').textContent = ''; mk(); }, 1400);
    });
  } else if (p.type === 'tap8') {
    const met = Metronome(); met.bpm = 72;
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">${esc(p.text)}</p><button class="btn btn-primary btn-block" id="tGo">开始节拍器</button><button class="tap-pad small" id="tPad">跟着点</button><div class="tn-read" id="tRead"></div><a class="btn btn-soft btn-block" href="#/practice/rhythm" style="margin-top:10px">去节奏练习</a>`;
    let n = 0, sum = 0;
    box.querySelector('#tGo').onclick = () => { if (met.running) { met.stop(); box.querySelector('#tGo').textContent = '开始节拍器'; } else { Sound.stopAll(); met.start(); n = 0; sum = 0; box.querySelector('#tGo').textContent = '停止'; box.querySelector('#tRead').textContent = '跟着「嗒」点 8 下'; } };
    box.querySelector('#tPad').onpointerdown = e => {
      e.preventDefault(); if (!met.running) { box.querySelector('#tRead').textContent = '先开始节拍器'; return; }
      const ctx = Audio2.ac(), t = ctx.currentTime - Math.min(0.25, ctx.outputLatency || ctx.baseLatency || 0);
      const near = [...met.times, met.next].reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, met.next); const ms = Math.round((t - near) * 1000);
      n++; sum += Math.abs(ms); S.count++;
      box.querySelector('#tRead').textContent = n < 8 ? `第 ${n} 下：${Math.abs(ms) <= 50 ? '跟上了' : ms < 0 ? '早了 ' + -ms + ' 毫秒' : '晚了 ' + ms + ' 毫秒'}` : `点完 8 下，平均差 ${Math.round(sum / 8)} 毫秒。${sum / 8 <= 60 ? '很稳！' : '多跟几遍会更稳。'}`;
      if (n >= 8) { met.stop(); box.querySelector('#tGo').textContent = '再来一次'; CourseState.set(L.id, { practiced: true }); }
    };
  } else if (p.type === 'breath') {
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">跟着圆圈：吸 4 秒 · 停 2 秒 · 呼 6 秒，一共 4 轮。</p><div class="bcircle" id="bc"><span id="bcT">准备</span></div><button class="btn btn-primary btn-block" id="bGo">开始呼吸练习</button>
      <div style="margin-top:16px;border-top:1px solid #F1F0F5;padding-top:14px"><b>「嘶——」长呼气</b><p class="muted" style="margin:4px 0 10px">吸饱气后，按住按钮发均匀的「嘶」，松手停止。只是给自己看的，不比较。</p><button class="tap-pad small" id="hiss">按住发「嘶」</button><div class="tn-read" id="hissT"></div></div>`;
    let tm = 0, run = false;
    const stop = () => { run = false; clearTimeout(tm); const c = box.querySelector('#bc'); if (c) { c.className = 'bcircle'; box.querySelector('#bcT').textContent = '准备'; box.querySelector('#bGo').textContent = '开始呼吸练习'; } };
    box.querySelector('#bGo').onclick = () => {
      if (run) return stop(); run = true; box.querySelector('#bGo').textContent = '停止';
      const seq = [['吸', 4000, 'in'], ['停', 2000, 'hold'], ['呼', 6000, 'out']]; let r = 0, k = 0;
      const stepF = () => { if (!run) return; if (k >= seq.length) { k = 0; r++; } if (r >= 4) { stop(); box.querySelector('#bcT').textContent = '完成'; S.count++; CourseState.set(L.id, { practiced: true }); return; } const [w, ms, cls] = seq[k]; const c = box.querySelector('#bc'); c.className = 'bcircle ' + cls; c.style.transitionDuration = ms + 'ms'; box.querySelector('#bcT').textContent = w + ` · 第 ${r + 1} 轮`; k++; tm = setTimeout(stepF, ms); };
      stepF();
    };
    let h0 = 0, ht = 0; const hiss = box.querySelector('#hiss');
    hiss.onpointerdown = e => { e.preventDefault(); h0 = Date.now(); hiss.classList.add('on'); ht = setInterval(() => { box.querySelector('#hissT').textContent = ((Date.now() - h0) / 1000).toFixed(1) + ' 秒'; }, 100); };
    const up = () => { if (!h0) return; clearInterval(ht); hiss.classList.remove('on'); const s = (Date.now() - h0) / 1000; h0 = 0; const best = Math.max(LS.get('hiss.best', 0), s); LS.set('hiss.best', best); box.querySelector('#hissT').textContent = `这次 ${s.toFixed(1)} 秒 · 你最长 ${best.toFixed(1)} 秒`; S.count++; };
    hiss.onpointerup = up; hiss.onpointerleave = up; hiss.onpointercancel = up;
    window._lessonStop = stop;
  } else if (p.type === 'hum') {
    const base = LS.get('pitch.voice', 'low') === 'low' ? 48 : 57;
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">琴声每组升高一点，一共 4 组。用「嗯——」跟着哼，觉得吃力就停。</p><button class="btn btn-primary btn-block" id="hGo">开始哼鸣练习</button><a class="btn btn-soft btn-block" href="#/practice/pitch" style="margin-top:10px">用模唱看看哼得准不准</a>`;
    box.querySelector('#hGo').onclick = () => { Sound.stopAll(); playPattern(base); S.count++; CourseState.set(L.id, { practiced: true }); };
  } else if (p.type === 'read') {
    const pool = []; songs.forEach(s => (s.lyrics || '').split('\n').map(x => x.trim()).filter(x => x.length >= 4 && x.length <= 16).slice(0, 6).forEach(x => pool.push({ t: x, from: s.title })));
    const line = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { t: '月亮代表我的心', from: '' };
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">${pool.length ? '从你的歌里挑了一句' : '用这句来练'}${line.from ? '（《' + esc(line.from) + '》）' : ''}，按三步来：</p>
      <div class="read-line">${esc(line.t)}</div>
      ${['像念诗一样，慢慢读一遍', '每个字拉长读，停在字腹上', '带上旋律唱出来'].map((t, i) => `<label class="item" style="align-items:center"><input type="checkbox" class="rd" style="width:24px;height:24px;accent-color:var(--olive)"><div class="grow">${i + 1}. ${t}</div></label>`).join('')}
      <button class="mini-btn" id="rdNext" style="margin-top:8px">换一句</button>`;
    box.querySelectorAll('.rd').forEach(c => c.onchange = () => { if ([...box.querySelectorAll('.rd')].every(x => x.checked)) { toast('三步都做完了'); S.count++; CourseState.set(L.id, { practiced: true }); } });
    box.querySelector('#rdNext').onclick = () => mountLessonPractice(box, L, S, songs);
  } else if (p.type === 'song') {
    box.innerHTML = `<p class="muted" style="margin:0 0 10px">${esc(p.text)}</p>${songs.length ? `<div class="list">${songs.slice(0, 4).map(s => `<a class="row" href="#/learn/${encodeURIComponent(s.id)}"><div class="grow"><div class="t">${esc(s.title)}</div><div class="d">${esc(s.artist || '')}</div></div><span class="chev">›</span></a>`).join('')}</div>` : `<a class="btn btn-primary btn-block" href="#/song-edit/new">添加一首歌</a>`}`;
  }
}
