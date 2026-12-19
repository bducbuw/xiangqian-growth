// Growth 3.0 · 个人中心与备份
function viewMe(){
  const pf = LS.get('profile', {});
  const lastExport = LS.get('lastExport', null), lastAuto = LS.get('lastAuto', null);
  const persisted = LS.get('persisted', null);
  let h = '<div class="topbar"><h1>我的</h1></div>';
  h += '<div class="card"><div class="row"><div style="width:52px;height:52px;border-radius:18px;background:var(--leaf);display:grid;place-items:center;font-size:24px">🌱</div><div class="grow"><h4>' + esc(pf.name || '还没有设置名字') + '</h4><div class="small muted">' + esc(pf.motto || '写一句给自己的话') + '</div></div><button class="btn sm" onclick="profileEdit()">编辑</button></div>'
    + meProgress() + '</div>';
  h += '<div class="card"><h4>数据状态</h4><dl class="kv"><dt>最近手动备份</dt><dd>' + (lastExport ? fmtT(lastExport) : '<span style="color:var(--warn)">还没有导出过</span>') + '</dd><dt>最近自动备份</dt><dd>' + (lastAuto ? fmtT(lastAuto) : '暂无') + '</dd><dt>待审核 AI 结果</dt><dd>' + S.collabs.filter(c => c.state === 'review').length + ' 个</dd><dt>存储方式</dt><dd>保存在本机浏览器' + (persisted === true ? '（已申请长期保存）' : persisted === false ? '（浏览器未允许长期保存）' : '') + '</dd></dl><div class="btns"><button class="btn primary grow" onclick="location.hash=\'#/backup\'">数据备份与恢复</button></div></div>';
  const items = [['🎁','奖励屋','#/reward'],['📚','知识库','#/kb'],['🎨','外观与皮肤','#/reward?t=skins'],['🤖','AI 协作中心','#/ai'],['📘','使用说明','about:help'],['🔄','检查更新（当前 3.0 ' + APP_VER + '）','about:upd'],['ℹ️','关于 Growth','about:about']];
  h += '<div class="card">' + items.map(([ic,l,go]) => '<div class="item" style="cursor:pointer" onclick="meGo(\'' + go + '\')"><span style="font-size:18px">' + ic + '</span><div class="grow t">' + l + '</div><span class="muted small">' + (go.startsWith('soon:') ? '即将开放' : '›') + '</span></div>').join('') + '</div>';
  h += '<div class="foot-note">Growth 3.0 · ' + APP_VER + ' · 数据只保存在这台设备上</div>';
  return h;
}
async function meGo(go){
  if (go.startsWith('#')) return location.hash = go;
  if (go.startsWith('soon:')) return toast(go.slice(5));
  const k = go.slice(6);
  if (k === 'help') return sheet('<h3>使用说明</h3><div class="small" style="line-height:1.8"><b>1. 建目标</b>：目标中心 → 新目标，填名称、日期和每周投入；下面的目标信息选填，导出给 AI 时会自动带上。<br><b>2. 设阶段成果</b>：目标详情 → 阶段成果，设好权重（合计 100%）和最终成果。进度按成果算；还没设阶段成果时，暂按任务完成率算。<br><b>3. 做计划</b>：目标详情 → 目标计划 → 新建草案，添加每天的任务（可以连续重复添加），检查后正式生效。也可以在 AI 协作中心导出时选计划类型：备考类（阶段成果 + 每天任务）或习惯养成类（每天一句打卡和标签，只做记录，打勾照样算连续学习和抽奖券，方法说明可以存进知识库）。<br><b>4. 每天执行</b>：首页按目标列出今天的正式任务，勾选完成；学习任务点开后可以粘贴 AI 整理的 JSON，或选「我已学完，稍后整理」。<br><b>5. 临时任务</b>：计划外的事记在首页临时任务，不影响正式完成率。<br><b>6. 复习</b>：学习内容存进知识库后自动生成挖空题，首页「今日复习」按 1/3/7/15/30/60/90 天安排。知识库和目标的「知识与资料」里有「随机测试」，可选题数和范围，只当自测，不改复习安排，错题可以一键加到明天复习。<br><b>7. 成长档案</b>：每天写复盘，看周、月总结和年度报告。<br><b>8. 奖励屋</b>：每周达成目标得抽奖券，抽实物奖励和皮肤。<br><b>9. 提醒</b>：首页「重要提醒」会直接显示任务逾期、超过 14 天没备份、自动备份失败；其他普通提醒默认折叠。每条可以标记「已处理」或「暂不处理」，当天不再显示，忽略也不会自动修改计划。<br><b>10. 备份</b>：我的 → 数据备份与恢复 → 导出完整备份，存到电脑或网盘。换手机时在新手机导入。<br><br>数据存在本机浏览器里，<b>不要清除这个网站的数据</b>。</div><div class="btns"><button class="btn block" onclick="closeSheet()">知道了</button></div>');
  if (k === 'upd'){ toast('正在检查更新…'); try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.update(); const ks = await caches.keys(); await Promise.all(ks.filter(x => x.startsWith('growth-plus-')).map(x => caches.delete(x))); } catch(e){} setTimeout(() => location.reload(), 600); return; }
  if (k === 'about') return sheet('<h3>关于 Growth 3.0</h3><div class="small" style="line-height:1.8">个人成长与学习管理系统：目标 — 计划 — 执行 — 知识 — 复习 — 复盘 — 奖励。<br><br>已完成：首页、目标中心、计划中心、任务执行、本地数据保存、备份与恢复；知识库与复习；成长档案；奖励屋；AI 协作中心。<br><br>不需要账号，不上传云端，数据只在你的设备上。</div><div class="btns"><button class="btn block" onclick="closeSheet()">关闭</button></div>');
}
function profileEdit(){
  const pf = LS.get('profile', {});
  const box = sheet('<h3>个人资料</h3><label class="f">怎么称呼你</label><input class="i" name="name" value="' + esc(pf.name||'') + '"><label class="f">给自己的一句话</label><input class="i" name="motto" value="' + esc(pf.motto||'') + '"><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn primary grow" data-ok>保存</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = () => { LS.set('profile', formVals(box)); closeSheet(); toast('已保存'); render(); };
}
function viewBackup(){
  const snaps = S.snapshots.slice().sort((a,b) => b.at.localeCompare(a.at));
  const K = {weekly:'周备份', monthly:'月备份', 'pre-restore':'恢复前自动保存', manual:'手动快照'};
  let h = '<div class="topbar"><button class="iconbtn" onclick="location.hash=\'#/me\'">‹</button><h1>数据备份与恢复</h1></div>';
  h += '<div class="alert warn">数据保存在这台手机的浏览器里。清除浏览器数据、卸载浏览器或手机损坏都可能导致丢失，自动备份也存在同一个地方。<b>请定期导出备份，保存到手机之外</b>（电脑、网盘、发给自己）。</div>';
  h += '<div class="card"><h4>手动备份</h4><div class="small muted">导出全部目标、计划、任务和记录，生成一个 JSON 文件。</div><div class="btns"><button class="btn primary grow" onclick="doExport()">导出完整备份</button><button class="btn grow" onclick="doCopyExport()">复制备份文本</button></div></div>';
  h += '<div class="card"><h4>从备份恢复</h4><div class="small muted">先检查文件、预览内容，确认后才恢复。恢复前会自动保存当前数据，出问题可以回滚。</div><div class="btns"><label class="btn grow" style="text-align:center">选择备份文件<input type="file" accept=".json,application/json" style="display:none" onchange="doImportFile(this)"></label><button class="btn grow" onclick="doImportPaste()">粘贴备份文本</button></div></div>';
  h += '<div class="card"><h4>自动备份（本机）</h4><div class="small muted">每周、每月各自动保存一份完整备份，每次打开 App 时检查补齐。保留最近 8 份周备份、12 份月备份，每一份都能单独恢复。</div>'
    + (snaps.length ? snaps.map(s => '<div class="item"><div class="grow"><div class="t">' + K[s.kind] + (s.period ? ' · ' + s.period : '') + '</div><div class="m">' + fmtT(s.at) + ' · ' + snapCount(s.data) + '</div></div><button class="mini" onclick="snapExport(\'' + s.id + '\')">导出</button><button class="mini" onclick="snapRestore(\'' + s.id + '\')">恢复</button></div>').join('') : '<div class="empty">还没有自动备份。有数据后会自动生成。</div>')
    + '<div class="btns"><button class="btn sm" onclick="act(()=>makeSnapshot(\'manual\'),\'已保存一份本机快照\')">立即保存一份本机快照</button></div></div>';
  return h;
}
function snapCount(d){ d = d || {}; return '目标 ' + (d.goals||[]).length + ' · 计划 ' + (d.plans||[]).length + ' · 任务 ' + (d.tasks||[]).length; }
function download(name, text){
  const blob = new Blob([text], {type:'application/json'}); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  // 告诉用户文件去了哪里，并提供直接分享（发到微信、AI App、文件管理）
  setTimeout(() => {
    let file = null; try { file = new File([blob], name, {type:'application/json'}); } catch(e){}
    const canShare = file && navigator.canShare && navigator.canShare({files:[file]});
    const box = sheet('<h3>文件已生成</h3><div class="card" style="box-shadow:none;padding:12px"><div class="small muted">文件名</div><b style="word-break:break-all">' + esc(name) + '</b></div>'
      + '<div class="small">一般保存在手机的<b>「下载」文件夹</b>：打开「文件管理」→「下载」或「最近」，按文件名查找。用浏览器打开时，也可以在浏览器菜单的「下载」里找到。</div>'
      + '<div class="small muted" style="margin-top:6px">' + (canShare ? '找不到的话，用下面的「分享文件」直接发到微信、AI App 或文件管理，最省事。' : '找不到的话，点「复制内容」，再粘贴到 AI 对话框或备忘录。') + '</div>'
      + '<div class="btns">' + (canShare ? '<button class="btn primary grow" data-sh>分享文件</button>' : '') + '<button class="btn grow" data-re>重新下载</button><button class="btn grow" data-cp>复制内容</button></div>');
    const sh = $('[data-sh]', box); if (sh) sh.onclick = async () => { try { await navigator.share({files:[file], title: name}); } catch(e){ if (e.name !== 'AbortError') toast('分享失败，请改用复制', true); } };
    $('[data-re]', box).onclick = () => { const b = document.createElement('a'); b.href = URL.createObjectURL(blob); b.download = name; document.body.appendChild(b); b.click(); b.remove(); };
    $('[data-cp]', box).onclick = async () => { try { await navigator.clipboard.writeText(text); toast('已复制全部内容'); } catch(e){ toast('复制失败', true); } };
  }, 350);
}
async function doExport(){
  try { const data = await dbDump(); const txt = JSON.stringify(buildExport(data), null, 1);
    download('growth-plus-backup-' + today() + '.json', txt); LS.set('lastExport', nowISO()); render();
  } catch(e){ toast('导出失败：' + e.message, true); }
}
async function doCopyExport(){
  try { const data = await dbDump(); await navigator.clipboard.writeText(JSON.stringify(buildExport(data))); LS.set('lastExport', nowISO()); toast('已复制，请粘贴保存到备忘录或发给自己'); render(); }
  catch(e){ toast('复制失败：' + e.message + '。可以改用「导出完整备份」', true); }
}
async function snapExport(id){ const s = S.snapshots.find(x => x.id === id); download('growth-plus-' + s.kind + '-' + s.at.slice(0,10) + '.json', JSON.stringify(buildExport(s.data), null, 1)); toast('已导出这份备份'); }
function doImportFile(inp){ const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => previewRestore(r.result); r.onerror = () => toast('读取文件失败', true); r.readAsText(f); inp.value = ''; }
async function doImportPaste(){ const v = await promptBox('粘贴备份文本', '把之前复制的备份内容粘贴到这里', '', true); if (v) previewRestore(v); }
function previewRestore(text){
  let obj; try { obj = JSON.parse(text); } catch(e){ return sheet('<h3>无法恢复</h3><div class="alert danger">文件不是有效的 JSON：' + esc(e.message) + '</div><div class="small">当前数据没有任何改动。</div><div class="btns"><button class="btn block" onclick="closeSheet()">关闭</button></div>'); }
  const errs = validateBackup(obj);
  if (errs.length) return sheet('<h3>无法恢复</h3><div class="alert danger">' + errs.map(esc).join('<br>') + '</div><div class="small">当前数据没有任何改动。</div><div class="btns"><button class="btn block" onclick="closeSheet()">关闭</button></div>');
  confirmRestore(obj.data, '备份文件（导出于 ' + fmtT(obj.exportedAt) + '）');
}
function snapRestore(id){ const s = S.snapshots.find(x => x.id === id); confirmRestore(s.data, '本机备份（' + fmtT(s.at) + '）'); }
function confirmRestore(data, label){
  const box = sheet('<h3>确认恢复</h3><div class="small">来源：' + esc(label) + '</div><div class="card" style="box-shadow:none"><b class="small">将恢复的内容</b><div class="small">' + snapCount(data) + ' · 记录 ' + (data.events||[]).length + ' 条 · 临时任务 ' + (data.temps||[]).length + '</div><b class="small" style="display:block;margin-top:6px">当前数据</b><div class="small">' + snapCount(S) + '</div></div>'
    + (data.goals||[]).slice(0,8).map(g => '<div class="small">· ' + esc(g.name) + '</div>').join('')
    + '<div class="alert warn" style="margin-top:10px">恢复会用备份替换当前全部数据。恢复前会自动保存一份当前数据，可以随时回滚。</div><div class="btns"><button class="btn grow" data-x>取消</button><button class="btn danger grow" data-ok>确认恢复</button></div>');
  $('[data-x]', box).onclick = () => closeSheet();
  $('[data-ok]', box).onclick = async () => {
    closeSheet();
    try {
      await makeSnapshot('pre-restore', '恢复前自动保存');
      await dbReplaceAll(data); await loadAll();
      toast('恢复成功：' + snapCount(S)); location.hash = '#/home'; render();
    } catch(e){ toast('恢复失败：' + e.message + '。当前数据已在恢复前保存，可在自动备份列表里回滚', true); await loadAll(); render(); }
  };
}

function meProgress(){
  const gs = activeGoals(), ps = gs.map(g => goalProgress(g.id));
  const tot = gs.length ? Math.round(ps.reduce((a,b) => a + b, 0) / gs.length) : 0;
  const done = S.tasks.filter(t => t.status === 'done').length, days = new Set(S.events.map(e => e.at.slice(0,10))).size;
  let h = '<div style="margin-top:14px;padding:14px;border-radius:16px;background:var(--leaf2)"><div class="row" style="align-items:baseline"><b class="grow">总进度</b><b style="font-size:26px;color:var(--forest)">' + tot + '%</b></div><div class="bar" style="height:12px;margin-top:6px;background:#fff"><i style="width:' + tot + '%"></i></div><div class="small muted" style="margin-top:6px">' + gs.length + ' 个进行中目标的平均进度</div></div>';
  h += gs.map((g, i) => '<div style="margin-top:12px;cursor:pointer" onclick="location.hash=\'#/goal/' + g.id + '\'"><div class="row small"><span class="grow">' + esc(g.name) + '</span><b>' + ps[i] + '%</b></div><div class="bar" style="height:6px;margin-top:4px"><i style="width:' + ps[i] + '%"></i></div></div>').join('');
  return h + '<div class="small muted" style="margin-top:14px;text-align:center">累计完成 ' + done + ' 个任务 · 已记录 ' + days + ' 天</div>';
}
