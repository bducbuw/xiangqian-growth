/* 音频自动压缩：优先 mediabunny（WebCodecs 硬件编码，AAC/Opus），不支持时用 lamejs 转 MP3（128 kbps）。
 * 只在需要时加载库；压缩后只保留压缩版。 */
const AudioCompress = (() => {
  const SMALL = 12 * 1048576;               // 已经是有损格式且小于 12MB 的不再压缩
  const LOSSY = /^(mp3|m4a|aac|ogg|oga|opus|webm|amr|wma)$/;
  const BITRATE = 128000;
  let mbPromise = null, lamePromise = null;

  function baseName(n) { return (n || '音频').replace(/\.[^.]+$/, ''); }
  function needs(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    return !(LOSSY.test(ext) && file.size <= SMALL);
  }
  function loadMB() { if (!mbPromise) mbPromise = import('../vendor/mediabunny.min.mjs').catch(e => { mbPromise = null; throw e; }); return mbPromise; }
  function loadLame() {
    if (window.lamejs) return Promise.resolve(window.lamejs);
    if (!lamePromise) lamePromise = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/lame.min.js'; s.onload = () => window.lamejs ? res(window.lamejs) : rej(new Error('lamejs 加载失败')); s.onerror = () => { lamePromise = null; rej(new Error('压缩组件下载失败，请检查网络')); }; document.head.appendChild(s); });
    return lamePromise;
  }

  async function withMediabunny(file, onProgress) {
    if (typeof AudioEncoder === 'undefined') throw new Error('no-webcodecs');
    const M = await loadMB();
    let fmt, codec, type, ext;
    if (await M.canEncodeAudio('aac', { bitrate: BITRATE })) { fmt = new M.Mp4OutputFormat(); codec = 'aac'; type = 'audio/mp4'; ext = 'm4a'; }
    else if (await M.canEncodeAudio('opus', { bitrate: BITRATE })) { fmt = new M.WebMOutputFormat(); codec = 'opus'; type = 'audio/webm'; ext = 'webm'; }
    else throw new Error('no-encoder');
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    const output = new M.Output({ format: fmt, target: new M.BufferTarget() });
    const conv = await M.Conversion.init({ input, output, video: { discard: true }, audio: { codec, bitrate: BITRATE, forceTranscode: true }, showWarnings: false });
    if (!conv.isValid) throw new Error('invalid');
    conv.onProgress = p => onProgress && onProgress(p);
    await conv.execute();
    const buf = output.target.buffer;
    if (!buf || !buf.byteLength) throw new Error('empty');
    return { blob: new Blob([buf], { type }), ext, method: codec.toUpperCase() };
  }

  async function withLame(file, onProgress) {
    const lame = await loadLame();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    let audio;
    try { audio = await ctx.decodeAudioData(await file.arrayBuffer()); }
    finally { try { ctx.close(); } catch (e) {} }
    const ch = Math.min(2, audio.numberOfChannels), sr = audio.sampleRate;
    const enc = new lame.Mp3Encoder(ch, sr, 128);
    const L = audio.getChannelData(0), R = ch > 1 ? audio.getChannelData(1) : null;
    const total = L.length, step = 1152, parts = [];
    const toI16 = (src, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const x = Math.max(-1, Math.min(1, src[i])); o[i - a] = x < 0 ? x * 32768 : x * 32767; } return o; };
    for (let i = 0, n = 0; i < total; i += step, n++) {
      const end = Math.min(total, i + step);
      const out = R ? enc.encodeBuffer(toI16(L, i, end), toI16(R, i, end)) : enc.encodeBuffer(toI16(L, i, end));
      if (out.length) parts.push(new Uint8Array(out));
      if (n % 400 === 0) { onProgress && onProgress(i / total); await new Promise(r => setTimeout(r, 0)); }
    }
    const last = enc.flush(); if (last.length) parts.push(new Uint8Array(last));
    onProgress && onProgress(1);
    return { blob: new Blob(parts, { type: 'audio/mpeg' }), ext: 'mp3', method: 'MP3' };
  }

  /* 返回 { file, compressed, method, before, after } */
  async function run(file, onProgress) {
    if (!needs(file)) return { file, compressed: false, before: file.size, after: file.size };
    let r = null, err1 = null;
    try { r = await withMediabunny(file, onProgress); } catch (e) { err1 = e; }
    if (!r) {
      try { r = await withLame(file, onProgress); }
      catch (e) { throw new Error(e && e.name === 'EncodingError' ? '这个音频格式手机解不开，请换成 mp3、m4a、flac 或 wav' : (e.message || '压缩失败')); }
    }
    if (r.blob.size >= file.size) return { file, compressed: false, before: file.size, after: file.size };
    const out = new File([r.blob], baseName(file.name) + '.' + r.ext, { type: r.blob.type });
    return { file: out, compressed: true, method: r.method, before: file.size, after: out.size };
  }
  return { run, needs };
})();
