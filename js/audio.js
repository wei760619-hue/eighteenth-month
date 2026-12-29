// 配樂與語音。音樂以 <audio> 播放並交叉淡接；語音包在 assets/voice/<角色>_<階段>.js，第一次用到才載入；索引依角色分開，因為每個人的台詞都不同。
const VOICE = {};
const Sound = (() => {
  const KEY = 'lovesgame.sound'; let set = { m: .7, v: 1 };
  try { set = { ...set, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 使用預設音量 */ }
  let last = 0, ctx, an, gain, freq, want = null, on = -1, open = false, duck = 1, now = null, timer = 0;
  const box = [0, 1].map(() => { const a = new Audio(); a.loop = true; a.preload = 'none'; a.dataset.g = 0; return a; });
  const hash = s => { let x = 2166136261; for (const c of s.replace(/喲/g, '哟')) /* 錄音時的寫法 */ x = Math.imul(x ^ c.codePointAt(0), 16777619) >>> 0; return x.toString(36); };
  function tick() { // 淡入淡出
    const now_ = performance.now(), s = Math.min(8, Math.max(1, (now_ - last) / 40)) * .03; last = now_; let busy = false; box.forEach((a, i) => { const g = +a.dataset.g, t = i === on && set.m > 0 ? 1 : 0, n = Math.abs(t - g) < s ? t : g + Math.sign(t - g) * s; a.dataset.g = n; const v = Math.min(1, n * n * set.m * duck), d = v - a.volume; a.volume = Math.abs(d) < s ? v : Math.min(1, Math.max(0, a.volume + Math.sign(d) * s)); if (n !== t || Math.abs(d) >= s) busy = true; if (!n && !a.paused) a.pause(); });
    if (!busy) { clearInterval(timer); timer = 0; }
  }
  const run = () => { if (!timer) { last = performance.now(); timer = setInterval(tick, 40); } };
  function music(n) {
    want = n; if (!open || !set.m) return; const src = `assets/music/${n}.mp3`;
    if (on < 0 || box[on].getAttribute('src') !== src) { on = on < 0 ? 0 : 1 - on; const a = box[on]; if (a.getAttribute('src') !== src) a.src = src; a.dataset.g = 0; a.volume = 0; }
    box[on].play().catch(() => {}); run();
  }
  function unlock() { // 瀏覽器規定要先有點擊或按鍵才能出聲
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    if (open) { if (want && set.m && on >= 0 && box[on].paused) box[on].play().catch(() => {}); return; } open = true;
    for (const x of box) { x.src = 'assets/music/daily.mp3'; x.volume = 0; x.play().then(() => { if (x !== box[on]) x.pause(); }).catch(() => {}); } // iOS：每個播放器都要在點擊當下啟動過，之後才能自動換曲
    const C = window.AudioContext || window.webkitAudioContext; if (C) { ctx = new C(); gain = ctx.createGain(); an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .35; freq = new Uint8Array(an.frequencyBinCount); an.connect(gain); gain.connect(ctx.destination); gain.gain.value = set.v; }
    if (want) music(want);
  }
  for (const e of ['pointerup', 'click', 'keydown', 'touchend']) addEventListener(e, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { box.forEach(a => a.pause()); ctx?.suspend(); } else if (open) { ctx?.resume(); if (want) music(want); } });

  const jobs = {}, js = f => jobs[f] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `assets/voice/${f}.js`; s.onload = ok; s.onerror = () => { delete jobs[f]; no(Error(f)); }; document.head.append(s); });
  const pack = (id, k) => { const n = VOICE.index?.[id]?.[k]; return n === undefined ? null : `${id}_${VOICE.stages[n]}`; };
  const warm = (id, raws) => { if (set.v) new Set(raws.filter(r => /^n[.:]/.test(r)).map(r => pack(id, hash(r)))).forEach(p => p && js(p).catch(() => {})); };
  function stop() { const n = now; now = null; if (n) { try { n.node.onended = null; n.node.stop(); } catch { /* 已停止 */ } n.done(); } duck = 1; run(); }
  async function say(id, raw) { // 回傳 { dur, end }；沒有語音時回傳 null
    stop(); if (!ctx || !set.v) return null; const k = hash(raw), p = pack(id, k); if (!p) return null;
    try {
      await Promise.race([js(p), new Promise((_, no) => setTimeout(() => no(Error('slow')), 1800))]); const b = VOICE[p]?.[k]; if (!b) return null;
      const buf = await ctx.decodeAudioData(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer), node = ctx.createBufferSource(); node.buffer = buf; node.connect(an);
      let done; const end = new Promise(r => { done = r; }), me = { node, done }; node.onended = () => { if (now === me) { now = null; duck = 1; run(); } done(); };
      return { dur: buf.duration, end, play() { stop(); now = me; duck = .5; run(); node.start(); setTimeout(() => { if (ctx.state !== 'running') done(); }, buf.duration * 1000 + 800); } };
    } catch { return null; }
  }
  function lips() { // 依頻譜估計張口與圓唇：[開口, 圓唇]
    if (!now || !an) return [0, 0]; an.getByteFrequencyData(freq); const hz = ctx.sampleRate / an.fftSize, band = (a, b) => { let s = 0, i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i <= i1; i++) s += freq[i]; return s / (i1 - i0 + 1) / 255; };
    const lo = band(180, 480), mid = band(600, 1300), hi = band(1700, 3200), e = Math.max(0, Math.max(lo, mid) - .34) * 2.1, open_ = Math.min(1, e * (.35 + 1.5 * Math.max(0, mid - lo * .62) + .5 * hi)), round = Math.min(1, e * Math.max(0, 1.25 * lo - mid * .75 - hi * .55) * 1.7);
    return [Math.min(1, open_ * 1.25), round];
  }
  function ping(door) { // 訊息聲與門鈴：兩個柔和的音
    if (!ctx || !set.m) return; const t = ctx.currentTime;
    (door ? [[659, 0], [523, .5]] : [[784, 0], [988, .09]]).forEach(([f, d]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((door ? .16 : .06) * set.m, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + (door ? 1.4 : .35)); o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 1.5); });
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* 僅本次有效 */ } };
  const has = (id, raw) => !!pack(id, hash(raw));
  return { music, say, stop, has, warm, lips, ping, unlock, get set() { return set; }, volume(k, v) { set[k] = v; save(); if (k === 'v') { if (gain) gain.gain.value = v; if (!v) stop(); } else if (v && want) music(want); run(); }, get state() { return { open, on, now: !!now, src: box[on]?.getAttribute('src'), vol: box[on]?.volume, paused: box[on]?.paused }; } };
})();
