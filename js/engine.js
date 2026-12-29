// 遊戲規則，不碰畫面，可在 Node 單獨測試
const Engine = (() => {
  const MONTHS = 18, MAX_MET = 3;
  const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
  const char = id => CHARS.find(c => c.id === id);
  const plot = id => PLOTS.find(p => p.id === id);
  const job = s => JOBS[s.cfg.job], pers = s => PERS.find(p => p.id === s.cfg.pers);

  // ── 各角色專屬劇本 ──
  // 純文字格式：#編號 @場景 覆寫同編號劇情；#編號＋活動（如 #11home）是那個活動專用的版本；#b1〜#b6 標題 @場景 為曖昧節拍；#friend、#daily 為固定台詞。
  // 每段先是台詞，再以 > 依序寫出各選項的反應（| 分行，空白沿用原本），[ ] 可改選項文字，前面可加語氣；#編號後面可以寫自己的標題；~ 之後為第二段，~ @場景 可換地點。
  const RT = {};
  function route(id) {
    if (RT[id]) return RT[id];
    const R = RT[id] = {}; let cur, sec;
    for (const l of (ROUTES[id] || '').split('\n')) {
      if (!l) continue;
      const h = /^#(\w+)(?: ([^@]+?))?(?: @(\w+))?$/.exec(l);
      if (h) { cur = R[h[1]] = { t: h[2], bg: h[3], p: [sec = { x: [], o: [] }] }; continue; }
      const t = /^~(?: @(\w+))?$/.exec(l);
      if (t) { cur.p.push(sec = { bg: t[1], x: [], o: [] }); continue; }
      const o = /^>(?:(\w+)(?=\[))?(?:\[(.+?)\](?!」))?(.*)$/.exec(l);
      if (o) sec.o.push({ tone: o[1], q: o[2], r: o[3] }); else sec.x.push(...l.split('|'));
    }
    return R;
  }
  // 把共用的劇情結構，換成這位角色在這個活動裡的情境、場景、台詞與反應
  function script(p, id, act) {
    const v = p.v?.[act], R = route(id), r = v && R[p.id + act] || R[p.id]; if (!r) return p;
    if (v) { const q = (o, w) => o.map((k, i) => [k[0], w[i], ...k.slice(2)]); p = { ...p, t: v.t, bg: v.bg, bg2: v.bg2, o: q(p.o, v.o), o2: q(p.o2, v.o2) }; }
    const [a, b] = r.p, lead = p.lead?.[act], bg = r.t && r.bg || p.at?.[act] || r.bg || p.bg, mix = (o, w) => w && o ? o.map((q, i) => { const n = w.o[i]; return n ? [n.tone || q[0], n.q || q[1], q[2], q[3], n.r || q[4], q[5]] : q; }) : o;
    return { ...p, t: r.t || p.t, bg, bg2: b?.bg || p.bg2 || bg, x: lead ? [lead, ...a.x] : a.x, o: mix(p.o, a), x2: b ? b.x : p.x2, o2: mix(p.o2, b) };
  }
  // 曖昧節拍：見面次數越多、好感越高，距離越近。這次見面之後若輪到下一拍就回傳
  function beat(s, id, asked) {
    const r = s.rel[id]; if (!r || r.over || r.quiet || r.pre || r.stage > 3) return null;
    if (r.slow && s.m - r.slow < 2) return null; // 你說過不要，先停下來
    const b = r.b || 0, due = r.stage === 1 ? [true, r.n >= 1, r.n >= 2 && r.aff >= 22, r.n >= 3 && r.aff >= 30][b] : b < 5 || b === 5 && (r.n >= 1 || r.stage === 3);
    if (!due) return null;
    const k = r.stage === 1 ? b + 1 : Math.max(5, b + 1), e = beatOf(id, k, r.stage === 1 ? 'flirt' : 'love'); if (!e) return null;
    if (r.slow && !asked) return { ask: 1 }; // 上次你說不要，這次要先問過你
    r.slow = 0; r.b = k;
    return e;
  }
  function beatOf(id, k, s = k < 5 ? 'flirt' : 'love') {
    const e = route(id)['b' + k]; if (!e) return null;
    return { id: 'b' + k, s, t: e.t, bg: e.bg || 'city', x: e.p[0].x, o: e.p[0].o.map((o, i) => [o.tone, o.q, i ? 1 : 3, i ? 3 : 1, o.r]) };
  }
  // ── 專屬主線 ──（js/dreams.js）四章：d1 夢想的由來 → 劇情 29「夢想清單」→ d2 難關 → d3w 實現／d3l 沒有實現
  const DM = {}, CHAPTER = 29, DREAM = 7; // DREAM：夢想要實現，需要推進幾分
  const SOLID = { warm: [6, 6], roman: [8, 4], fun: [7, 3], bold: [7, 4], calm: [4, 8], free: [3, 5] };
  function dreamOf(id) {
    if (DM[id]) return DM[id]; const D = DM[id] = { trip: [] }; let p, k;
    for (const l of DREAMS[id].trim().split('\n')) {
      let h;
      if (l[0] === '!') [D.name, D.won, D.lost] = l.slice(1).split('|');
      else if (h = /^#(\w+) (.+) @(\w+)$/.exec(l)) { p = D[h[1]] = { id: h[1], s: { d1: 'flirt', d2: 'trial' }[h[1]] || 'love', song: { d1: 'sweet', d2: 'trial', d3w: 'theme', d3l: 'sad' }[h[1]], t: h[2], bg: h[3], bg2: h[3], x: [], o: [] }; k = ''; }
      else if (h = /^~(?: @(\w+))?$/.exec(l)) { p.bg2 = h[1] || p.bg; p.x2 = []; p.o2 = []; k = '2'; }
      else if (h = /^>([a-z]+)(\d?) (.+?)=(.+)$/.exec(l)) { const n = +h[2] || 0, sk = STATS[h[1]], [a, t] = sk ? [8, 6] : SOLID[h[1]]; p['o' + k].push([sk ? 'skill' : h[1], h[3], Math.round((a - n) * .5), Math.round(t * .5), h[4], { dm: n, ...(sk ? { skill: h[1], need: [h[1], 55] } : {}) }]); }
      else if (h = /^\$(\w+) ?(.*)$/.exec(l)) { p = null; k = h[1]; if (k === 'trip') { if (h[2]) D.trip.push(...h[2].split('|')); } else D[k + 'T'] = h[2]; }
      else if (p) p['x' + k].push(...l.split('|')); else if (k === 'trip') D.trip.push(...l.split('|'));
    }
    for (const q of ['d1', 'd2', 'd3w', 'd3l']) for (const o of ['o', 'o2']) if (!D[q][o]?.length) D[q][o] = null;
    return D;
  }
  const TRIP = { f1: 'sunset', f2: 'city', f3: 'rain', f4: 'sunset', f5: 'train', m1: 'city', m2: 'sunset', m3: 'sunset', m4: 'sunset', m5: 'city' }; // 長途旅行的場景
  const tripOf = id => ({ id: 'trip', s: 'love', t: '長途旅行', bg: TRIP[id], song: 'theme', x: dreamOf(id).trip, o: null });
  // 主線現在走到哪裡：r.c 看完第幾章、r.dm 夢想推進、r.cm 上一章是第幾個月、r.dream 結果
  function chapter(s, id) {
    const r = s.rel[id]; if (!r || r.over || r.quiet || r.ask || s.chat?.[id]?.mad) return null;
    if (!r.c && r.u?.includes(CHAPTER)) { r.c = 2; r.cm = s.m; } // 主線出現之前就看過「夢想清單」的進度
    const c = r.c || 0, gap = s.m - (r.cm || 0), D = dreamOf(id), at = c === 0 ? (r.pre ? s.m >= 2 : r.stage >= 2 || (r.v || 0) >= 2) && 'd1' : c === 2 ? gap >= (s.m >= 15 ? 1 : 2) && r.stage >= 2 && 'd2' : c === 3 ? gap >= (s.m >= 16 ? 1 : 3) && r.stage >= 3 && ((r.dm || 0) >= DREAM ? 'd3w' : 'd3l') : '';
    return at ? D[at] : null;
  }
  // 還沒輪到下一章時，要做什麼才會往前
  function ahead(s, id) {
    const r = s.rel[id], c = r?.c || 0; if (!r || r.over || r.dream) return '';
    return c === 0 ? '再多見幾次面，{ta}會跟你說一件事。' : c === 1 ? r.stage < 2 ? '在一起之後，{ta}會把那本筆記本拿給你看。' : '下一次約會，{ta}會把那本筆記本拿給你看。' : c === 2 ? '那本筆記本之後，{ta}需要一點時間準備。' : r.stage < 3 ? '等你們走得更深，就會知道結果。' : '結果快要揭曉了。';
  }
  function dreamt(s, id, p, fxs) { // 演完一章
    const r = s.rel[id]; r.dm = (r.dm || 0) + fxs.reduce((n, f) => n + (f.dm || 0), 0);
    r.last = s.m; r.v = (r.v || 0) + 1; r.cm = s.m; r.c = { d1: 1, d2: 3 }[p.id] || 4;
    if (r.c === 4) { r.dream = p.id === 'd3w' ? 'won' : 'lost'; r.aff = clamp(r.aff + 2); r.tr = clamp(r.tr + 2); }
  }
  // 沒有選項的固定場面
  const fixed = (id, k) => k === 'wedding'
    ? { id: k, s: 'wed', t: '婚禮', bg: 'wedding', song: 'wedding', x: ['幾個月後，陽光很好的一天。{n}從花拱門的另一端，朝你走來。', 'n.smile:{vow}', '戒指套上手指的那一刻，全場歡呼。你知道，故事在這裡並沒有結束，它才剛換了一章。'], o: null }
    : { id: k, s: 'flirt', t: '友達以上', bg: 'park', song: 'theme', x: ['這一天的最後，你們並肩走了很久，話題繞來繞去，始終沒有碰到那一句。', ...own(id, 'friend'), '{ta}說這句話的時候，看著前方。你忽然明白，有些距離，是溫柔地停下來的。'], o: null };

  // ── 回憶 ──
  // 一則回憶：{ w 角色, p 劇情編號｜b1〜b6｜v1〜v2 來訪｜wedding｜friend, a 活動, o 選了第幾個, y 自己說的話與對方的反應, m 第幾個月, b 親近程度, c 主角設定 }。文字不存，需要時從劇本重組
  const sceneOf = m => typeof m.p === 'number' ? (plot(m.p) && script(plot(m.p), m.w, m.a)) : /^b\d$/.test(m.p) ? beatOf(m.w, +m.p[1]) : /^v\d$/.test(m.p) ? Chat.visitOf(m.w, m.p) : /^d\d/.test(m.p) ? dreamOf(m.w)[m.p] : m.p === 'trip' ? tripOf(m.w) : fixed(m.w, m.p);
  const shotKey = m => m.p + (typeof m.p === 'number' && plot(m.p)?.v ? (plot(m.p).v[m.a] ? m.a : 'work') : ''); // 照片檔名：assets/photos/<角色>_<shotKey>.webp
  const memKey = m => m.w + ':' + shotKey(m);
  function remember(L, m) { const k = memKey(m), i = L.findIndex(x => memKey(x) === k); if (i >= 0) L.splice(i, 1); L.push(m); return m; }
  // 這則回憶裡實際聽到的台詞，以及其中最有表情的一句（拿來當照片）
  const FEEL = { shy: 5, laugh: 4, smile: 3.4, surprised: 3, sad: 3, angry: 2.4, calm: 1 };
  function moment(m) {
    const p = sceneOf(m); if (!p) return null;
    const parts = [[p.bg, p.x, p.o], [p.bg2 || p.bg, p.x2, p.o2]].filter(q => q[1]).map(([bg, x, o], i) => ({ bg, x, o: o && (m.y?.[i] ? [o[m.o[i]][0], m.y[i][0], 0, 0, m.y[i][1]] : o[m.o[i]]) }));
    let best = null, n = 0;
    for (const q of parts) for (const l of [...q.x, ...(q.o ? q.o[4].split('|') : [])]) {
      const h = /^n(?:\.(\w+))?:(.*)$/.exec(l); if (!h) continue;
      const v = FEEL[h[1] || 'calm'] + (h[2].length < 6 ? -2 : h[2].length > 46 ? -.8 : 0) - (h[2].includes('{vow}') && m.p !== 'wedding' ? 4 : 0) + n++ * .25;
      if (!best || v > best.v) best = { v, ex: h[1] || 'calm', raw: l, t: h[2], bg: q.bg };
    }
    return { t: p.t, p, parts, id: shotKey(m), sc: p.x.filter(l => !/^[nk](\.\w+)?:/.test(l)).slice(p.lead?.[m.a] ? 1 : 0)[0], ex: best?.ex || 'calm', raw: best?.raw, q: best?.t, bg: best?.bg || p.bg, picks: parts.map(q => q.o?.[1]).filter(Boolean) };
  }
  // 相簿出現之前就開始的進度：用當時記下的選擇，把回憶補回來
  function recall(s) {
    const out = [], G = [];
    for (const l of s.log) { const g = G[G.length - 1]; if (g && g.p === l.p && g.w === l.w && g.t.length < 2 && !/^b/.test(l.p)) g.t.push(l.t); else G.push({ p: l.p, w: l.w, m: l.m, t: [l.t] }); }
    for (const g of G) {
      const find = p => [p?.o, p?.o2].filter(Boolean).slice(0, g.t.length).map((o, i) => o.findIndex(q => q[1] === g.t[i]));
      const num = typeof g.p === 'number', P = num && plot(g.p); if (num && !P) continue;
      for (const a of num ? [...P.p, ...ACTS.map(x => x.id).filter(x => !P.p.includes(x))] : [null]) {
        const c = { w: g.w, p: g.p, a, o: [], m: g.m, b: num ? 0 : +g.p[1], c: s.cfg }, o = find(sceneOf(c));
        if (o.length !== g.t.length || o.includes(-1)) continue;
        c.o = o; remember(out, c); break;
      }
    }
    return out;
  }
  const own = (id, k) => route(id)[k]?.p[0].x || [];
  const heat = r => !r || r.over ? 0 : Math.min(1, (r.stage >= 2 && !r.pre ? Math.max(5, r.b || 0) : r.b || 0) / 6); // 親近程度 0〜1

  // 星座契合：以黃道間隔計算（同星座、三分相、六分相加成，四分相磨合）
  function compat(a, b) {
    const d = Math.abs(SIGNS.findIndex(x => x[0] === a) - SIGNS.findIndex(x => x[0] === b)), k = Math.min(d, 12 - d);
    return [1.1, 1, 1.12, .9, 1.2, .95, 1.05][k];
  }

  function newGame(cfg) {
    const s = { v: 1, cfg, m: 1, cal: 11, st: { ch: 40, wi: 40, hp: 45, mo: 40, md: 60 }, rel: {}, wedId: null, used: [], log: [], lie: 0, seenAct: 0 };
    const add = o => { for (const k in o) s.st[k] = clamp(s.st[k] + o[k]); };
    add(job(s).st);
    add({ wi: Math.round((cfg.age - 25) * .7), mo: Math.round((cfg.age - 25) * .8), hp: -Math.round((cfg.age - 25) * .5) });
    if (cfg.kid) add({ mo: -6, md: 4 });
    if (cfg.mar === 'married') {
      s.wedId = cfg.spouse;
      s.rel[cfg.spouse] = { aff: 46, tr: 46, stage: 5, n: 0, last: 0, pre: true, u: [] };
    }
    return s;
  }

  // 日曆：新故事從十一月開始；舊進度沿用四月
  const month = s => ((s.cal || 4) + s.m - 2) % 12 + 1;
  const open = s => active(s).filter(k => !s.rel[k].quiet); // 還有在往來的人
  // 能力選項：寫在 js/skills.js，只出現在那段劇情的第二個決定；一輪最多五次
  const NEED = { 1: 52, 2: 57, 3: 62, 5: 66 }, skillOf = (p, id) => typeof SKILLS !== 'undefined' && !/^[bv]/.test(p.id) && SKILLS[id]?.[p.id];
  function skill(s, id, p) {
    const k = skillOf(p, id), r = s.rel[id], o = p.o2 || p.o; if (!k || !r || !o || (s.sk || 0) >= 5) return null;
    const v = o.map(q => [q[2], q[3]]).sort((a, b) => b[0] + b[1] - a[0] - a[1])[1] || [6, 6];
    return ['skill', k.t, ...v, k.r, { skill: k.k, need: [k.k, NEED[r.stage] || 60] }];
  }
  const active = s => Object.keys(s.rel).filter(k => !s.rel[k].over);
  const dating = s => active(s).filter(k => s.rel[k].stage >= 2);
  const lovers = s => dating(s).filter(k => k !== s.wedId);
  const pool = s => CHARS.filter(c => c.g !== s.cfg.g && !s.rel[c.id]);

  function condOk(s, p, id) {
    const c = p.c || {}, past = s.cfg.mar !== 'single';
    return !(c.kid && !s.cfg.kid) && !(c.past && !past) && !(c.age && s.cfg.age < c.age) && !(c.multi && dating(s).length < 2)
      && !(p.id === 49 && ![1, 2].includes(month(s))) && !(p.id === 50 && id && !s.rel[id]?.pre && !(s.m - (s.rel[id]?.wm || 99) >= 12)); // 過年只在一、二月；紀念日要真的滿一年
  }

  const AIM = [76, 66]; // 走到求婚需要的好感與信任；信任不夠，會先走到「最後通牒」
  // 決定這次活動會發生的劇情。回傳 {plot, who}、{friend, who} 或 {solo}
  function pick(s, act, who, rand = Math.random, seen = []) {
    // 只挑「這個活動裡真的會發生」的劇情。done：跟這個人演過的，不會再演；別人演過的排到最後
    const best = (stage, id, done) => {
      const L = PLOTS.filter(p => p.s === stage && !p.fixed && !p.first && p.id !== CHAPTER && p.p.includes(act) && !done.includes(p.id) && (!p.after || done.includes(p.after)) && condOk(s, p, id));
      const score = p => (p.pri || 0) * 10 + (s.used.includes(p.id) ? 0 : 12) + (p.lead?.[act] ? 0 : 3) + (seen.includes(p.id) ? 0 : 3) + (id && (s.sk || 0) < 5 && skillOf(p, id) ? 3 : 0) + rand() * 6;
      return L.map(p => [score(p), p]).sort((a, b) => b[0] - a[0]);
    };
    if (!who) {
      const met = open(s).filter(k => k !== s.wedId).length;
      if (met >= MAX_MET || !pool(s).length) return { solo: 1 };
      const L = best('meet', null, s.used);
      if (!L.length) return { solo: 1 };
      const c = pool(s);
      return { plot: L[0][1], who: c[Math.floor(rand() * c.length)].id };
    }
    const r = s.rel[who];
    if (r.ask && r.stage >= 2 && dating(s).length > 1) return { plot: plot(s.wedId && s.wedId !== who ? 44 : 36), who }; // 對方已經知道了，這次見面一定會談
    let stage = { 1: 'flirt', 2: 'love', 3: 'trial', 5: 'wed' }[r.stage];
    if (r.stage === 1) {
      if (!r.n) return { plot: plot(11), who };
      if (r.n >= 3 && r.aff >= 36) return { plot: plot(20), who };
      if (r.n >= 5) return { friend: 1, who };
    }
    if (r.stage === 2 && r.n >= 2 && s.wedId && s.wedId !== who) return { plot: plot(44), who };
    if (r.stage === 2 && r.n >= 3) { r.stage = 3; r.n = 0; stage = 'trial'; }
    if (r.stage === 3 && r.n >= 3) {
      if (s.wedId && s.wedId !== who) return { plot: plot(44), who };
      if (!s.used.includes(42) && !r.ld && (act === 'work' || act === 'travel')) return { plot: plot(42), who };
      if (r.aff >= AIM[0] && r.tr >= AIM[1]) return { plot: plot(41), who };
      return { plot: plot(43), who };
    }
    if (r.c === 1 && r.stage >= 2 && (r.n >= 1 || r.stage !== 2) && plot(CHAPTER).p.includes(act)) return { plot: plot(CHAPTER), who }; // 主線第二章
    const L = best(stage, who, r.u || (r.u = [...s.used]));
    if (!L.length && r.stage === 1 && r.n >= 3) return { friend: 1, who };
    return L.length ? { plot: L[0][1], who } : { daily: 1, who };
  }

  // 進行活動本身的能力變化
  function doAct(s, act, solo) {
    const a = ACTS.find(x => x.id === act), d = {};
    for (const k in a.fx) d[k] = a.fx[k];
    if (act === 'work') { d.mo = Life.pay(s); d.md += Life.ease(s); } Life.gain(s, act);
    if (solo) for (const k in d) if (d[k] > 0 && k !== 'mo') d[k] = Math.round(d[k] * 1.6);
    if (act === 'home' && s.cfg.kid) d.md = (d.md || 0) + 3;
    for (const k in d) { const v = s.st[k]; s.st[k] = clamp(v + d[k]); d[k] = s.st[k] - v; } // 回傳實際的變化
    return d;
  }

  function meet(s, id) { s.rel[id] = { aff: Life.perk(s, 'ch') ? 19 : 14, tr: 14, stage: 1, n: 0, last: s.m, v: 0, b: 0, u: [] }; }
  // 平凡的一天：沒有新劇情時，兩個人的關係還是會往前走
  function daily(s, id) { const r = s.rel[id]; r.last = s.m; r.v = (r.v || 0) + 1; r.n++; r.aff = clamp(r.aff + 3); r.tr = clamp(r.tr + 3); }

  const GROW = [.6, 1.08, 98, .6]; // 好感與信任越高，越難再往上
  // 套用選項，回傳實際變化
  function choose(s, id, p, o) {
    const c = char(id), r = s.rel[id], [tone, text, a, t, , fx = {}] = o;
    const mine = pers(s).t.includes(tone), like = c.likes.includes(tone), hate = c.hates === tone;
    let da = a, dt = t;
    if (da > 0) da *= compat(s.cfg.sign, c.sign) * (like ? 1.25 : 1) * (hate ? .35 : 1) * (mine ? 1.15 : 1) * (.72 + s.st.ch / 150) * (s.st.md < 25 ? .75 : s.st.md >= 75 ? 1.08 : 1) * GROW[0] * (GROW[1] - r.aff / GROW[2]);
    else if (r.stage >= 2) da *= 1.35; // 關係越深，傷害越重
    if (dt > 0) dt *= (.72 + s.st.wi / 150) * (hate ? .6 : 1) * GROW[3] * (GROW[1] - r.tr / GROW[2]);
    else if (r.stage >= 2) dt *= 1.35;
    if (Life.perk(s, 'md')) { if (da < 0) da *= .9; if (dt < 0) dt *= .9; }
    da = Math.round(da); dt = Math.round(dt);
    const A = r.aff, B = r.tr; r.aff = clamp(A + da); r.tr = clamp(B + dt); da = r.aff - A; dt = r.tr - B; // 回傳實際的變化
    if (o.stop) { r.slow = s.m; }
    const said = da >= 4 && /「([^「」]{5,20})」/.exec(text)?.[1] || (o.y === 1 && da >= 4 && text.length > 5 && text.length < 20 ? text : ''); if (said && typeof p.id === 'number' && !/[{}]/.test(said)) (s.say ||= {})[id] = [said.replace(/[。！!～~]+$/, ''), s.m];
    s.log.push({ m: s.m, p: p.id, w: id, t: text, k: tone });
    if (fx.lie) s.lie += fx.lie;
    if (fx.honest) s.lie = Math.max(0, s.lie - 10);
    if (fx.mo) s.st.mo = clamp(s.st.mo + fx.mo);
    if (fx.live) r.live = true;
    if (fx.ld) { r.ld = true; r.live = false; }
    return { da, dt, mine, like, hate, fx, top: [a > 0 && r.aff === 100, t > 0 && r.tr === 100] };
  }

  // 劇情結束後的階段推進；回傳結局代號（若有）
  function finish(s, id, p, fxs) {
    const r = s.rel[id], fx = Object.assign({}, ...fxs);
    if (!s.used.includes(p.id) && !p.fixed && !p.first) s.used.push(p.id);
    if (p.id === 42) s.used.push(42);
    if (!p.fixed && !p.first) (r.u || (r.u = [...s.used])).push(p.id);
    if (p.id === CHAPTER) { r.c = 2; r.cm = s.m; r.dm = (r.dm || 0) + (fx.dm = fxs.reduce((n, f) => n + (f.dm || 0), 0)); }
    r.last = s.m; r.v = (r.v || 0) + 1; if (skillOf(p, id)) s.sk = (s.sk || 0) + 1;
    if (p.s !== 'meet') r.n++;
    if (r.ask && [36, 44].includes(p.id)) { r.ask = 0; s.clue = 0; if (r.stage >= 2) r.n = Math.min(r.n, 2); }
    if (fx.drop) lovers(s).filter(k => k !== id).forEach(k => { s.rel[k].over = 'left'; s.rel[k].ask = 0; }); // 配偶不會被這一句話帶過：要離婚，得走「三個人的房間」
    if (fx.expose || fx.drop) s.lie = 0;
    if (fx.friend) { r.over = 'friend'; r.no = 1; return null; } // 對方說了，是你沒有答應
    if (fx.date) { r.stage = 2; r.n = 0; r.aff = Math.max(r.aff, 46); r.tr = Math.max(r.tr, 40); }
    if (fx.divorce) {
      const sp = s.wedId; s.rel[sp].over = 'divorced'; s.wedId = null; r.stage = 3; r.n = 2;
      return { end: 'divorce0', who: sp };
    }
    if (fx.home && s.wedId) { const w = s.rel[s.wedId]; w.aff = clamp(w.aff + 8); w.tr = clamp(w.tr + 4); }
    if (fx.brk) { r.over = 'broke'; return { end: 'breakup', who: id }; }
    if (fx.ghost) { r.over = 'ghosted'; return { end: 'ghost', who: id }; }
    if (fx.wed) { r.stage = 5; r.n = 0; r.wm = s.m; r.live = true; r.ld = false; s.wedId = id; if (lovers(s).length) s.lie += 40; return { wedding: 1, who: id }; }
    if (p.s === 'choice') { r.stage = 3; r.n = 1; }
    if (r.stage === 5 && (r.aff < 40 || r.tr < 36)) { r.over = 'divorced'; s.wedId = null; return { end: r.pre ? 'divorce0' : 'divorce', who: id }; }
    if (r.stage >= 2 && r.stage < 5 && (r.aff < 42 || r.tr < 34)) { r.over = 'cliff'; return { end: 'cliff', who: id }; }
    return null;
  }

  // 月底結算：冷落、謊言、背叛。回傳 {notes, end}
  function endMonth(s) {
    const notes = [];
    let end = null;
    for (const id of active(s)) {
      const r = s.rel[id], gap = s.m - r.last;
      if (r.quiet) { // 保持距離：關係停在原地，拖太久就結束
        if (s.m - r.quiet < 2) continue;
        if (r.stage === 5) { r.over = 'divorced'; s.wedId = null; end = end || { end: r.pre ? 'divorce0' : 'divorce', who: id }; }
        else if (r.stage >= 2) { r.over = 'broke'; end = end || { end: 'breakup', who: id }; }
        else { r.over = 'faded'; notes.push(`你和${char(id).call}，慢慢不再聯絡了。`); }
        continue;
      }
      const talk = typeof Chat !== 'undefined' ? Chat.settle(s, id) : { k: 1 }; if (talk.note) notes.push(talk.note);
      if (!gap) continue;
      const k = (r.ld ? .5 : 1) * talk.k, d = r.stage >= 2 ? 4 : 2;
      r.aff = clamp(r.aff - d * k); r.tr = clamp(r.tr - (d - 1) * k);
      if (r.stage === 1 && r.aff <= 5) { r.over = 'faded'; notes.push(`你和${char(id).call}，慢慢不再聯絡了。`); continue; }
      if (r.stage >= 2 && gap >= 2) notes.push(`${char(id).call}已經 ${gap} 個月沒有見到你了。`);
      if (!end && r.stage >= 2 && r.stage < 5 && gap >= 4 && r.tr < 55) { r.over = 'betrayed'; end = { end: 'betray', who: id }; }
      else if (!end && r.stage === 5 && (r.aff < 34 || r.tr < 30)) { r.over = 'divorced'; s.wedId = null; end = { end: r.pre ? 'divorce0' : 'divorce', who: id }; }
      else if (!end && r.stage >= 2 && r.stage < 5 && (r.aff < 38 || r.tr < 31)) { r.over = 'cliff'; end = { end: 'cliff', who: id }; }
    }
    const D = dating(s);
    if (D.length > 1) {
      s.lie += 11 + D.filter(k => s.rel[k].last === s.m).length * 3;
      // 先有人發現線索，下個月會來問你；給過你開口的機會，才會走到敗露
      if (s.lie >= 40 && !s.clue) { const k = D.filter(k => !s.rel[k].quiet && !s.rel[k].ask).sort((a, b) => s.rel[a].last - s.rel[b].last)[0]; if (k) { s.rel[k].ask = 1; s.clue = s.m + 1; } }
      if (s.lie >= 70 && s.clue && s.m >= s.clue && !end) {
        const [a, b] = D; D.forEach(k => { s.rel[k].over = 'caught'; });
        s.wedId = null; s.lie = 0; s.clue = 0; end = { end: 'caught', who: a, who2: b };
      } else if (s.lie >= 25) notes.push('同時愛著兩個人，你開始記不清，哪一句話是對誰說的。');
    }
    if (!Life.perk(s, 'mo')) s.st.mo = clamp(s.st.mo - (s.cfg.kid ? 3 : 2)); if (!Life.has(s, 'check')) s.st.hp = clamp(s.st.hp - 1); Life.monthly(s); // 日子本身就要花錢、花力氣
    if (s.st.hp < 25) { s.st.md = clamp(s.st.md - 5); notes.push('身體在抗議了，該運動或休息一下。'); }
    if (s.st.md < 25) notes.push('你的心情很低落，跟人相處時也會打折扣。');
    s.m++;
    return { notes, end };
  }

  // 請對方先不要聯絡。約定取消，不算失約；劈腿與謊言不會因此一筆勾銷
  function hush(s, id) { const r = s.rel[id]; r.quiet = s.m; if (s.chat?.[id]) Object.assign(s.chat[id], { date: null, q: null }); if (s.door?.[0] === id) delete s.door; }
  // 重新聯絡／提出和談：看對方還信不信任你。每個月只能試一次
  function mend(s, id) {
    const r = s.rel[id]; if (!r?.quiet || r.over || r.mt === s.m) return null; r.mt = s.m;
    if (r.tr >= { 1: 22, 5: 34 }[r.stage] || r.stage > 1 && r.stage < 5 && r.tr >= 38) { r.quiet = 0; r.last = s.m; r.aff = clamp(r.aff - 3); return true; } r.tr = clamp(r.tr + (r.stage === 5 ? 4 : 0)); return false;
  }
  function leave(s, id, how) { // 主動結束關係
    const r = s.rel[id];
    if (id === s.wedId) { s.wedId = null; r.over = 'divorced'; return { end: r.pre ? 'divorce0' : 'divorce', who: id }; }
    r.over = how === 'ghost' ? 'ghosted' : 'broke';
    return r.stage < 2 ? null : { end: how === 'ghost' ? 'ghost' : 'breakup', who: id };
  }

  function finale(s) {
    const D = dating(s).sort((a, b) => s.rel[b].aff - s.rel[a].aff), Q = D.length === 1 && s.rel[D[0]].quiet && D[0];
    if (Q) return { end: Q !== s.wedId ? 'breakup' : s.rel[Q].pre ? 'divorce0' : 'divorce', who: Q }; // 停在冷靜期，就是沒有和好
    if (D.length > 1) return { end: 'two', who: D[0], who2: D[1] };
    if (s.wedId) {
      const r = s.rel[s.wedId], who = s.wedId;
      if (r.pre) return { end: r.aff >= 64 && r.tr >= 58 ? 'rekindle' : r.aff < 44 ? 'divorce0' : 'plain', who };
      if (r.aff >= 68 && r.tr >= 60) return { end: s.cfg.mar !== 'single' || s.cfg.kid ? 'blend' : 'wed', who };
      return { end: r.aff < 48 || r.tr < 42 ? 'divorce' : 'plain', who };
    }
    if (D[0]) { const r = s.rel[D[0]]; return { end: r.ld ? 'far' : r.live ? 'live' : 'open', who: D[0] }; }
    const f = open(s).concat(Object.keys(s.rel).filter(k => s.rel[k].over === 'friend')).sort((a, b) => s.rel[b].aff - s.rel[a].aff)[0];
    if (f && s.rel[f].aff >= 30) return { end: s.rel[f].no ? 'refuse' : 'friend', who: f };
    return { end: 'solo', ex: Object.keys(s.rel).filter(k => s.rel[k].stage >= 2).sort((a, b) => s.rel[b].last - s.rel[a].last)[0] }; // ex：後日談裡會再聽見的人
  }

  // 結局之後：你們的十八個月（照真的發生過的事寫），以及很久以後
  const HABIT = { warm: '你總是先問{ta}累不累，再說自己的事。', roman: '你說過很多好聽的話，{ta}每一句都記得。', fun: '你們之間最多的聲音，是笑聲。', bold: '你想要什麼，從來都直接說出口。', calm: '每次有事，你都願意坐下來，把話慢慢講清楚。', free: '你從來沒有綁住{ta}，{ta}也就沒有急著逃。' };
  function recap(s, end, who) {
    const L = s.log.filter(l => l.w === who), r = s.rel[who]; if (!who || !L.length) return [];
    const n = {}; for (const l of L) if (HABIT[l.k]) n[l.k] = (n[l.k] || 0) + 1;
    const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0], met = L[0], first = typeof met.p === 'number' && plot(met.p)?.s === 'meet' && script(plot(met.p), who, null).t;
    return [first && `第 ${met.m} 個月，「${first}」。那是你們的開始，後來又見了 ${Math.max(1, r.v || 0)} 次面。`, top && HABIT[top]].filter(Boolean).map(t => fill(s, t, who));
  }

  function fill(s, str, id, id2) {
    const c = id && char(id), she = g => g === 'f' ? '她' : '他';
    const kv = {
      me: s.cfg.name, kid: s.cfg.kidName || '小澄', myjob: Life.title(s), work: job(s).w, age: s.cfg.age,
      status: { single: '過去的感情', married: '那段還沒處理好的婚姻', divorced: '離過的那次婚' }[s.cfg.mar] + (s.cfg.kid ? '，還有孩子' : '')
    };
    if (c) Object.assign(kv, { n: c.call, name: c.name, ta: she(c.g), job: c.job, tage: c.age, from: c.from, trait: c.trait, fav: c.fav, quirk: c.quirk, dream: c.dream, secret: c.secret, hi: c.hi, love: c.love, bye: c.bye, vow: c.vow });
    if (id2) kv.n2 = char(id2).call;
    return str.replace(/\{(\w+)\}/g, (m, k) => kv[k] ?? m);
  }
  const BEAT = ['初識', '多看了一眼', '找藉口見面', '越靠越近', '只差一點'];
  const STAGE = { 1: '曖昧', 2: '熱戀', 3: '磨合', 5: '配偶' };
  return { SOLID, tripOf, dreamOf, chapter, ahead, dreamt, DREAM, CHAPTER, MONTHS, MAX_MET, NEED, GROW, AIM, month, open, skill, hush, mend, newGame, compat, pick, doAct, meet, daily, choose, finish, endMonth, leave, finale, fill, active, dating, char, plot, job, pers, STAGE, BEAT, route, script, beat, own, heat, recap, fixed, remember, moment, recall };
})();
if (typeof module !== 'undefined') module.exports = { Engine };
