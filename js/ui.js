{
const $ = q => document.querySelector(q), app = $('#app'), dlg = $('#dlg');
const E = Engine, C = Chat, L5 = Life, KEY = 'lovesgame.v1';
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const img = (id, k) => `assets/chars/${id}_${k}.webp`;
const bg = (n, small) => `background-image:url("assets/scenes/${n}${small ? '_s' : ''}.webp")${small ? '' : `,url("assets/scenes/${n}_s.webp")`}`; // 大圖還沒到，先看小圖
const EXS = { calm: '平靜', smile: '微笑', laugh: '開懷', shy: '害羞', sad: '難過', angry: '生氣', surprised: '驚訝' }, EXK = Object.keys(EXS);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ── 會動的人物 ──（js/live.js）無法使用 WebGL 時改用靜態立繪
const PIC = { laugh: 'smile', shy: 'smile', angry: 'sad', surprised: 'calm' };
const near = (a, k, v) => a[k] += (v - a[k]) * .045; // 鏡頭緩緩移動
// 會動的人物約 1 MB，網路慢時要等很久：先放同一個位置、同一個姿勢的靜態圖（tools/still.js），載入後淡出。回傳淡出的函式
const STILL = { x: 490, y: 330, d: 150 }; // 圖裡眼睛的位置、眼到嘴的距離
function still(host, A, o, pic = '') {
  const L = A.filter(a => !Live.people[a.id]).sort((a, b) => a.z - b.z).map(a => { const n = new Image(); n.className = 'still'; n.alt = ''; n.fetchPriority = 'high'; n.src = `assets/still/${a.id}${pic}.webp`; n.style.filter = `brightness(${(a.dim * (pic ? 1 : Live.bright(o.bg))).toFixed(2)})`; n.onload = () => n.classList.add('in'); host.append(n); return [a, n]; });
  if (!L.length) return () => {};
  const put = () => { if (!host.isConnected || !L.some(([, n]) => n.isConnected)) return; const w = host.clientWidth, h = host.clientHeight; if (w) for (const [a, n] of L) { const f = o.frame(w, h, a), s = f.d / STILL.d; n.style.transform = `translate(${f.x - STILL.x * s * (f.flip || 1)}px,${f.y - STILL.y * s}px) scale(${s * (f.flip || 1)},${s})`; } requestAnimationFrame(put); };
  requestAnimationFrame(put);
  return () => setTimeout(() => L.forEach(([, n]) => { n.classList.add('out'); setTimeout(() => n.remove(), 500); }), 650);
}
function people(host, bgName, list, frame, opt = {}) {
  const A = list.map(([id, ex, o]) => new Live.Actor(id, ex, o));
  const o = { bg: bgName, actors: A, frame, ...opt }; let left = 4;
  o.fail = e => { // 先放靜態立繪，過幾秒再試；載入成功就換回會動的人物
    if (!host.isConnected) return; if (!host.classList.contains('flat')) { console.warn(e); host.classList.add('flat'); host.innerHTML = '';
      A.forEach(a => { const n = new Image(), put = x => { a.want = x; n.src = img(a.id, PIC[x] || x); n.alt = `${E.char(a.id).name}，${EXS[x]}`; }; put(a.want); a.set = put; a.talk = v => { Live.Actor.prototype.talk.call(a, v); n.classList.toggle('talk', v); }; a.talk(a.talking); host.append(n); }); }
    if (left-- > 0) setTimeout(() => { if (host.isConnected) Live.show(host, o).then(back, o.fail); }, 3000);
  };
  const go = still(host, A, o, opt.pic);
  const back = () => { if (!host.classList.contains('flat')) return; host.classList.remove('flat'); host.querySelectorAll('img').forEach(n => n.remove()); A.forEach(a => { delete a.set; delete a.talk; }); };
  Live.show(host, o).then(go, o.fail);
  return A;
}

// ── 存檔 ──
let db = { s: null, plots: [], ends: [], draft: null, album: null, by: {}, dreams: {} };
try { db = { ...db, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 無法使用儲存空間時，以記憶體進行 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* 同上 */ } };
let S = db.s;
if (!db.album) db.album = S ? E.recall(S) : [];
const keep = (w, p, a, o, y) => E.remember(db.album, { w, p, a, o, ...(y?.some(Boolean) ? { y } : {}), m: S.m, b: S.rel[w]?.b || 0, c: S.cfg });

let news = []; // 上個月發生的事，回到每月畫面時一次列出來
const tell = t => news.push(t);
function toast(t) { const p = document.createElement('p'); p.textContent = t; $('#toast').append(p); setTimeout(() => p.remove(), 4200); }
function soundBox() {
  const row = (k, n) => `<label for="v_${k}">${n} <output id="o_${k}">${Math.round(Sound.set[k] * 100)}</output></label><input type="range" id="v_${k}" min="0" max="100" step="5" value="${Math.round(Sound.set[k] * 100)}">`;
  modal(`<div class="in"><h2>聲音</h2>${row('m', '音樂')}${row('v', '角色語音')}<div class="row"><button class="btn" data-close>完成</button></div></div>`);
  for (const k of ['m', 'v']) $('#v_' + k).oninput = e => { $('#o_' + k).textContent = e.target.value; Sound.volume(k, e.target.value / 100); };
}
function modal(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
const screen = html => { if (dlg.open) dlg.close(); app.innerHTML = html; scrollTo(0, 0); };

// ── 標題 ──
const vet = () => !!(db.tip || db.ends.length); // 玩過的人：封面、設定與第一個月都照完整的來
function title() {
  Sound.stop(); Sound.music('theme');
  screen(`<section class="title"><div class="bg" style='${bg('city')}'></div>
    <div class="stage"></div><div class="veil"></div>
    <div class="copy"><h1>第十八個月</h1><p class="hook">十八個月後，誰會留在你身邊？</p><p class="tag">戀愛養成遊戲・${CHARS.length} 位角色・${PLOTS.length} 段劇情・免下載</p>
    <div class="row">${S ? '<button class="btn" id="cont">繼續遊戲</button>' : ''}<button class="btn ${S ? 'alt' : ''}" id="new">${S || vet() ? '開始新故事' : '開始'}</button>${S || vet() ? '<button class="btn line" id="alb">回憶相簿</button><button class="btn line" id="cdx">圖鑑</button><button class="btn line" id="snd">聲音</button>' : ''}</div></div></section>`);
  people($('.stage'), 'city', [['f1', 'smile', { z: 1 }], ['m3', 'smile', { z: .9, blur: .8, dim: .72 }]], (w, h, a) => {
    const tall = w < 900, d = tall ? Math.min(h * .105, w * .21) : h * .148;
    return a.z === 1 ? { x: w * (tall ? .4 : .66), y: h * (tall ? .24 : .33), d } : { x: w * (tall ? .78 : .87), y: h * (tall ? .2 : .29), d: d * .93, flip: -1 };
  }, { pic: '_t' });
  if (S) $('#cont').onclick = hub;
  if ($('#cdx')) { $('#cdx').onclick = () => codex(title); $('#alb').onclick = () => album(title); $('#snd').onclick = soundBox; }
  $('#new').onclick = () => {
    if (!S) return create();
    modal('<div class="in"><h2>放棄目前的進度？</h2><p>進行中的故事會被新的取代，回憶相簿與結局紀錄會保留。</p><div class="row"><button class="btn" id="yes">開始新故事</button><button class="btn line" data-close>返回</button></div></div>');
    $('#yes').onclick = create;
  };
}

// ── 建立主角 ──
function create() {
  const d = db.draft || { g: 'f', age: 30, sign: '牡羊座', pers: 'gentle', job: 4, mar: 'single', kid: '0', spouse: '', name: '', kidName: '' };
  const radio = (name, L, w) => `<div class="opts" style="--w:${w}px">${L.map(([v, b, s]) => `<label><input type="radio" name="${name}" value="${v}" ${String(d[name]) === String(v) ? 'checked' : ''}><b>${b}</b>${s ? `<small>${s}</small>` : ''}</label>`).join('')}</div>`;
  screen(`<section class="make"><header><h1>你是誰？</h1><button class="btn line" id="back">返回</button></header><form id="f">
  <div class="two"><fieldset><legend><label for="name">名字</label></legend><input type="text" id="name" name="name" maxlength="8" placeholder="別人怎麼叫你（可以不填）" value="${esc(d.name)}" autocomplete="off"></fieldset>
  <fieldset><legend>你是 <small>會遇見異性</small></legend>${radio('g', [['f', '女性'], ['m', '男性']], 110)}</fieldset></div>
  <fieldset><legend>個性 <small>選項的語氣符合你的個性，好感會多一點</small></legend>${radio('pers', PERS.map(p => [p.id, p.n, p.d + '<br>' + p.t.map(t => TONES[t]).join('、')]), 150)}</fieldset>
  <details id="more" ${db.more ?? vet() ? 'open' : ''}><summary>想設定更多？<small>年齡、星座、職業、婚姻、孩子</small></summary><div class="rest">
  <fieldset><legend><label for="age">年齡</label> <output id="ageO">${+d.age}</output> 歲</legend><input type="range" id="age" name="age" min="25" max="40" value="${+d.age}"><p class="hint">年紀越長，智慧與財力越高，體能稍低。33 歲後會遇到專屬劇情。</p></fieldset>
  <fieldset><legend>星座 <small>影響與對方的契合度</small></legend>${radio('sign', SIGNS.map(s => [s[0], s[0], s[1] + '・' + s[2] + '象']), 156)}</fieldset>
  <fieldset><legend>職業 <small>影響收入與能力</small></legend>${radio('job', JOBS.map((j, i) => [i, j.n, '月收入 +' + j.pay + '，' + Object.entries(j.st).map(([k, v]) => STATS[k] + (v > 0 ? '+' : '−') + Math.abs(v)).join(' ')]), 200)}</fieldset>
  <div class="two"><fieldset><legend>婚姻狀態</legend>${radio('mar', [['single', '未婚', '從零開始'], ['married', '已婚', '修復，或是離開'], ['divorced', '離婚', '帶著經驗再出發']], 120)}</fieldset>
  <fieldset><legend>孩子</legend>${radio('kid', [['0', '沒有小孩'], ['1', '有小孩', '開啟親子劇情']], 120)}<div id="kn" hidden style="margin-top:8px"><input type="text" name="kidName" id="kidName" maxlength="6" placeholder="孩子的小名（預設：小澄）" aria-label="孩子的小名" value="${esc(d.kidName)}"></div></fieldset></div>
  <fieldset id="sp" hidden><legend>你的另一半 <small>故事開始時，你們的婚姻已經有點冷了</small></legend><div class="opts pick" id="spL" style="--w:130px"></div></fieldset></div></details>
  <div class="go"><span class="hint" id="sum"></span><button class="btn">開始</button></div></form></section>`);
  const f = $('#f'), val = () => Object.fromEntries(new FormData(f));
  const sync = () => {
    const v = val(); $('#ageO').textContent = v.age; $('#kn').hidden = v.kid !== '1'; $('#sp').hidden = v.mar !== 'married';
    const L = CHARS.filter(c => c.g !== v.g);
    if ($('#spL').dataset.g !== v.g) { $('#spL').dataset.g = v.g; $('#spL').innerHTML = L.map((c, i) => `<label><input type="radio" name="spouse" value="${c.id}" ${(L.some(x => x.id === d.spouse) ? d.spouse === c.id : !i) ? 'checked' : ''}><img src="${img(c.id, 'calm')}" alt="" loading="lazy"><span><b>${c.name}</b><small>${c.job}・${c.sign}</small></span></label>`).join(''); }
    const n = val();
    $('#sum').textContent = `${n.age} 歲的${n.sign}${JOBS[n.job].n}，${{ single: '未婚', married: '已婚', divorced: '離婚' }[n.mar]}，${n.kid === '1' ? '有' : '沒有'}小孩`;
    db.draft = n; save();
  };
  f.oninput = sync; sync();
  $('#back').onclick = title; $('#more').ontoggle = e => { db.more = e.target.open; save(); };
  f.onsubmit = e => {
    e.preventDefault(); const v = val();
    S = db.s = E.newGame({ name: v.name.trim() || (v.g === 'f' ? '若晴' : '柏言'), g: v.g, age: +v.age, sign: v.sign, pers: v.pers, job: +v.job, mar: v.mar, kid: v.kid === '1', kidName: (v.kidName || '').trim() || '小澄', spouse: v.mar === 'married' ? v.spouse : undefined }); if (!vet()) S.guide = 1; // 第一次玩：從相遇開始，功能一個月一個月打開
    save(); hub();
  };
}

// ── 第一次玩的第一個月 ──：先說目標，選一個地方，直接去見人
let first = null; // 等一下會遇見的人，先開始載入
function opening() {
  Sound.stop(); Sound.music('daily'); const w = S.wedId, P = w ? [['home', '在家', '好好吃一頓飯'], ['city', '街上走走', '像剛認識的時候'], ['travel', '出一趟遠門', '只有你們兩個人']] : [['social', '朋友的聚會', '有酒，有不認識的人'], ['city', '街上走走', '書店、咖啡館、巷子'], ['travel', '出一趟遠門', '一個人的旅行']];
  if (!w && !CHARS.some(c => c.id === first && c.g !== S.cfg.g)) { const L = CHARS.filter(c => c.g !== S.cfg.g); first = L[Math.floor(Math.random() * L.length)].id; }
  Live.warm(w || first); new Image().src = `assets/still/${w || first}.webp`;
  screen(`<section class="first"><div class="bg" style='${bg('city')}'></div><div class="veil"></div><div class="copy">
  <h1>${w ? `十八個月後，<br>${E.char(w).call}還會在你身邊嗎？` : '十八個月內，<br>和一個人走到最後。'}</h1><p>${w ? '你們的婚姻，最近有點冷。' : ''}每個月，選一個地方去。你說的每一句話，都會改變對方對你的感覺。</p>
  <h2>${w ? `第一個月，想和${E.char(w).call}去哪裡？` : '第一個月，你想去哪裡？'}</h2><div class="go3">${P.map(([a, n, d]) => { const x = ACTS.find(q => q.id === a); return `<button data-a="${a}" ${(x.cost || 0) > S.st.mo ? 'disabled' : ''}><i style='${bg(x.bg, 1)}'></i><span><b>${n}</b><small>${d}</small></span></button>`; }).join('')}</div>
  <p class="hint">進度會自動存檔，隨時可以關掉再回來。</p></div></section>`);
  app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => go(b.dataset.a, w || null));
}
// 第一次玩：第二個月只有「去哪裡」和「身邊的人」，第三個月出現能力與職涯，第四個月全部打開
const early = n => !!S.guide && S.m < n;
function lesson(live) {
  if (!S.guide || S.gm === S.m) return; S.gm = S.m;
  const c = live[0] && E.char(live[0]).call;
  if (S.m === 2) tell(c ? `選一個地方，約${c}見面。常常見面，感情才會往前走。` : '再出去走走，就會遇見人。');
  if (S.m === 3) tell('你去的地方，會慢慢改變你。能力越高，能說的話、能走的路就越多。');
  if (S.m === 4) tell('太久沒見，感情會變淡；同時愛兩個人，總有一天要面對。存夠了錢，也別忘了自己的心願。');
}

// ── 每月行動 ──
const hearts = r => `<span class="meter">好感<span class="bar"><i style="width:${r.aff}%"></i></span>${r.aff}</span><span class="meter t">信任<span class="bar"><i style="width:${r.tr}%"></i></span>${r.tr}</span>`;
const OVER = { friend: '朋友', faded: '沒有再聯絡', broke: '已分手', ghosted: '已斷聯', cliff: '已失聯', caught: '決裂', betrayed: '已離開', divorced: '已離婚', left: '已結束' };
const actName = a => ACTS.find(x => x.id === a).n;
const stageName = (s, id) => { const r = s.rel[id]; return r.over ? OVER[r.over] : r.quiet ? r.stage === 5 ? '冷靜期' : '保持距離' : r.ld ? '遠距離' : r.stage === 3 && r.live ? '同居' : r.stage === 1 ? `曖昧・${E.BEAT[r.b || 0]}` : E.STAGE[r.stage]; };
const mood = r => r.over ? 'sad' : r.aff >= 60 ? 'smile' : 'calm'; // 列表上的神情
function hub() {
  save(); if (early(2)) return opening(); Sound.stop(); Sound.music('daily');
  if (S.m > E.MONTHS) return ending({ ...E.finale(S), final: 1 });
  const T = C.tick(S); save();
  if (T.visit) return doorbell(T.visit, T.msgs);
  if (T.msgs.length) tell(`${T.msgs.map(id => E.char(id).call).join('、')}傳了訊息給你 ✉️`); lesson(E.open(S)); const heard = news; news = [];
  const ids = Object.keys(S.rel).sort((a, b) => !!S.rel[a].over - !!S.rel[b].over), live = E.open(S);
  if (S.m > 3) db.tip = 1;
  const base = E.month(S), sc = ['mountain', 'home', 'park', 'park', 'cafe', 'rain', 'sunset', 'sunset', 'city', 'book', 'city', 'restaurant'][base - 1];
  screen(`<section class="hub"><div class="bg" style='${bg(sc)}'></div><div class="shade"></div>
  <header class="top"><div class="hd"><div><h1>第 ${S.m} 個月</h1><p class="me">${base} 月，${esc(S.cfg.name)}，${S.cfg.age} 歲${L5.title(S)}</p></div>${live.some(id => C.can(S, id)) ? `<button class="btn line" id="inbox">✉️ 訊息${C.unread(S) ? `<i class="un">${C.unread(S)}</i>` : ''}</button>` : ''}</div>
  ${early(3) ? '' : `<div class="stats">${Object.entries(STATS).map(([k, n]) => `<button data-k="${k}" aria-label="${n} ${S.st[k]}，看說明">${n}${L5.perk(S, k) ? '<u title="已發揮作用">✦</u>' : ''}<b>${S.st[k]}</b><span class="bar"><i style="width:${S.st[k]}%"></i></span></button>`).join('')}</div>`}</header>
  ${heard.length ? `<div class="news" role="status">${heard.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
  ${today(live)}
  <div class="cols"><section><h2>這個月，想怎麼過？</h2><div class="acts">${ACTS.map(a => `<button class="act" data-a="${a.id}" ${(a.cost || 0) > S.st.mo ? 'disabled' : ''}><i style='${bg(a.bg, 1)}'></i><span><b>${a.n}</b><small>${(a.cost || 0) > S.st.mo ? '財力不足，需要 ' + a.cost : a.d}</small>${early(3) ? '' : `<em>${gains(a.id)}</em>`}${meets(a.id)}</span></button>`).join('')}</div></section>
  <section><h2>身邊的人</h2><div class="people">${ids.length ? ids.map(id => { const c = E.char(id), r = S.rel[id]; const d = C.dated(S, id); return `<div class="pw"><button class="person ${r.over ? 'over' : ''}" data-p="${id}"><img src="${img(id, mood(S.rel[id]))}" alt=""><span><b>${c.name}</b><em>${stageName(S, id)}</em>${r.over ? `<br><small>${c.job}</small>` : hearts(r)}</span></button>${r.over ? '' : r.quiet ? `<div class="tell"><button data-q="${id}" ${r.mt === S.m ? 'disabled' : ''}>${r.stage === 5 ? '提出和談' : '重新聯絡'}</button><small>${r.mt === S.m ? '這個月試過了，讓彼此喘口氣' : `已經安靜了，再 ${Math.max(1, r.quiet + 3 - S.m)} 個月就會結束`}</small></div>` : C.can(S, id) ? `<div class="tell"><button data-t="${id}">傳訊息${S.chat?.[id]?.un ? `<i class="un">${S.chat[id].un}</i>` : ''}</button><small>${d ? `這個月約好了${d.act ? '：' + actName(d.act) : '見面'}` : S.chat?.[id]?.un ? `「${esc(S.chat[id].L.at(-1)[1])}」` : ''}</small></div>` : '<div class="tell"><small>再見一次面，就能傳訊息</small></div>'}</div>`; }).join('') : '<p class="empty">還沒有遇見誰。出門走走吧，除了待在家，每個地方都可能遇見新的人。</p>'}</div></section></div>
  <footer>${early(4) ? '' : `<button class="btn line" id="stop" ${S.m < 6 && !S.wedId ? 'disabled title="第 6 個月後開放"' : ''}>讓故事停在這裡</button><button class="btn line" id="alb">回憶相簿</button><button class="btn line" id="cdx">圖鑑</button>`}<button class="btn line" id="snd">聲音</button><button class="btn line" id="home">回標題</button></footer></section>`);
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => able(b.dataset.k));
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => dream(b.dataset.d));
  if ($('#rise')) $('#rise').onclick = rise; if ($('#more')) $('#more').onclick = spare; if ($('#wish')) $('#wish').onclick = wishes;
  live.slice(0, 3).forEach(Live.warm);
  app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => plan(b.dataset.a));
  app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => profile(b.dataset.p));
  app.querySelectorAll('[data-q]').forEach(b => b.onclick = () => again2(b.dataset.q));
  app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => chat(b.dataset.t)); if ($('#inbox')) $('#inbox').onclick = inbox;
  if (T.msgs.length) { Sound.ping(); }
  $('#snd').onclick = soundBox; $('#home').onclick = title; if (early(4)) return; $('#cdx').onclick = () => codex(hub); $('#alb').onclick = () => album(hub);
  $('#stop').onclick = () => { modal('<div class="in"><h2>就停在這裡？</h2><p>會依照現在的感情狀態，寫下最後的結局。</p><div class="row"><button class="btn" id="yes">寫下結局</button><button class="btn line" data-close>再走一段</button></div></div>'); $('#yes').onclick = () => ending({ ...E.finale(S), final: 1 }); };
}
// ── 這個月可以往前的事 ──（都不會用掉這個月）
const NUM = ['', '一', '二', '三', '四'], chap = p => ({ d1: 1, 29: 2, d2: 3 })[p.id] || 4;
function today(live) {
  const card = (attr, pic, k, t, d) => `<button class="ev" ${attr}>${pic}<span><small>${k}</small><b>${t}</b><em>${d}</em></span></button>`, icon = b => `<i style='${bg(b, 1)}'></i>`;
  const L = live.map(id => [id, E.chapter(S, id)]).filter(x => x[1]), g = L5.goal(S), out = [];
  for (const [id, p] of L) { const c = E.char(id), n = chap(p); out.push(card(`data-d="${id}"`, `<img src="${img(id, 'calm')}" alt="">`, `主線・第${NUM[n]}章「${E.dreamOf(id).name}」`, n === 1 ? `${c.call}有件事想讓你知道` : n === 3 ? `${c.call}的夢想，遇到了難關` : `${c.call}在等一個結果`, '不會用掉這個月')); }
  if (g?.ok && !early(3)) out.push(card('id="rise"', icon('office'), '職涯', S.lv ? '你走得比自己以為的還遠' : '有兩個機會，同時找上你', '不會用掉這個月'));
  if (L5.spare(S) && !early(4)) out.push(card('id="more"', icon('gym'), '體能', '還有力氣，多做一件自己的事', '每三個月一次'));
  const main = live.filter(id => !S.rel[id].dream && !L.some(x => x[0] === id)).sort((a, b) => S.rel[b].stage - S.rel[a].stage || S.rel[b].aff - S.rel[a].aff)[0], W = WISHES.filter(w => L5.can(S, w)).length;
  const bar = (n, a, b) => `<span class="${a >= b ? 'ok' : ''}">${n} ${Math.min(a, b)}／${b}</span>`;
  return `<section class="today" aria-label="目標">${out.length ? `<div class="evs">${out.join('')}</div>` : ''}${early(3) ? '' : `<ul class="goals">
    ${g && !g.ok ? `<li><b>職涯</b><span>${S.lv ? '下一個里程碑' : '第一個機會'}：${bar('經歷', g.now, g.xp)}　${bar(STATS[g.k], S.st[g.k], g.st)}</span></li>` : !g ? `<li><b>職涯</b><span>你成了${L5.title(S)}</span></li>` : ''}
    ${main ? `<li><b>主線</b><span>「${E.dreamOf(main).name}」${E.fill(S, E.ahead(S, main), main).replace(/[他她]/, E.char(main).call)}</span></li>` : ''}
    ${early(4) ? '' : `<li><b>心願</b><span>${S.own ? `完成了 ${Object.keys(S.own).length} 個` : '存夠了錢，就去做一直想做的事'}</span><button id="wish">心願清單${W ? `<i class="un">${W}</i>` : ''}</button></li>`}</ul>`}</section>`;
}
function able(k) { const q = PERKS[k], on = L5.perk(S, k); modal(`<div class="in"><h2>${STATS[k]} ${S.st[k]}</h2><p>${q.t}</p><p class="${on ? 'got' : 'hint'}">${on ? '✦ 已發揮作用' : `到 ${q.at} 以後`}：${q.p}</p><div class="row"><button class="btn" data-close>知道了</button></div></div>`); }
async function dream(id) {
  const p = E.chapter(S, id); if (!p) return; const D = E.dreamOf(id), fx = await act1(id, p, null); E.dreamt(S, id, p, fx); vn = null; const r = S.rel[id], c = E.char(id).call;
  if (r.dream) { (db.dreams[id] ||= {})[r.dream] = 1; tell(`主線「${D.name}」走到了最後：${r.dream === 'won' ? D.won : D.lost}。`); } else tell(`主線「${D.name}」第${NUM[chap(p)]}章結束了。${E.fill(S, E.ahead(S, id), id).replace(/[他她]/, c)}`);
  hub();
}
function rise() {
  const j = CAREER[S.cfg.job], up = path => { const t = L5.promote(S, path); if (!t) return; const who = C.promo(S); tell(`你成了${t}。${who.length ? `${who.map(id => E.char(id).call).join('、')}傳了訊息恭喜你 🎉` : ''}`); Sound.ping(1); dlg.close(); hub(); };
  if (S.lv) { const [t, x] = j[S.path + '2']; modal(`<div class="in"><h2>${t}</h2><p>${x}</p><p class="hint">${S.path === 'a' ? '月收入再 +3。' : '月收入 +1，工作之後心情更好。'}</p><div class="row"><button class="btn" data-up="${S.path}">收下這個頭銜</button><button class="btn line" data-close>先不要</button></div></div>`); }
  else modal(`<div class="in"><h2>兩個機會</h2>${j.x.split('|').map(t => `<p>${t}</p>`).join('')}<div class="paths"><button data-up="a"><b>${j.a[0]}</b><span>${j.a[1]}</span><small>月收入 +3，工作比較耗心力</small></button><button data-up="b"><b>${j.b[0]}</b><span>${j.b[1]}</span><small>月收入 +1，工作之後心情比較好</small></button></div><div class="row"><button class="btn line" data-close>再想一想</button></div></div>`);
  dlg.querySelectorAll('[data-up]').forEach(b => b.onclick = () => up(b.dataset.up));
}
function spare() {
  modal(`<div class="in"><h2>多做一件自己的事</h2><div class="acts">${ACTS.map(a => `<button class="act" data-a="${a.id}" ${(a.cost || 0) > S.st.mo ? 'disabled' : ''}><i style='${bg(a.bg, 1)}'></i><span><b>${a.n}</b><em>${gains(a.id, true)}</em></span></button>`).join('')}</div><div class="row"><button class="btn line" data-close>先留著力氣</button></div></div>`);
  dlg.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = ACTS.find(x => x.id === b.dataset.a); tell(`${a.solo[Math.floor(Math.random() * a.solo.length)]}${sum(E.doAct(S, a.id, true)) || '能力都沒有變化'}`); S.ex = S.m; dlg.close(); hub(); });
}
function wishes() {
  const why = w => L5.has(S, w.id) ? `第 ${S.own[w.id][0]} 個月完成` : S.wm === S.m ? '這個月已經完成過一個' : S.st.mo < w.c ? `還差 ${w.c - S.st.mo}` : L5.whom(S, w)?.length === 0 ? w.who ? '要先有正在交往的人' : '要先聽過對方的夢想' : '';
  const ta = w => E.fill(S, w).replace(/\{ta\}/g, '對方');
  modal(`<div class="in"><h2>心願清單</h2><p class="hint">用財力完成，每個月一個。現在的財力：${S.st.mo}</p><div class="wish">${WISHES.filter(w => !w.kid || S.cfg.kid).map(w => { const no = why(w); return `<button data-w="${w.id}" class="${L5.has(S, w.id) ? 'done' : ''}" ${no ? 'disabled' : ''}><b>${ta(w.n)}</b><span>${ta(w.d)}</span><small>${no || `財力 ${w.c}`}</small></button>`; }).join('')}</div><div class="row"><button class="btn line" data-close>關閉</button></div></div>`);
  dlg.querySelectorAll('[data-w]').forEach(b => b.onclick = () => {
    const w = WISHES.find(x => x.id === b.dataset.w), L = L5.whom(S, w); if (!L || L.length === 1) return grant(w, L?.[0]);
    modal(`<div class="in"><h2>${w.who ? '和誰一起去？' : '幫誰一把？'}</h2><div class="people">${L.map(id => `<button class="person" data-w="${id}"><img src="${img(id, mood(S.rel[id]))}" alt=""><span><b>${E.char(id).name}</b></span></button>`).join('')}</div><div class="row"><button class="btn line" data-close>再想想</button></div></div>`);
    dlg.querySelectorAll('[data-w]').forEach(q => q.onclick = () => grant(w, q.dataset.w));
  });
}
async function grant(w, who) {
  if (!L5.buy(S, w.id, who)) return; save(); dlg.close();
  if (w.who) { await scene(who, E.tripOf(who)); keep(who, 'trip', null, []); vn = null; tell(`你和${E.char(who).call}，去了一趟很遠的地方。`); return hub(); }
  tell(`完成了一個心願：${E.fill(S, w.n, who)}。`); hub();
  modal(`<div class="in"><h2>${E.fill(S, w.n, who)}</h2>${E.fill(S, w.x, who).split('|').map(t => `<p>${esc(t)}</p>`).join('')}<div class="row"><button class="btn" data-close>繼續</button></div></div>`);
}
// 這個活動會讓能力怎麼變；只試算，不改進度
const sum = d => Object.entries(d).filter(([, v]) => v).map(([k, v]) => `${STATS[k]}\u00a0${v > 0 ? '+' : '−'}\u2060${Math.abs(v)}`).join('　');
const gains = (act, solo) => sum(E.doAct({ ...S, st: { ...S.st } }, act, solo));
const meets = act => { const L = E.open(S).filter(id => C.dated(S, id)?.act === act); return L.length ? `<strong>${L.map(id => E.char(id).call).join('、')}在等你</strong>` : ''; };
// 保持距離之後，主動和好
function again2(id) {
  const c = E.char(id), wed = S.rel[id].stage === 5, ok = E.mend(S, id); if (ok == null) return; save();
  modal(`<div class="in care"><h2>${wed ? '你約了' + c.call + '，好好談一次' : '你傳了一句「好久不見」給' + c.call}</h2><p>${E.fill(S, C.of(id).k[ok ? 'back2' : 'nope'][0], id).split('|').map(t => esc(t)).join('<br>')}</p><p class="hint">${ok ? '你們又開始聯絡了。這個月記得見一面。' : `${c.call}還沒有準備好。下個月可以再試一次。`}</p><div class="row"><button class="btn" data-close>知道了</button></div></div>`);
  dlg.onclose = () => { dlg.onclose = null; hub(); };
}
function plan(act) {
  const a = ACTS.find(x => x.id === act), L = E.open(S);
  const full = L.filter(k => k !== S.wedId).length >= E.MAX_MET;
  const alone = act === 'home' ? '獨處，好好休息' : full ? '生活已經很滿，不會再認識新的人' : '也許會遇見新的人';
  if (!L.length) return go(act, null);
  modal(`<div class="in"><h2>${a.n}，和誰一起？</h2><div class="people">${L.map(id => `<button class="person" data-w="${id}"><img src="${img(id, mood(S.rel[id]))}" alt=""><span><b>${E.char(id).name}</b><em>${stageName(S, id)}</em><br><small>${C.dated(S, id) ? '這個月約好了要見面' : S.m - S.rel[id].last > 1 && S.rel[id].stage > 1 ? '好一陣子沒見了' : '約' + E.char(id).call + '見面'}</small></span></button>`).join('')}</div><div class="row"><button class="btn ${early(3) ? 'line' : ''}" data-w="">自己去</button><button class="btn line" data-close>取消</button></div><p class="hint" ${early(3) ? 'hidden' : ''}>和人一起：${gains(act)}。自己去：${alone}${act === 'home' || full ? `，${gains(act, true)}` : ''}。</p></div>`);
  dlg.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { dlg.close(); go(act, b.dataset.w || null); });
}
// 主線走到哪裡、夢想有多大的把握
function path(id) {
  const D = E.dreamOf(id), r = S.rel[id], c = r.c || 0; if (r.over && !c) return '';
  const say = r.dream ? (r.dream === 'won' ? D.won : D.lost) + '。' : r.over ? '這條路，沒有一起走完。' : E.chapter(S, id) ? '下一章已經可以看了。' : E.fill(S, E.ahead(S, id), id), sure = c && !r.dream && !r.over ? `<small>夢想推進 ${Math.min(r.dm || 0, E.DREAM)}／${E.DREAM}</small>` : '';
  return `<div class="path"><h3>主線「${D.name}」</h3><ol>${[1, 2, 3, 4].map(n => `<li class="${n <= c ? 'on' : ''}">第${NUM[n]}章</li>`).join('')}</ol><p>${say}${sure}</p></div>`;
}
function profile(id) {
  const c = E.char(id), r = S.rel[id], k = E.compat(S.cfg.sign, c.sign);
  modal(`<div class="prof"><div class="im" role="img" aria-label="${c.name}"></div><div class="in"><h2>${c.name}</h2>${r.over ? `<p>${OVER[r.over]}</p>` : hearts(r)}
  <dl><dt>年齡</dt><dd>${c.age} 歲</dd><dt>職業</dt><dd>${c.job}</dd><dt>來自</dt><dd>${c.from}</dd><dt>星座</dt><dd>${c.sign}，與你${k >= 1.15 ? '非常契合' : k >= 1.05 ? '頗為契合' : k >= 1 ? '平穩' : '需要磨合'}</dd><dt>性格</dt><dd>${c.trait}</dd>${r.aff >= 30 ? `<dt>喜歡</dt><dd>${c.fav}</dd><dt>偏好</dt><dd>${c.likes.map(t => TONES[t]).join('、')}的回應</dd>` : '<dt>喜歡</dt><dd>好感 30 後得知</dd>'}${r.tr >= 45 ? `<dt>夢想</dt><dd>${c.dream}</dd><dt>地雷</dt><dd>不喜歡太${TONES[c.hates]}的態度</dd>` : ''}</dl>
  ${path(id)}<div class="row">${C.can(S, id) ? '<button class="btn" id="text">傳訊息</button>' : ''}${r.over ? '' : `<button class="btn line" id="talk">${id === S.wedId ? '提出離婚' : '好好道別'}</button>${id === S.wedId || r.stage < 2 ? '' : '<button class="btn line" id="gone">直接消失</button>'}`}<button class="btn line" data-close>關閉</button></div></div></div>`);
  if ($('#text')) $('#text').onclick = () => chat(id);
  people(dlg.querySelector('.im'), 'cafe', [[id, mood(r)]], (w, h) => ({ x: w / 2, y: h * .24, d: Math.min(h * .1, w * .3) }));
  const sure = how => { modal(`<div class="in"><h2>${how === 'ghost' ? '不留一句話就離開？' : '真的要結束嗎？'}</h2><p>你和${c.call}的關係會在這裡結束，無法復原。</p><div class="row"><button class="btn" id="yes">結束這段關係</button><button class="btn line" data-close>再想想</button></div></div>`); $('#yes').onclick = () => { const e = E.leave(S, id, how); save(); e ? ending(e) : hub(); }; };
  if ($('#talk')) $('#talk').onclick = () => sure('talk');
  if ($('#gone')) $('#gone').onclick = () => sure('ghost');
}

// ── 突然來按門鈴 ──
function doorbell({ id, v }, msgs) {
  const c = E.char(id); Sound.stop(); Sound.music('daily'); Sound.ping(1);
  screen(`<section class="door"><div class="bg" style='${bg('home')}'></div><div class="veil"></div><div class="copy"><p>第 ${S.m} 個月</p><h1>叮咚——</h1><p>有人按了門鈴。手機同時亮了一下，是${c.name}：「${v.bg === 'home' ? '你在家嗎？' : '你在附近嗎？'}」</p><div class="row"><button class="btn" id="in">${v.bg === 'home' ? '去開門' : '去見' + c.call}</button><button class="btn line" id="no">假裝不在</button></div></div></section>`);
  const back = hub;
  $('#no').onclick = () => { C.open(S, id, false); tell(`門外安靜了很久，才響起離開的腳步聲。${c.call}的信任 −2`); back(); };
  $('#in').onclick = async () => { await act1(id, v, null, v.s === 'love' ? 'theme' : 'sweet'); C.open(S, id, true); vn = null; tell(`${c.call}今天，是特地來找你的。`); back(); };
}

// ── 傳訊息 ──
function inbox() {
  const L = E.active(S).filter(id => C.can(S, id)).sort((a, b) => (S.chat?.[b]?.un || 0) - (S.chat?.[a]?.un || 0));
  if (L.length === 1) return chat(L[0]);
  modal(`<div class="in"><h2>訊息</h2><div class="people">${L.map(id => { const c = S.chat?.[id], l = c?.L.at(-1); return `<button class="person" data-w="${id}"><img src="${img(id, mood(S.rel[id]))}" alt=""><span><b>${E.char(id).name}</b>${c?.un ? `<i class="un">${c.un}</i>` : ''}<br><small class="cut">${l ? esc((l[0] ? '' : '你：') + (l[1] || '傳了一張照片')) : '還沒有聊過天'}</small></span></button>`; }).join('')}</div><div class="row"><button class="btn line" data-close>關閉</button></div></div>`);
  dlg.querySelectorAll('[data-w]').forEach(b => b.onclick = () => chat(b.dataset.w));
}
let talk = null; // 目前開著的對話，離開畫面就停止
function chat(id) {
  const c = E.char(id), box = C.box(S, id), me = talk = {}, r = S.rel[id];
  screen(`<section class="chat"><div class="bg" style='${bg('city')}'></div><div class="shade"></div>
  <header><button class="btn line" id="back">返回</button><img src="${img(id, mood(r))}" alt=""><h1>${c.name}<small>${stageName(S, id)}</small></h1><div class="lv" id="lv"></div></header>
  <div class="log" id="log" role="log" aria-live="polite" tabindex="0"></div>
  <div class="foot"><div class="sug" id="sug"></div><form id="f"><input type="text" id="msg" maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="傳訊息給${c.call}……" aria-label="訊息內容"><button class="btn" disabled>傳送</button></form></div></section>`);
  const log = $('#log'), inp = $('#msg'), send = $('#f button'), here = () => talk === me && log.isConnected; let last = 0, busy = false;
  const down = () => log.scrollTop = log.scrollHeight, level = () => $('#lv').innerHTML = hearts(r);
  const row = ([w, t, m, pic], pop) => {
    if (m !== last) { last = m; log.insertAdjacentHTML('beforeend', `<p class="day">第 ${m} 個月</p>`); }
    const d = document.createElement('div'); d.className = `b ${w ? 'you' : 'me'}${pop ? ' pop' : ''}`;
    if (pic) { d.innerHTML = `<img ${src(snap(id, pic))} alt="${c.call}傳來的合照">`; d.firstChild.onload = down; } else { const p = document.createElement('p'); p.textContent = t; if (/^[^\p{L}\p{N}]+$/u.test(t) && [...t].length <= 6) d.classList.add('big'); d.append(p); }
    log.append(d); down(); return d;
  };
  const chips = () => { $('#sug').innerHTML = C.quick(S, id).map(q => `<button ${q.i == null ? '' : `data-i="${q.i}"`}>${esc(q.t)}</button>`).join(''); app.querySelectorAll('#sug button').forEach(b => b.onclick = () => push(b.textContent, b.dataset.i == null ? null : +b.dataset.i)); };
  const note = h => { const d = document.createElement('div'); d.className = 'chg'; d.innerHTML = h; log.append(d); down(); return d; };
  async function push(t, i = null, opt = {}) {
    t = C.clean(t); if (!t || busy) return; busy = true; $('#sug').innerHTML = ''; inp.value = ''; send.disabled = true;
    const n = box.L.length, pics = db.album.filter(m => m.w === id && snap(id, E.moment(m)?.id)).map(m => E.moment(m).id), res = C.send(S, id, t, { i, pics, ...opt });
    if (res.ask) { busy = false; chips(); inp.value = t; send.disabled = false; return mean(res.ask, id, () => push(t, null, { sure: true }), () => push(t, null, { plain: true })); } save();
    const mine = row([0, t, S.m], 1), seen = document.createElement('small'); mine.prepend(seen);
    await wait(500 + Math.random() * 700); if (!here()) return; seen.textContent = '已讀';
    for (const x of [...res.out, ...(res.pic ? [null] : [])]) {
      const d = note('<span class="dots" aria-label="輸入中"><i></i><i></i><i></i></span>'); await wait(Math.min(2200, 550 + (x || '').length * 45)); if (!here()) return; d.remove();
      row(x == null ? [1, '', S.m, res.pic] : [1, x, S.m], 1); Sound.ping();
    }
    if (res.care) care(id, C.of(id).k.care[0]);
    if (res.seen) note(`<small>${c.call}已讀，沒有回覆。也許該道個歉。</small>`);
    const g = (v, k, q) => v ? `<span class="${v < 0 ? 'neg' : q}">${k} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>` : ''; if (res.da || res.dt) note(g(res.da, '好感', '') + g(res.dt, '信任', 't')); level();
    if (res.act) {
      const a = res.act !== 'any' && ACTS.find(x => x.id === res.act), d = note(`<small>約好了這個月見面。沒有赴約，${c.call}會很失望。</small><button class="btn">${a ? `現在出發：${a.n}` : '選個地方，現在出發'}</button>`);
      d.querySelector('button').onclick = () => { talk = null; a ? go(a.id, id) : pickPlace(id); };
    }
    if (res.turn) { // 關係變了，這段對話就停在這裡
      note(`<small>${{ left: `${c.call}不會再聯絡你了。想和好的話，可以在「身邊的人」重新聯絡。`, pal: `你和${c.call}，停在了朋友。`, cheat: `${c.call}想當面談。下一次見面，要把話說清楚。` }[res.turn]}</small><button class="btn">回到這個月</button>`).querySelector('button').onclick = () => { talk = null; hub(); }; if (res.turn !== 'cheat') { $('#f').hidden = true; return; }
    }
    busy = false; chips(); if (matchMedia('(hover:hover)').matches) inp.focus();
  }
  if (!box.L.length) note(`<small>這是你和${c.call}的第一則訊息。</small>`);
  box.L.forEach(l => row(l)); box.un = 0; save(); level(); chips(); noIme(inp);
  inp.oninput = () => send.disabled = busy || !C.clean(inp.value); $('#f').onsubmit = e => { e.preventDefault(); push(inp.value); };
  $('#back').onclick = () => { talk = null; hub(); };
}
// 會改變關係的話，先跟你確認
function mean(k, id, yes, no) {
  const c = E.char(id), r = S.rel[id], left = E.MONTHS - S.m;
  const [h, t] = { left: [`請${c.call}先不要再聯絡你？`, `約好的事會取消，${c.call}不會再傳訊息，也不會來找你。你可以主動和好，每個月試一次；三個月內沒有和好，${r.stage === 5 ? '這段婚姻' : '這段關係'}就會結束。${left < 3 ? `故事只剩 ${left + 1} 個月，沒有和好，就會停在這裡。` : ''}`], pal: [`只想跟${c.call}當朋友？`, '說出口以後，你們會停在朋友，不會再往前走。'], cheat: [`要告訴${c.call}，你身邊還有別人？`, `${c.call}會很難過，也會想當面談。下一次見面，要做出選擇。`] }[k];
  modal(`<div class="in"><h2>${h}</h2><p>${t}</p><div class="row"><button class="btn" id="yes">對，我是這個意思</button><button class="btn line" id="nope">不是，照原句傳出去</button><button class="btn line" data-close>我再想想</button></div></div>`);
  $('#yes').onclick = () => { dlg.close(); yes(); }; $('#nope').onclick = () => { dlg.close(); no(); };
}
// 玩家打出求救的話：遊戲先停下來，不加減分，提供真的能打的電話
function care(id, line) {
  modal(`<div class="in care"><h2>先停一下，這比遊戲重要</h2><p>${E.char(id).name}：${esc(line).split('|').join('<br>')}</p><p>如果這是你現在真實的感受，請不要一個人撐著。以下電話 24 小時都有人接聽：</p>
  <ul><li><a href="tel:1925">1925</a> 安心專線（免付費）</li><li><a href="tel:1995">1995</a> 生命線</li></ul><p>如果你現在有立即的危險，請撥 <a href="tel:119">119</a> 或 <a href="tel:110">110</a>。人在台灣以外，請聯絡當地的緊急服務。</p><p class="hint">這句話不會影響好感或信任，進度也都還在。</p><div class="row"><button class="btn" data-close>我知道了</button></div></div>`);
}
function pickPlace(id) {
  modal(`<div class="in"><h2>和${E.char(id).call}去哪裡？</h2><div class="acts">${ACTS.map(a => `<button class="act" data-a="${a.id}" ${(a.cost || 0) > S.st.mo ? 'disabled' : ''}><i style='${bg(a.bg, 1)}'></i><span><b>${a.n}</b></span></button>`).join('')}</div><div class="row"><button class="btn line" data-close>再想想</button></div></div>`);
  dlg.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { dlg.close(); go(b.dataset.a, id); });
}

// ── 劇情播放 ──
let vn = null, auto = false, skip = false, past = null; // past：正在重溫的回憶
function parse(line, who) {
  const m = /^([nmk])(?:\.(\w+))?:/.exec(line);
  return m ? { by: m[1], ex: m[2] || 'calm', t: line.slice(m[0].length) } : { by: '', ex: null, t: line };
}
const NIGHT = ['bar', 'city', 'restaurant', 'rain', 'home'];
const tune = (s, b) => s === 'wed' ? 'theme' : s === 'trial' ? 'trial' : s === 'choice' ? 'sad' : s === 'solo' ? 'daily' : NIGHT.includes(b) ? 'night' : s === 'love' ? 'theme' : 'sweet';
let again = false; // 還在同一次見面裡（曖昧節拍）
let part = 0; // 正在演主線第幾章
const times = id => { if (past) return `<small>第 ${past.m.m} 個月的回憶</small>`; if (part) return `<small>主線・第${NUM[part]}章</small>`; const r = id && S?.rel[id]; return r && !r.pre && r.stage < 5 ? `<small>第 ${(r.v || 0) + (again ? 0 : 1)} 次見面　${r.stage === 1 ? E.BEAT[r.b || 0] : E.STAGE[r.stage]}</small>` : ''; };
function stage(who, bgName, title, shot = 'head', song = 'sweet') {
  skip = false; Sound.stop(); Sound.music(song);
  screen(`<section class="vn" data-ex="calm" data-bg="${bgName}"><div class="bg" style='${bg(bgName)}'></div><div class="stage"></div><div class="glow"></div><div class="tint"></div>
  <div class="hud"><h2>${title}${times(who)}</h2><button id="hist" ${past ? 'hidden' : ''}>紀錄</button><button id="snd" ${past ? 'hidden' : ''}>聲音</button><button id="auto" aria-pressed="${auto}">自動</button><button id="skip" aria-pressed="false">快轉</button>${past ? '<button id="quit">離開</button>' : ''}</div>
  <div class="choices" id="ch"></div><div class="say" id="say" tabindex="0" role="button" aria-label="下一句"><span class="who" hidden></span><p aria-live="polite"></p><span class="next" hidden></span></div></section>`);
  const me = vn = { root: $('.vn'), who, lines: [], shot, next: null }, z = { k: shot === 'body' ? .7 : .94, y: shot === 'body' ? .2 : .3 }, hot = who && S?.rel[who] ? E.heat(S.rel[who]) : 0;
  me.root.style.setProperty('--heat', hot.toFixed(2)); if (hot >= .5) me.root.dataset.near = 1;
  [me.face] = people($('.stage'), bgName, who ? [[who, 'calm']] : [], (w, h) => {
    const b = me.shot === 'body'; const tall = h > w, up = me.asking ? tall ? .72 : .8 : 1; near(z, 'k', (b ? .74 : 1 + hot * .16 + (me.close ? .08 : 0)) * (up < 1 ? tall ? .84 : .9 : 1)); near(z, 'y', (b ? .21 : .3 + hot * .02) * up); // 越熟，站得越近
    return { x: w / 2, y: h * z.y, d: Math.min(h * .135, w * .25) * z.k };
  });
  const adv = () => vn?.next?.();
  vn.root.onclick = e => { if (!e.composedPath().some(n => n.matches?.('button,form,.choices'))) adv(); }; // 點畫面任何地方都能繼續
  $('#auto').onclick = e => { auto = !auto; e.target.setAttribute('aria-pressed', auto); if (auto) adv(); };
  $('#skip').onclick = e => { skip = !skip; e.target.setAttribute('aria-pressed', skip); adv(); };
  $('#snd').onclick = soundBox; if (past) $('#quit').onclick = past.quit;
  $('#hist').onclick = () => modal(`<div class="in hist"><h2>對話紀錄</h2><div>${vn.lines.map(l => `<p>${l.name ? `<b>${esc(l.name)}</b>：` : ''}${esc(l.t)}</p>`).join('')}</div><button class="btn" data-close>回到劇情</button></div>`);
}
async function say(raw, who) {
  const me = vn, { by, ex, t } = parse(raw, who), txt = E.fill(S, t, who), box = $('#say'), p = box.querySelector('p'), tag = box.querySelector('.who'), nx = box.querySelector('.next');
  const name = by === 'n' ? E.char(who).name : by === 'm' ? S.cfg.name : by === 'k' ? S.cfg.kidName : '';
  const mine = me.lines.push({ name, t: txt });
  box.classList.toggle('nar', !by); tag.hidden = !by; tag.textContent = name; nx.hidden = true;
  if (by === 'n') me.shot = 'head';
  if (me.face) me.face.off = by === 'k' || by === 'm';
  if (by === 'n') { me.root.dataset.ex = ex; me.face?.set(ex); }
  let full = false; me.next = () => { full = true; };
  p.textContent = ''; Sound.stop();
  const v = by === 'n' && !skip ? await Sound.say(who, raw) : null; if (vn !== me) return new Promise(() => {});
  if (me.face) me.face.lip = v ? Sound.lips : null; v?.play(); me.face?.talk(by === 'n' && !skip);
  const pace = v ? Math.max(24, Math.min(200, v.dur * 1000 / txt.length * .92)) : by === 'n' ? 42 : 26, hush = () => { if (me.lines.length === mine) me.face?.talk(false); }; // 有語音時，字幕配合語速
  v?.end.then(hush);
  if (!skip) for (let i = 1, t0 = performance.now(); i <= txt.length && !full; i = Math.max(i + 1, Math.ceil((performance.now() - t0) / pace))) { p.textContent = txt.slice(0, i); await wait(pace); if (vn !== me) return new Promise(() => {}); }
  const tip = !past && (db.taps || 0) < 4; nx.className = 'next' + (tip ? ' tip' : ''); nx.textContent = tip ? '點一下畫面，繼續' : '';
  p.textContent = txt; nx.hidden = false; if (by === 'n' && !v) setTimeout(hush, full || skip ? 0 : 260); // 嘴型比字幕晚一點停
  await new Promise(r => { me.next = r; if (skip) setTimeout(r, 60); else if (auto) (v ? v.end.then(() => wait(700)) : wait(900 + txt.length * 75)).then(() => auto && me.next === r && r()); });
  Sound.stop(); if (tip && !skip && !auto) db.taps = (db.taps || 0) + 1;
  if (vn !== me) return new Promise(() => {});
  me.next = null;
}
function ask(opts, who, p) {
  const box = $('#ch'), mine = E.pers(S).t;
  skip = false; $('#skip').setAttribute('aria-pressed', false);
  box.innerHTML = opts.map((o, i) => [Math.random(), o, i]).sort((x, y) => x[0] - y[0]).map(([, o, i]) => { const need = o[5]?.need, no = need && S.st[need[0]] < need[1], risky = !no && o[0] === E.char(who).hates && L5.perk(S, 'wi'); return `<button data-i="${i}" ${no ? 'disabled' : ''}><i class="${o[5]?.skill ? 'sk' : mine.includes(o[0]) ? 'mine' : ''}">${o[5]?.skill ? STATS[o[5].skill] : TONES[o[0]]}</i><span>${esc(E.fill(S, o[1], who))}${no ? `（需要${STATS[need[0]]} ${need[1]}）` : ''}${risky ? '<em>可能踩雷</em>' : ''}</span></button>`; }).join('') + `<button class="mouth" type="button"><i>自己說</i><span>用自己的話回答${E.char(who).g === 'f' ? '她' : '他'}</span></button><form class="own" hidden><label for="mine">說出口，就收不回來了</label><div><input type="text" id="mine" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="對${E.char(who).call}說……"><button class="btn" disabled>說出口</button></div><p class="hint" role="status"></p><button class="back" type="button">看其他選項</button></form>`;
  const nx = $('#say .next'); if ((db.taps || 0) < 6) { nx.className = 'next tip pickone'; nx.textContent = '選一句你想說的話'; } else nx.hidden = true;
  const f = box.querySelector('form'), inp = f.querySelector('input'), go = f.querySelector('.btn'), hint = f.querySelector('.hint'); noIme(inp); vn.asking = true; box.scrollTop = 0; box.classList.add('fresh'); setTimeout(() => box.classList.remove('fresh'), 450); // 連點畫面時，不會誤選剛出現的選項
  const mouth = box.querySelector('.mouth'); const own = on => { box.querySelectorAll('[data-i], .mouth').forEach(b => b.hidden = on); f.hidden = !on; }; mouth.onclick = () => { own(true); inp.focus(); }; f.querySelector('.back').onclick = () => own(false);
  inp.oninput = () => { go.disabled = !C.clean(inp.value); hint.textContent = ''; };
  return new Promise(r => {
    const done = c => { inp.blur(); if (vn) vn.asking = false; box.innerHTML = ''; r(c); };
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => done(Object.assign([...opts[b.dataset.i]], { i: +b.dataset.i })));
    f.onsubmit = e => { e.preventDefault(); const c = C.judge(S, who, p, opts, inp.value); if (!c) return; if (c.care) { inp.value = ''; go.disabled = true; return care(who, c.care); } if (c.unsure) { hint.textContent = `這個決定很重要，${E.char(who).call}想聽得更清楚一點。說得明白些，或選一句最接近的。`; return; }
      if (!c.turn) return done(c);
      modal(`<div class="in"><h2>你的意思是這樣嗎？</h2><p>你說：${esc(c[1])}</p><p>${E.char(who).call}聽到的是：<b>${esc(E.fill(S, opts[c.i][1], who))}</b></p><p class="hint">這個決定會改變你們的關係。</p><div class="row"><button class="btn" id="yes">對，就是這樣</button><button class="btn line" data-close>不是，我重說</button></div></div>`);
      $('#yes').onclick = () => { dlg.close(); done(c); }; };
  });
}
const noIme = i => i.onkeydown = e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); }; // 選字時的 Enter 不送出
function delta(res, like) {
  const f = (v, n, c, top) => v ? `<span class="${v < 0 ? 'neg' : c}">${n} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>` : top ? `<span class="${c}">${n}已滿</span>` : '';
  vn.root.querySelector('.delta')?.remove();
  const d = document.createElement('div'); d.className = 'delta';
  d.innerHTML = (like ? '<span class="own">說進心坎裡</span>' : '') + f(res.da, '好感', '', res.top?.[0]) + f(res.dt, '信任', 't', res.top?.[1]) + (res.fx?.dm ? `<span class="own">夢想 +${res.fx.dm}</span>` : '') + (res.mine && res.da > 0 ? '<span class="own">本色發揮</span>' : '');
  vn.root.append(d);
}
document.addEventListener('keydown', e => {
  if (!vn || dlg.open || !$('.vn') || e.target.closest('form')) return;
  const c = $('#ch')?.children;
  if (c?.length) { const b = c[e.key - 1]; if (b?.dataset.i || b?.matches('.mouth')) { e.preventDefault(); b.click(); } return; }
  if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest('.hud')) { e.preventDefault(); vn.next?.(); }
});

// 演一段：choose 決定選項從哪裡來（玩家當場選，或照回憶裡的選擇）
async function scene(id, p, choose, song = p.song || tune(p.s, p.bg)) {
  stage(id, p.bg, E.fill(S, p.t, id), p.s === 'meet' || p.id === 'wedding' ? 'body' : 'head', song); if (/^[bv]\d/.test(p.id)) vn.close = true;
  Sound.warm(id, [...p.x, ...(p.x2 || []), ...(p.o || []).concat(p.o2 || []).flatMap(o => o[4].split('|'))]);
  for (const [x, o] of [[p.x, p.o], [p.x2, p.o2]]) {
    if (!x) continue;
    if (x === p.x2 && p.bg2 !== p.bg) { const old = vn.lines; stage(id, p.bg2, E.fill(S, p.t, id), 'head', song); vn.lines = old; } // 第二段換了地方，對話紀錄接續
    for (const l of x) await say(l, id);
    if (o) { const c = await choose(o); if (c.y) await say((c.y === 2 ? '' : 'm:') + c[1], id); for (const l of c[4].split('|')) await say(l, id); }
  }
}
// 演一段並記進相簿：選了哪一句，或自己說了什麼
async function act1(id, p, act, song) {
  part = /^d\d/.test(p.id) || p.id === E.CHAPTER ? chap(p) : 0;
  const fx = [], pk = [], own = [], more = E.skill(S, id, p), last = p.o2 || p.o;
  await scene(id, p, async o => { const L = more && o === last ? [...o, more] : o, c = await ask(L, id, p); if (c.i >= o.length) { c.i = 0; c.y = 2; } // 能力選項不在劇本裡，照自己說的話一樣存進回憶
    const res = E.choose(S, id, p, c); fx.push(res.fx); delta(res, c.like); pk.push(c.i); own.push(c.y ? c.y === 2 ? [c[1], c[4], 2] : [c[1], c[4]] : 0); return c; }, song);
  part = 0; keep(id, p.id, act, pk, own); return fx;
}
// 見面之後的曖昧節拍：第幾次見面，就靠近到哪裡
async function closer(id) {
  let b = E.beat(S, id); if (!b) return;
  if (b.ask) { // 你說過不要：這次先問，答應了才靠近
    again = true; stage(id, 'city', '先問過你', 'head', 'sweet'); await say('{n}停在一步之外，沒有再靠近。', id); await say(C.of(id).k.may[0], id);
    const yes = await new Promise(r => { const x = $('#ch'); x.innerHTML = '<button data-i="0"><i>可以</i><span>「好，過來。」</span></button><button data-i="1"><i>還沒</i><span>「今天這樣就好。」</span></button>'; x.querySelectorAll('button').forEach(e => e.onclick = () => { x.innerHTML = ''; r(e.dataset.i === '0'); }); }); again = false;
    if (!yes) { S.rel[id].slow = S.m; await say('{ta}點點頭，笑了一下，把話題轉到別的地方去。你們走了很久，誰也沒有不自在。', id); return; }
    if (!(b = E.beat(S, id, true))) return;
  }
  again = true; try { await act1(id, b, null, b.s === 'love' ? 'theme' : NIGHT.includes(b.bg) ? 'night' : 'sweet'); } finally { again = false; }
}

async function go(act, who) {
  const ev = E.pick(S, act, who, Math.random, db.plots), a = ACTS.find(x => x.id === act), quiet = early(2); if (quiet && first && ev.plot?.s === 'meet') ev.who = first;
  const gain = sum(E.doAct(S, act, !!ev.solo)), trip = who && !ev.friend && ![36, 43, 44].includes(ev.plot?.id) && C.going(S, who, act);
  let end = null;
  if (trip) { stage(who, a.bg, '約好的那一天', 'body', a.bg === 'home' ? 'daily' : 'sweet'); vn.face?.set('smile'); await say(trip, who); } // 約好要做的事，真的去做
  if (ev.solo) {
    stage(null, a.bg, a.n, 'head', 'daily'); await say(a.solo[Math.floor(Math.random() * a.solo.length)]);
  } else if (ev.friend) {
    S.rel[ev.who].over = 'friend'; S.rel[ev.who].last = S.m;
    await scene(ev.who, E.fixed(ev.who, 'friend')); keep(ev.who, 'friend', null, []);
  } else if (ev.daily) {
    stage(ev.who, 'home', '平凡的一天', 'head', 'daily'); const own = E.own(ev.who, 'daily'); E.daily(S, ev.who);
    for (const l of [a.next, '沒有特別的事發生。你們聊著天，把一整天過完了。', own[Math.floor(Math.random() * own.length)]]) await say(l, ev.who);
    await closer(ev.who);
  } else {
    const p = E.script(ev.plot, ev.who, act), id = ev.who;
    if (p.s === 'meet') E.meet(S, id);
    const fx = await act1(id, p, act);
    if (!db.plots.includes(p.id)) db.plots.push(p.id); // 只用來挑還沒看過的劇情
    end = E.finish(S, id, p, fx);
    if (end?.wedding) {
      await scene(id, E.fixed(id, 'wedding')); keep(id, 'wedding', null, []);
      tell('你們結婚了。接下來是婚後的日子。'); end = null;
    } else if (!end) await closer(id);
  }
  vn = null; if (!quiet) tell(gain ? `${a.n}：${gain}` : `${a.n}：能力都沒有變化`);
  const mo = E.endMonth(S); mo.notes.forEach(tell); save();
  end = end || mo.end;
  end ? ending(end) : hub();
}

// ── 結局 ──
const endFace = end => ({ wed: 'laugh', blend: 'smile', rekindle: 'smile', plain: 'laugh', live: 'smile', far: 'laugh', open: 'smile', friend: 'smile', refuse: 'calm', caught: 'angry', cliff: 'calm' }[end] || 'sad');
function ending({ end, who, who2, final, ex }) {
  vn = null; news = [];
  const e = { ...ENDS[end] }, isNew = !db.ends.includes(end);
  if (e.x2 && S.m - 1 - (S.rel[who]?.wm || 99) >= 3) e.x = e.x2; // 結婚已經一陣子：不再回到婚禮那天
  if (isNew) db.ends.push(end);
  db.by[end] = { w: who, w2: who2, m: Math.min(S.m, E.MONTHS), c: S.cfg, ...(e.x === e.x2 ? { l: 1 } : {}) };
  const cont0 = !final && S.m <= E.MONTHS - 2, cont = cont0, cold = ['divorce', 'divorce0', 'breakup', 'cliff', 'ghost', 'caught', 'betray', 'two'].includes(end);
  Sound.stop(); Sound.music(['wed', 'blend', 'rekindle'].includes(end) ? 'wedding' : cold ? 'sad' : 'theme');
  const told = end === 'caught' ? [who, who2].map(k => C.of(k).k.caught[0]) : [], late = ex && AFTER[ex] ? AFTER[ex].part.split('|') : [], D = who && !who2 && E.dreamOf(who), won = D && S.rel[who]?.dream, way = AFTER_OF[end];
  const after = !who || cont0 ? '' : won && way === 'home' ? D[won + 'T'] : won === 'lost' && way === 'part' && D.partT || AFTER[who]?.[way] || '';
  const tale = [...told, E.recap(S, end, who).join(''), ...(cont0 ? [] : L5.tale(S, who)), ...late, ...after.split('|'), won && !cont0 ? `主線「${D.name}」：${won === 'won' ? D.won : D.lost}。` : ''].filter(Boolean);
  db.by[end].t = tale;
  const mine = S.log.filter(l => !who || l.w === who || l.w === who2);
  save();
  screen(`<section class="end ${cold ? 'cold' : ''}"><div class="bg" style='${bg(e.bg)}'></div><div class="stage"></div><div class="veil"></div>
  <div class="copy"><p>${isNew ? '新結局' : '結局'}　${db.ends.length}／${Object.keys(ENDS).length}</p><h1>${e.n}</h1>${E.fill(S, e.x, who, who2).split('|').map(t => `<p>${esc(t)}</p>`).join('')}
  ${tale.length ? `<div class="tale"><h2>${cont ? '這一段路' : '後來'}</h2>${tale.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
  ${mine.length ? `<div class="trail" tabindex="0"><h2>你做過的選擇</h2><ol>${mine.map(l => `<li><span>第 ${l.m} 個月</span>${esc(E.fill(S, l.t, l.w))}</li>`).join('')}</ol></div>` : ''}
  <div class="row">${cont ? '<button class="btn" id="on">帶著回憶走下去</button>' : ''}<button class="btn ${cont ? 'line' : ''}" id="again">重新開始</button><button class="btn line" id="alb">回憶相簿</button><button class="btn line" id="cdx">圖鑑</button></div></div></section>`);
  const x = endFace(end);
const both = !!who2, list = who ? [[who, x, { z: 1 }]] : []; if (both) list.push([who2, end === 'caught' ? 'sad' : 'calm', { z: .9, blur: .6, dim: .8 }]);
  people($('.stage'), e.bg, list, (w, h, a) => {
    const tall = w < 760, d = tall ? Math.min(h * .1, w * .22) : h * .145, k = a.z === 1;
    return { x: w * (tall ? (both ? (k ? .64 : .24) : .5) : both ? (k ? .8 : .58) : .74), y: h * (tall ? .19 : .33) - (k ? 0 : d * .25), d: k ? d : d * .92, flip: k ? 1 : -1 };
  });
  if (!cont) { db.s = null; save(); }
  if (cont) $('#on').onclick = hub;
  $('#again').onclick = () => { S = db.s = null; save(); create(); };
  const out = cont ? hub : () => { S = null; title(); };
  $('#cdx').onclick = () => codex(out); $('#alb').onclick = () => album(out);
}

const END_SHOT = { wed: 'wedding', friend: 'friend' }; // 這兩個結局直接用合照

// ── 圖鑑 ──
function codex(back) {
  screen(`<section class="codex"><div class="sub"><h1>圖鑑</h1><button class="btn line" id="back">返回</button></div><div class="wrap">
  <section><h2>人物</h2><div class="cards">${CHARS.map(c => `<article class="card"><button class="im" data-c="${c.id}" aria-label="看${c.name}的表情"><img src="${img(c.id, 'smile')}" alt="" loading="lazy"></button><div><h3>${c.name}</h3>${c.age} 歲・${c.job}・${c.sign}<p>${c.trait}</p></div></article>`).join('')}</div></section>
  <section><h2>十個夢想 ${Object.values(db.dreams).filter(d => d.won).length}／${CHARS.length} 實現</h2><div class="fins">${CHARS.map(c => { const d = db.dreams[c.id], D = E.dreamOf(c.id), k = d?.won ? 'd3w' : 'd3l', tag = d ? 'button' : 'div'; return `<${tag} class="fin ${d ? '' : 'no'}" ${d ? `data-m="${c.id}"` : ''}>${d && snap(c.id, k) ? shot(snap(c.id, k)) : photo(D[k].bg2, c.id, d ? 'smile' : 'calm')}<b>${d ? D.name : '還不知道的夢想'}</b><small>${c.name}${d ? d.won ? '・實現了' : '・另一種結果' : ''}</small></${tag}>`; }).join('')}</div></section>
  <section><h2>結局 ${db.ends.length}／${Object.keys(ENDS).length}</h2><div class="fins">${Object.entries(ENDS).map(([k, e]) => {
    const got = db.ends.includes(k), by = got && db.by[k], open = got && (by || k === 'solo'), tag = open ? 'button' : 'div';
    return `<${tag} class="fin ${got ? '' : 'no'}" ${open ? `data-e="${k}"` : ''}>${by?.w && END_SHOT[k] && snap(by.w, END_SHOT[k]) ? shot(snap(by.w, END_SHOT[k])) : photo(e.bg, by?.w, endFace(k))}<b>${got ? e.n : '尚未抵達'}</b>${by?.w ? `<small>${E.char(by.w).name}</small>` : ''}</${tag}>`;
  }).join('')}</div></section></div></section>`);
  $('#back').onclick = back;
  app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
    const k = b.dataset.e, e = ENDS[k], y = db.by[k] || { c: { name: '你', job: 0 } };
    modal(`<div class="look"><div class="stand" style='${bg(e.bg)}'></div><div class="in"><h2>${e.n}</h2>${y.w ? `<p class="when">${esc(y.c.name)}與${E.char(y.w).name}，第 ${y.m} 個月</p>` : ''}${E.fill({ cfg: y.c }, y.l ? e.x2 : e.x, y.w, y.w2).split('|').concat(y.t || []).map(t => `<p>${esc(t)}</p>`).join('')}<div class="row"><button class="btn line" data-close>關閉</button></div></div></div>`);
    if (y.w) people(dlg.querySelector('.stand'), e.bg, [[y.w, endFace(k)]], (w, h) => ({ x: w / 2, y: h * .36, d: Math.min(h * .175, w * .22) }));
  });
  app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const id = b.dataset.m, D = E.dreamOf(id), d = db.dreams[id], one = (k, n) => `<h3>${n}</h3>${d[k] ? D[k + 'T'].split('|').map(t => `<p>${t}</p>`).join('') : '<p class="hint">還有另一種結果，沒有走到。</p>'}`;
    modal(`<div class="in"><h2>${D.name}</h2><p class="when">${E.char(id).name}</p>${one('won', d.won ? D.won : '夢想實現')}${one('lost', d.lost ? D.lost : '沒有實現')}<div class="row"><button class="btn line" data-close>關閉</button></div></div>`);
  });
  app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
    const c = E.char(b.dataset.c);
    modal(`<div class="look"><div class="stand"></div><div class="in"><h2>${c.name}</h2><p>${c.hi ? '「' + esc(c.hi) + '」' : ''}</p><div class="moods">${EXK.map(k => `<button data-x="${k}" aria-pressed="${k === 'smile'}">${EXS[k]}</button>`).join('')}</div><button class="btn line" data-close>關閉</button></div></div>`);
    const [f] = people(dlg.querySelector('.stand'), 'cafe', [[c.id, 'smile']], (w, h) => ({ x: w / 2, y: h * .36, d: Math.min(h * .175, w * .22) }));
    dlg.querySelectorAll('[data-x]').forEach(m => m.onclick = () => { f.set(m.dataset.x); dlg.querySelectorAll('[data-x]').forEach(o => o.setAttribute('aria-pressed', o === m)); });
  });
}

// ── 回憶相簿 ──
const DIM = ['bar', 'city', 'rain', 'restaurant', 'home', 'train'];
// 每段回憶專屬的照片；還沒有的，用場景加人物代替
const snap = (w, k) => typeof SHOTS !== 'undefined' && SHOTS[w]?.split(' ').includes(k) ? `assets/photos/${w}_${k}.webp` : '';
const shot = u => `<span class="ph"><img class="full" ${src(u)} alt="" loading="lazy"></span>`;
// 上線版的照片是打包的（tools/build.py）：快要看到時才載入那一包
const packed = typeof PACK !== 'undefined', packOf = k => { const n = parseInt(k); return isNaN(n) ? 'x' : n === 11 ? 'a' : 'n' + (n >> 3); };
function src(u) { return packed ? `data-ph="${u.slice(14, -5)}"` : `src="${u}"`; }
if (packed) {
  const jobs = {}, get = n => jobs[n] ||= new Promise((ok, no) => { const j = document.createElement('script'); j.src = `assets/photos/${n}.js`; j.onload = ok; j.onerror = () => { delete jobs[n]; no(); }; document.head.append(j); });
  const eye = new IntersectionObserver(L => L.forEach(async ({ isIntersecting, target: t }) => { if (!isIntersecting) return; eye.unobserve(t); const [w, k] = t.dataset.ph.split('_'), n = `${w}_${packOf(k)}`; try { await get(n); t.src = 'data:image/webp;base64,' + PACK[n][k]; } catch { /* 下次打開再試 */ } }), { rootMargin: '500px' });
  new MutationObserver(L => L.forEach(m => m.addedNodes.forEach(n => n.querySelectorAll && [...n.querySelectorAll('[data-ph]'), ...(n.matches('[data-ph]') ? [n] : [])].forEach(i => i.src || eye.observe(i))))).observe(document.body, { childList: true, subtree: true });
}
const photo = (b, w, ex, side = 0) => `<span class="ph ${DIM.includes(b) ? 'dusk' : ''}" style='${bg(b, 1)}'>${w ? `<img src="assets/thumbs/${w}_${ex}.webp" alt="" loading="lazy" style="--x:${side}%">` : ''}</span>`;
let shelf = '';
function album(back) {
  Sound.stop(); Sound.music('theme');
  const L = db.album.map((m, i) => ({ m, i, k: E.moment(m) })).filter(x => x.k), who = [...new Set(L.map(x => x.m.w).reverse())];
  if (!who.includes(shelf)) shelf = '';
  const say = x => E.fill({ cfg: x.m.c }, x.k.q || '', x.m.w).replace(/^…+。?/, '');
  const card = x => `<button class="mem" data-i="${x.i}">${snap(x.m.w, x.k.id) ? shot(snap(x.m.w, x.k.id)) : photo(x.k.bg, x.m.w, x.k.ex, [-11, 0, 10, -5, 7][x.i % 5])}<b>${esc(E.fill({ cfg: x.m.c }, x.k.t, x.m.w))}</b>${x.k.sc ? `<q>${esc(E.fill({ cfg: x.m.c }, x.k.sc, x.m.w))}</q>` : ''}<small>第 ${x.m.m} 個月</small></button>`;
  screen(`<section class="codex album"><div class="sub"><h1>回憶相簿</h1><button class="btn line" id="back">返回</button></div><div class="wrap">
  ${who.length > 1 ? `<div class="faces" role="group" aria-label="看誰的回憶"><button data-w="" aria-pressed="${!shelf}">全部</button>${who.map(w => `<button data-w="${w}" aria-pressed="${shelf === w}"><img src="${img(w, 'smile')}" alt="">${E.char(w).name}</button>`).join('')}</div>` : ''}
  ${who.length ? who.map(w => `<section data-s="${w}" ${shelf && shelf !== w ? 'hidden' : ''}><h2>${E.char(w).name}</h2><div class="mems">${L.filter(x => x.m.w === w).map(card).join('')}</div></section>`).join('') : '<p class="empty">還沒有照片。每一次見面，都會自動留在這裡。</p>'}</div></section>`);
  $('#back').onclick = back;
  app.querySelectorAll('.faces button').forEach(b => b.onclick = () => {
    shelf = b.dataset.w; app.querySelectorAll('.faces button').forEach(o => o.setAttribute('aria-pressed', o === b));
    app.querySelectorAll('[data-s]').forEach(s => { s.hidden = shelf && s.dataset.s !== shelf; });
  });
  const open = i => {
    const x = L.find(q => q.i === i), { m, k } = x, pic = snap(m.w, k.id), near = L.filter(q => q.m.w === m.w), at = near.indexOf(x), f = t => esc(E.fill({ cfg: m.c }, t, m.w));
    Sound.stop();
    modal(`<div class="look memo ${pic ? 'pic' : ''}"><div class="stand" ${pic ? '' : `style='${bg(k.bg)}'`}>${pic ? `<img ${src(pic)} alt="">` : ''}</div><div class="in"><div><h2>${f(k.t)}</h2><p class="when">${E.char(m.w).name}，第 ${m.m} 個月</p></div>
    ${k.sc ? `<p>${f(k.sc)}</p>` : ''}${k.q ? `<blockquote>${esc(say(x))}</blockquote>` : ''}
    ${k.picks.length ? `<div class="picks"><h3>你那時候</h3>${k.picks.map(t => `<p>${f(t)}</p>`).join('')}</div>` : ''}
    <div class="row"><button class="btn" id="live">重溫這一段</button>${k.raw && Sound.has(m.w, k.raw) ? '<button class="btn line" id="hear">再聽一次</button>' : ''}</div>
    <div class="turn"><button id="prev" ${at ? '' : 'disabled'}>上一張</button><button data-close>關閉</button><button id="next" ${at < near.length - 1 ? '' : 'disabled'}>下一張</button></div></div></div>`);
    dlg.onclose = () => { dlg.onclose = null; Sound.stop(); };
    const [face] = pic ? [] : people(dlg.querySelector('.stand'), k.bg, [[m.w, k.ex]], (w, h) => ({ x: w / 2, y: h * .36, d: Math.min(h * .175, w * .22) }));
    $('#prev').onclick = () => open(near[at - 1].i); $('#next').onclick = () => open(near[at + 1].i);
    if ($('#hear')) $('#hear').onclick = async () => {
      const v = await Sound.say(m.w, k.raw); if (!dlg.open) return;
      if (!v) return toast('現在沒有聲音，請到「聲音」把角色語音調大。');
      if (face) { face.lip = Sound.lips; face.talk(true); } v.play(); await v.end; face?.talk(false);
    };
    $('#live').onclick = () => { dlg.onclose = null; replay(m, k.p, () => { album(back); app.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'center' }); }); };
  };
  app.querySelectorAll('.mem').forEach(b => b.onclick = () => open(+b.dataset.i));
}
// 照當時的選擇再演一次，不影響目前的進度
async function replay(m, p, back) {
  const now = S, me = past = { m, quit: () => { if (past !== me) return; past = null; vn = null; Sound.stop(); S = now; back(); } };
  S = { cfg: m.c, m: m.m, st: {}, rel: { [m.w]: { pre: true, stage: 1, b: m.b } } };
  let n = 0;
  await scene(m.w, p, async o => {
    const own = m.y?.[n], q = o[m.o[n++]] || o[0], c = own ? Object.assign([q[0], own[0], 0, 0, own[1]], { y: own[2] || 1 }) : q, box = $('#ch');
    box.innerHTML = `<button><i>${own && !own[2] ? '你說' : '你選'}</i><span>${esc(E.fill(S, c[1], m.w))}</span></button>`;
    await new Promise(r => { box.firstChild.onclick = r; if (skip) setTimeout(r, 200); else if (auto) setTimeout(r, 1800); });
    if (past !== me) return new Promise(() => {});
    box.innerHTML = ''; return c;
  });
  me.quit();
}
title();
}
