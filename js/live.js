// 會動的人物：把設定稿做成有深度的半身網格，用 WebGL 即時變形與打光。
// ・表情之間以光流連續變形，不是兩張圖淡入淡出；眨眼、眼神、口型各自獨立混合。
// ・頭、軀幹、肩膀、頭髮各有彈簧，表情改變時會帶出對應的動作。
// ・背景與人物在同一張畫布上，環境光取自背景的模糊版本，主光依場景設定。
// 人物資料在 assets/live/<id>.js（由 tools/ 內的流程產生），以 LIVE[id] 載入。
const LIVE = {};
const Live = (() => {
  const EX = ['calm', 'smile', 'laugh', 'shy', 'sad', 'angry', 'surprised'];
  // 主光：d 方向（x 右、y 下、z 朝向鏡頭）、c 顏色、k 強度；e 整體曝光、a 環境色染入程度、r 輪廓光
  const SCENE = {
    airport: { d: [-.75, -.35, .5], c: [1, .95, .86], k: 1, e: .8, a: .45, r: .8 },
    bar: { d: [.7, .1, .55], c: [1, .66, .34], k: 1.35, e: .6, a: .6, r: 1.3 },
    book: { d: [.35, -.8, .5], c: [1, .8, .55], k: 1.2, e: .6, a: .5, r: .9 },
    cafe: { d: [-.85, -.25, .45], c: [1, .94, .82], k: 1.3, e: .8, a: .45, r: .9 },
    city: { d: [.85, .05, .5], c: [1, .8, .62], k: 1.3, e: .56, a: .5, r: 1.4 },
    gym: { d: [.2, -.85, .5], c: [.96, .98, 1], k: 1.1, e: .74, a: .4, r: .8 },
    home: { d: [.85, -.15, .45], c: [1, .76, .48], k: 1.4, e: .6, a: .55, r: 1 },
    hospital: { d: [-.1, -.85, .5], c: [.95, 1, .98], k: .9, e: .74, a: .4, r: .6 },
    mountain: { d: [-.5, -.5, .6], c: [1, .84, .86], k: .9, e: .74, a: .6, r: 1 },
    office: { d: [-.3, -.75, .55], c: [.97, .99, 1], k: 1, e: .8, a: .4, r: .8 },
    park: { d: [.8, -.4, .4], c: [1, .9, .68], k: 1.3, e: .78, a: .45, r: 1.1 },
    rain: { d: [-.85, .05, .5], c: [1, .8, .64], k: 1.3, e: .54, a: .5, r: 1.4 },
    restaurant: { d: [-.35, -.75, .5], c: [1, .76, .5], k: 1.3, e: .54, a: .5, r: 1 },
    school: { d: [-.7, -.5, .5], c: [1, .93, .78], k: 1.4, e: .8, a: .4, r: .9 },
    sunset: { d: [-.55, -.1, .35], c: [1, .72, .56], k: 1.1, e: .74, a: .65, r: 1.6 },
    train: { d: [.75, -.2, .45], c: [1, .84, .84], k: 1.1, e: .74, a: .55, r: 1.1 },
    wedding: { d: [-.65, -.5, .5], c: [1, .94, .82], k: 1.2, e: .8, a: .42, r: 1 }
  };
  // 每種表情的身體語言（角度為度，其餘以「眼到嘴的距離」為單位）
  //          軀幹 轉、側傾、前傾　肩　頭 轉、俯仰、側傾　呼吸 幅度、速度　鏡頭
  const POSE = {
    calm: [8, 0, 0, 0, -5, 0, 0, 1, 1, 1], smile: [5, 2.4, 1.5, .03, -4, 1, -5, 1.05, 1.05, 1.02],
    laugh: [10, -3.6, -4, .1, -4, -5, 7, 1.7, 1.6, 1.02], shy: [18, 3.2, 1, .15, -7, 5, -7.5, 1.1, 1.25, 1.03],
    sad: [13, -2.6, 5, -.14, -4, 7, 6, .8, .72, 1.07], angry: [-6, .8, 7, .12, 4, 4, -1.5, 1.7, 1.5, 1.1], surprised: [3, 0, -7, .2, -2, -4, 2, 1.5, 1.7, 1]
  };
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 s; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2;
  layout(location=4) in vec4 b0; layout(location=5) in vec4 b1; layout(location=6) in vec4 b2; layout(location=7) in vec4 tint;
  uniform vec4 F; uniform float d,t,T; uniform vec4 K; uniform float B; uniform vec3 torso,head; uniform vec2 shift; uniform vec3 body; uniform vec4 hair; uniform vec4 view; uniform vec4 sheet;
  out vec4 u0,u1,u2,w0,w1,w2; out vec2 q,su; out vec3 rot; out float bw; out vec4 cc;
  float S(float a,float b,float x){return smoothstep(a,b,x);}
  mat3 R(vec3 a){vec3 c=cos(a),n=sin(a);return mat3(c.z,n.z,0.,-n.z,c.z,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,c.y,-n.y,0.,n.y,c.y)*mat3(c.x,0.,-n.x,0.,1.,0.,n.x,0.,c.x);}
  void main(){
    cc=tint; q=s.xy; float ex=F.x, m=F.z; bw=S(F.y-.42*d,F.y-.2*d,q.y);
    vec2 A=q+a0.xy, C=q+b0.xy;
    u0=vec4(A,A+a0.zw); u1=vec4(A+a1.xy,A+a1.zw); u2=vec4(A+a2.xy,A+a2.zw);
    w0=vec4(C,C+b0.zw); w1=vec4(C+b1.xy,C+b1.zw); w2=vec4(C+b2.xy,C+b2.zw);
    vec2 DA=a0.xy+B*bw*a0.zw+K.x*a1.xy+K.y*a1.zw+K.z*a2.xy+K.w*a2.zw, DB=b0.xy+B*bw*b0.zw+K.x*b1.xy+K.y*b1.zw+K.z*b2.xy+K.w*b2.zw;
    vec3 p=vec3(q+mix(DA,DB,t),s.z*d); float y=(q.y-m)/d, x=(q.x-ex)/d, h=s.w;
    // 頭髮：越往髮尾擺得越多，髮束之間略有時間差
    float len=clamp((y+1.9)/3.6,0.,1.); len*=len; float ph=q.y/d*1.7+q.x/d*2.3;
    p.xy+=h*d*(len*hair.xy+vec2(sin(T*1.25-ph)+.5*sin(T*2.1-ph*1.7),.4*sin(T*1.6-ph))*(.012+.05*len)*hair.z);
    // 呼吸與肩膀
    float c=exp(-pow((y-3.)/1.4,2.)); p.x+=(p.x-ex)*body.x*.013*c*S(.9,1.8,y); p.z+=d*.1*body.x*c; p.y-=d*.026*body.x*(1.-S(2.2,6.,y));
    float sh=S(.8,1.9,y)*(1.-.55*S(2.6,6.,y))*S(.2,1.25,abs(x)); p.y-=d*body.y*sh; p.x-=sign(x)*d*body.y*.22*sh;
    // 頭：繞頸根旋轉，往下漸弱；長髮只跟一部分
    float fz=1.-S(.75,1.5,y); p.z*=1.-.45*fz; float wh=mix(1.-S(.8,1.75,y),1.-S(.8,3.6,y),h);/* 下巴以上整塊一起動，臉不變形 */ vec3 P=vec3(ex,m+1.05*d,-.35*d); p=R(head*wh)*(p-P)+P; p.xy+=wh*shift*d;
    // 軀幹：從髖部往上彎
    float wt=1.-S(1.5,8.5,y); P=vec3(ex,m+7.6*d,0.); vec3 ta=vec3(torso.x*(.55+.45*wt)*(1.-.8*wh),torso.y*(.3+.7*wt)*(1.-.6*wh),torso.z*(.4+.6*wt)); p=R(ta)*(p-P)+P;
    rot=vec3(ta.xy+head.xy*wh,ta.z+head.z*wh);
    float per=20.*d/(20.*d-p.z); vec2 o=vec2(ex,m); p.xy=o+(p.xy-o)*per;
    gl_Position=vec4((p.xy-vec2(ex,F.y))*view.xy+view.zw,0.,1.); su=(q-sheet.xy)/sheet.zw;
  }`;
  const LIB = `
  vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
  float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec3 grade(vec3 c,vec2 f,float T){ c=c/(1.+max(max(c.r,max(c.g,c.b))-.82,0.)*.75); c=pow(max(c,0.),vec3(1./2.2)); vec2 v=f-.5; c*=1.-dot(v,v)*.42; return c+(rnd(gl_FragCoord.xy+fract(T)*61.)-.5)*.02; }`;
  const FS = `#version 300 es
  precision highp float;
  in vec4 u0,u1,u2,w0,w1,w2; in vec2 q,su; in vec3 rot; in float bw; in vec4 cc;
  uniform sampler2D body_,nrm,msk,live,hA,hB,bg; uniform vec2 HW; uniform vec4 rx; uniform vec2 ry; uniform float iA,iB,t,B,T,soft,dim; uniform vec4 K; uniform vec2 res; uniform vec4 bgv; uniform vec3 ld,lc; uniform vec4 lk;
  out vec4 o;${LIB}
  vec4 cell(vec2 v,float i,float r){ // r: 0 閉眼 1 左 2 右 3 開口 4 圓唇
    bool e=r<3.; float y0=e?rx.z:ry.x,y1=e?rx.w:ry.y,he=rx.w-rx.z,hm=ry.y-ry.x,tot=3.*he+2.*hm; float x=clamp((v.x-rx.x)/(rx.y-rx.x),.004,.996),y=clamp(v.y,y0+.8,y1-.8)-y0;
    y+=e?r*he:3.*he+(r-3.)*hm; vec4 c=texture(live,vec2((x+i)/7.,y/tot),soft); c.a*=step(rx.x,v.x)*step(v.x,rx.y)*step(y0,v.y)*step(v.y,y1); return c; }
  vec4 face(sampler2D h,float i,vec4 a,vec4 b,vec4 c){
    vec4 k=texture(h,a.xy/HW,soft)*smoothstep(-.5,3.,a.y); vec4 g;
    if(K.x>.01){g=cell(b.xy,i,1.);k.rgb=mix(k.rgb,g.rgb*k.a,g.a*K.x);}
    if(K.y>.01){g=cell(b.zw,i,2.);k.rgb=mix(k.rgb,g.rgb*k.a,g.a*K.y);}
    if(B>.01){g=cell(a.zw,i,0.);k.rgb=mix(k.rgb,g.rgb*k.a,g.a*B*bw);}
    if(K.z>.01){g=cell(c.xy,i,3.);k.rgb=mix(k.rgb,g.rgb*k.a,g.a*K.z);}
    if(K.w>.01){g=cell(c.zw,i,4.);k.rgb=mix(k.rgb,g.rgb*k.a,g.a*K.w);}
    return k; }
  void main(){
    vec4 M=texture(msk,su),N=texture(nrm,su),c; bool st=cc.a>.001; // 細碎髮絲直接用頂點顏色
    if(st)c=vec4(cc.rgb*cc.a,cc.a); else c=texture(body_,su,soft);
    if(!st&&M.r>.004){vec4 h=mix(face(hA,iA,u0,u1,u2),face(hB,iB,w0,w1,w2),t); c=mix(c,h,M.r);}
    if(c.a<.004)discard; vec3 al=lin(c.rgb/c.a);
    vec2 f=gl_FragCoord.xy/res; f.y=1.-f.y;
    vec3 n=vec3(N.rg*2.-1.,0.); n.z=sqrt(max(1.-dot(n.xy,n.xy),.02)); n.x+=sin(rot.x)*n.z; n.y-=sin(rot.y)*n.z; float cr=cos(rot.z),sr=sin(rot.z); n.xy=vec2(cr*n.x-sr*n.y,sr*n.x+cr*n.y); n=normalize(n);
    vec2 bu=bgv.xy+(f-.5)*bgv.zw;
    vec3 far=lin(textureLod(bg,vec2(.5),8.).rgb), env=vec3(0.), near=lin(textureLod(bg,clamp(bu+n.xy*.1,.01,.99),5.).rgb);
    for(int i=0;i<7;i++){float g=float(i)*2.4,h=.17*sqrt((float(i)+.5)/7.);env+=lin(textureLod(bg,vec2(.5+n.x*.36,.46+n.y*.34)+vec2(cos(g),sin(g))*h,6.).rgb)/7.;}
    float af=dot(far,vec3(.33))+.02; vec3 amb=mix(vec3(1.),env/af,.62); amb/=1.+.25*max(dot(amb,vec3(.33))-1.,0.);
    amb=mix(vec3(dot(amb,vec3(.33))),amb,lk.z);
    float w=max(dot(n,normalize(ld))*.55+.45,0.); w=w*w*(1.9-.55*w); vec3 key=lc*lk.x*w*1.3;
    vec3 L=(amb*.52+key*.62); al=mix(al,al*al*1.18,.22); // 去掉攝影棚的平光
    vec3 col=al*L*lk.y;
    // 皮膚的柔光：明暗交界帶一點暖色
    float skin=smoothstep(.02,.16,al.r-al.b)*smoothstep(.12,.3,al.r); col+=al*vec3(.09,.025,.012)*skin*lk.y*exp(-pow((w-.35)/.22,2.));
    // 輪廓光與背景溢光
    float ed=st?.75:1.-smoothstep(.42,.86,N.b), up=.55+.45*-n.y, sd=smoothstep(-.35,.85,dot(normalize(n.xy+1e-4),normalize(ld.xy+1e-4)));
    vec3 rc=near*1.1+lc*lk.x*lk.y*.3*sd; float tx=.35+3.2*dot(al,vec3(.33)); col+=rc*lk.w*ed*ed*(.05+.8*al)*min(tx,1.6)*(.45+.55*up); if(!st)col=mix(col,lin(textureLod(bg,bu,4.5).rgb),ed*.16*smoothstep(1.,.55,c.a)+ed*ed*.05);
    col*=dim; o=vec4(grade(col,f,T)*c.a,c.a);
  }`;
  const BV = `#version 300 es
  layout(location=0) in vec4 s; void main(){gl_Position=vec4(s.xy,0.,1.);}`;
  const BF = `#version 300 es
  precision highp float; uniform sampler2D bg; uniform vec2 res; uniform vec4 bgv; uniform float T,blur; out vec4 o;${LIB}
  void main(){vec2 f=gl_FragCoord.xy/res;f.y=1.-f.y;vec2 u=bgv.xy+(f-.5)*bgv.zw,p=vec2(1./1600.,1./900.)*blur;vec3 c=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*2.4,r=sqrt((float(i)+.5)/12.);c+=lin(textureLod(bg,u+vec2(cos(a),sin(a))*r*p,1.).rgb);}o=vec4(grade(c/12.,f,T),1.);}`;

  let cv, gl, P, Q, quad, bgT = {}, people = {}, cur = null, raf = 0, last = 0;
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const prog = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  function init() {
    if (cv && gl && !gl.isContextLost()) return true;
    if (cv) { cv.remove(); cv = null; gl = null; } // 上次沒建成，或畫面被系統收走了：換一張新的畫布重來
    const me = cv = document.createElement('canvas'); cv.className = 'live'; cv.setAttribute('aria-hidden', 'true');
    gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    const setup = () => { P = prog(VS, FS); Q = prog(BV, BF); quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); bgT = {}; people = {}; };
    try { setup(); } catch (e) { console.warn(e); gl = null; return false; }
    me.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(mend, 1200); });
    me.addEventListener('webglcontextrestored', () => { if (cv !== me) return; setup(); again(); });
    return true;
  }
  const again = () => { const c = cur; if (c?.host.isConnected) show(c.host, c.o).catch(e => c.o.fail?.(e)); };
  const mend = () => { if (cv && gl?.isContextLost() && !document.hidden) again(); }; // 手機切到別的 App 再回來，瀏覽器不一定會還原畫面，自己重建
  const tries = async (f, n = 3) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) throw e; await new Promise(r => setTimeout(r, 500 * i)); } }; // 網路不穩時多試幾次
  const pic = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function tex(i, pre) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  const bytes = b => Int8Array.from(atob(b), c => c.charCodeAt(0));
  const jobs = {};
  const script = id => LIVE[id] ? Promise.resolve() : tries(() => jobs[id] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `assets/live/${id}.js`; s.onload = ok; s.onerror = () => { delete jobs[id]; s.remove(); no(Error(id)); }; document.head.append(s); }));
  const scene = async n => bgT[n] ||= (await script('bg_' + n), tex(await pic(LIVE['bg_' + n])));
  async function person(id) {
    if (people[id]) return people[id].use = performance.now(), people[id];
    await script(id); const m = LIVE[id], I = await Promise.all([m.sheet, m.nrm, m.msk, m.live, ...m.ex].map(pic)); if (people[id]) return people[id];
    const nx = m.X.length, ny = m.Y.length, z = bytes(m.z), h = bytes(m.hair), fl = bytes(m.flow), S = new Float32Array(nx * ny * 4), [i0, j0, fw, fh] = m.fi, sz = fw * fh * 2;
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) S.set([m.X[i], m.Y[j], z[k] / 50, Math.max(0, h[k] / 127)], k * 4);
    const V = EX.map((_, e) => { const a = new Float32Array(nx * ny * 12); for (let f = 0; f < 6; f++) { const o = (e * 6 + f) * sz, s = m.fs[e * 6 + f]; for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const v = ((j + j0) * nx + i + i0) * 12 + f * 2, u = o + (j * fw + i) * 2; a[v] = fl[u] * s; a[v + 1] = fl[u + 1] * s; } } return a; });
    const K = 9, sn = m.str.length, SS = new Float32Array(sn * K * 8), SC = new Float32Array(sn * K * 8), SV = EX.map(() => new Float32Array(sn * K * 24)), SI = new Uint32Array(sn * (K - 1) * 6);
    const lo = (L, v) => { let a = 0; while (a < L.length - 2 && L[a + 1] < v) a++; return a + (v - L[a] > L[a + 1] - v ? 1 : 0); };
    m.str.forEach((g, n) => { for (let k = 0; k < K; k++) { const x = g[k * 2], y = g[k * 2 + 1], o = Math.min(k, K - 2), dx = g[o * 2 + 2] - g[o * 2], dy = g[o * 2 + 3] - g[o * 2 + 1], l = Math.hypot(dx, dy) || 1, c = lo(m.Y, y) * nx + lo(m.X, x), u = k / (K - 1), w = .75 * (1 - .55 * u);
      for (let e = 0; e < 2; e++) { const v = (n * K + k) * 2 + e, f = e ? w : -w; SS.set([x - dy / l * f, y + dx / l * f, z[c] / 50, Math.max(.75, h[c] / 127) + .5 * u], v * 4); SC.set([g[18] / 255, g[19] / 255, g[20] / 255, g[21] * Math.min(1, u * 5) * (1 - u * u * .85)], v * 4); V.forEach((a, i) => SV[i].set(a.subarray(c * 12, c * 12 + 12), v * 12)); }
      if (k < K - 1) { const a = (n * K + k) * 2; SI.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], (n * (K - 1) + k) * 6); } } });
    const ix = new Uint32Array((nx - 1) * (ny - 1) * 6); for (let j = 0, k = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++, k += 6) { const a = j * nx + i; ix.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], k); }
    const buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
    const old = Object.entries(people).sort((a, b) => a[1].use - b[1].use); while (old.length > 2) { const [k, p] = old.shift(); if (cur?.cast.some(a => a.id === k)) continue; [p.sheet, p.nrm, p.msk, p.live, ...p.ex].forEach(t => gl.deleteTexture(t)); [p.S, p.ix, ...p.V, p.SS, p.SC, p.SI, ...p.SV].forEach(b => gl.deleteBuffer(b)); delete people[k]; }
    return people[id] = { m, d: m.m - m.e, use: performance.now(), n: ix.length, S: buf(S), V: V.map(v => buf(v)), ix: buf(ix, gl.ELEMENT_ARRAY_BUFFER), sn: SI.length, SS: buf(SS), SC: buf(SC), SV: SV.map(v => buf(v)), SI: buf(SI, gl.ELEMENT_ARRAY_BUFFER), sheet: tex(I[0], true), nrm: tex(I[1]), msk: tex(I[2]), live: tex(I[3]), ex: I.slice(4).map(i => tex(i, true)) };
  }

  // ── 演員：表情、視線、口型與姿勢 ──
  const R = (a, b) => a + Math.random() * (b - a), ease = x => x * x * (3 - 2 * x);
  class Actor {
    constructor(id, ex, o) {
      Object.assign(this, { id, x: 0, y: 0, z: 1, blur: 0, dim: 1, flip: 1, ...o, A: ex, B: ex, t: 1, want: ex, born: 0, talking: false, off: false, g: [], T: R(0, 90), blink: -1, nb: R(1, 3), ng: R(1, 2.5), gz: 0, gt: 0, ka: 0, ko: 0, ta: 0, to: 0, nk: 0, ns: R(5, 9), sway: 1, br: 0, amp: 1, rate: 1 });
      this.p = POSE[ex].slice(0, 7); this.v = this.p.map(() => 0); this.dm = 1; this.hx = 0; this.hv = 0; this.hy = 0; this.hw = 0; this.nod = R(1, 2);
    }
    set(ex) { if (ex === this.want || !POSE[ex]) return; this.want = ex; if (still.matches) { this.A = this.B = ex; this.t = 1; this.p = POSE[ex].slice(0, 7); } }
    act(n) { this.g.push([n, 0]); }
    talk(v) { this.talking = v; if (v) { this.nk = 0; this.wait = 0; } }
    step(dt) {
      this.T += dt; this.born += dt;
      if (this.t < 1) this.t = Math.min(1, this.t + dt / this.dur);
      if (this.t >= 1 && this.B !== this.want) { // 換表情前先眨一下眼，身體同時開始動
        this.A = this.B; this.B = this.want; this.t = 0; this.dur = { surprised: .26, angry: .5, sad: .85, shy: .62 }[this.B] || .5; if (this.B !== 'surprised') this.blink = 0; this.gt = this.B === 'shy' || this.B === 'sad' ? R(.2, .5) : 0; this.ng = R(1.4, 2.6);
        const g = { laugh: 'laugh', smile: 'nod1', sad: 'sigh', surprised: 'startle', angry: 'shake', shy: 'tuck' }[this.B]; if (g) this.act(g);
      }
      const q = POSE[this.B], idle = still.matches ? 0 : 1, T = this.T, N = (f, s) => (Math.sin(T * f + s) + .6 * Math.sin(T * f * 1.73 + s * 2.1) + .35 * Math.sin(T * f * 2.9 + s)) / 1.95;
      if ((this.ns -= dt) < 0) { this.ns = R(6, 12); this.sway = R(-1, 1); if (!this.talking && Math.random() < .35 && this.off) this.act('nod1'); }
      const tg = [q[0] + this.sway * 3 + N(.31, 1) * 1.2, q[1] + this.sway * 1.1 + N(.27, 4) * .5, q[2] + N(.23, 2) * .7, q[3], q[4] - this.sway * 2 + N(.52, 7) * 1.7, q[5] + N(.44, 3) * 1.2, q[6] + N(.37, 9) * 1.3];
      if (this.off) { tg[5] += 1; tg[6] += 1.6; } if (this.talking) { tg[2] += .8; tg[5] += (this.ka - .3) * 1.8; }
      for (const g of this.g) {
        const u = g[1] += dt, k = g[0], e = Math.exp(-u * 2.2);
        if (k === 'nod1') tg[5] += 7 * Math.max(0, Math.sin(u * 7.5)) * (u < .84); else if (k === 'shake') { tg[4] += 6 * Math.sin(u * 8) * e; }
        else if (k === 'laugh') { const b = Math.max(0, Math.sin(u * 23)) * Math.exp(-u * 1.1); tg[3] += .11 * b; tg[5] -= 4 * Math.exp(-u) + 2.4 * b; tg[2] += 1.6 * b; } else if (k === 'sigh') { const b = u < 1 ? ease(u) : Math.max(0, 1 - (u - 1) / 1.3); this.lung = b * 1.6; tg[3] += .05 * b - .03; }
        else if (k === 'startle') { tg[3] += .16 * e; tg[2] -= 4 * e; tg[5] -= 5 * e; this.lung = 1.6 * e; } else if (k === 'tuck') { const b = Math.sin(Math.min(1, u / 1.7) * Math.PI); tg[5] += 6 * b; tg[4] += 5 * b; tg[3] += .06 * b; }
      }
      this.g = this.g.filter(g => g[1] < 2.6); if (!this.g.length) this.lung = 0;
      const W = [3.4, 3.2, 3.6, 8, 6.4, 6.8, 5.2]; // 頭比軀幹先到
      tg[4] = Math.max(-9, Math.min(9, tg[4])); tg[5] = Math.max(-7, Math.min(9, tg[5])); // 限制轉頭與點頭，五官比例不跑掉
      if (idle) for (let i = 0, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; i < n; i++) for (let k = 0; k < 7; k++) { this.v[k] += (W[k] * W[k] * (tg[k] - this.p[k]) - 1.55 * W[k] * this.v[k]) * h; this.p[k] += this.v[k] * h; }
      this.amp += (q[7] - this.amp) * dt * 2; this.rate += (q[8] - this.rate) * dt * 2; this.br += dt * this.rate * 1.35; const b = Math.sin(this.br); this.breath = idle * ((b > 0 ? Math.pow(b, .8) : b * .8) * this.amp + (this.lung || 0));
      // 頭髮：追著頭走的彈簧，差值就是擺動
      const tx = -(this.p[6] + this.p[1] * 1.6) * .05 + this.p[4] * .013 + this.p[0] * .01, ty = -this.p[3] * .5 + this.p[5] * .008;
      for (let i = 0, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; i < n; i++) { this.hv += (30 * (tx - this.hx) - 3.4 * this.hv) * h; this.hx += this.hv * h; this.hw += (46 * (ty - this.hy) - 5 * this.hw) * h; this.hy += this.hw * h; }
      this.hair = [(this.hx - tx) * 1.1, (this.hy - ty) * .7, idle];
      // 眨眼、視線、口型
      if (this.blink >= 0) { this.blink += dt; if (this.blink > .27) { this.blink = -1; this.nb = Math.random() < .14 ? .12 : R(2, 5.2); } } else if (idle && (this.nb -= dt) < 0) this.blink = 0;
      const u = this.blink; this.kb = u < 0 ? 0 : u < .08 ? ease(u / .08) : u < .12 ? 1 : Math.max(0, 1 - ease(Math.min(1, (u - .12) / .15)));
      if (idle && (this.ng -= dt) < 0) { const away = Math.random() < (this.talking ? .4 : .28); this.gt = away ? R(.3, .75) * (Math.random() < .5 ? -1 : 1) : R(-.08, .08); this.ng = away ? R(.5, 1.3) : R(1.6, 4); if (Math.abs(this.gt - this.gz) > .5 && Math.random() < .5) this.blink = 0; }
      this.gz += (this.gt - this.gz) * Math.min(1, dt * 26);
      let deaf = false; if (this.talking && this.lip) { [this.ta, this.to] = this.lip(); if (this.ta + this.to > .04) this.wait = -1; else if (this.wait >= 0) deaf = (this.wait += dt) > 1.1; } // 整句都讀不到聲音時，嘴巴照一般說話的節奏動
      if (this.talking && this.lip && !deaf) { if ((this.nod -= dt) < 0 && this.ta > .4) { this.nod = R(.9, 2); this.v[5] += R(10, 22); this.v[6] += R(-9, 9); } }
      else if (this.talking) { if ((this.nk -= dt) < 0) { const r = Math.random(); this.nk = R(.09, .19); [this.ta, this.to] = r < .2 ? [.05, .05] : r < .68 ? [R(.45, 1), 0] : [R(0, .25), R(.5, .95)]; } if ((this.nod -= dt) < 0) { this.nod = R(1.1, 2.4); this.v[5] += R(10, 24); this.v[6] += R(-9, 9); } } else this.ta = this.to = 0;
      const m = Math.min(1, dt * (this.lip ? 24 : 17)); this.ka += (this.ta - this.ka) * m; this.ko += (this.to - this.ko) * m;
      this.dm += ((this.off ? .86 : 1) - this.dm) * Math.min(1, dt * 4);
    }
  }

  let fit = 1, lag = 0, slow = 0;
  function frame(now) {
    raf = 0; const c = cur; if (!c || !cv.isConnected || document.hidden) return;
    const gap = now - last, dt = Math.min(.06, gap / 1000 || .016); last = now; c.T += dt;
    if (gap > 42 && c.on && ++c.n > 3) { slow++; lag += gap; } else if (slow) { slow -= .5; if (slow <= 0) slow = lag = 0; } // 連續多格都慢才降低解析度；偶爾卡一下不算
    if (slow >= 6 && lag > 400 && fit > .35) { fit = Math.max(.35, fit * (lag / slow > 120 ? .55 : .8)); slow = lag = 0; }
    const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (w * h || 1))) * fit, W = Math.round(w * r), H = Math.round(h * r); if (!W || !H) return void loop();
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const lead = c.cast[0], z = (c.zoom ??= 1), zt = lead ? POSE[lead.B][9] * (c.push || 1) : 1; c.zoom += (zt - z) * Math.min(1, dt * .9);
    const px = still.matches ? 0 : Math.sin(c.T * .13) * .012, asp = w / h / (16 / 9), zb = .93 / (1 + (c.zoom - 1) * .45) / (1 + .02 * Math.sin(c.T * .07)), bv = [.5 + px * .5 + (c.bx || 0) * (1 - Math.min(1, asp)), .5, asp > 1 ? zb : zb * asp, asp > 1 ? zb / asp : zb];
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const bgx = bgT[c.bg], at = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    if (bgx) { gl.useProgram(Q.p); for (let i = 1; i < 8; i++) gl.disableVertexAttribArray(i); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); at(0, bgx); gl.uniform1i(Q.u.bg, 0); gl.uniform2f(Q.u.res, W, H); gl.uniform4fv(Q.u.bgv, bv); gl.uniform1f(Q.u.T, c.T); gl.uniform1f(Q.u.blur, c.cast.length ? 7 : 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    const L = SCENE[c.bg] || SCENE.cafe, D = Math.PI / 180;
    if (bgx) for (const a of [...c.cast].sort((a, b) => a.z - b.z)) {
      const p = people[a.id]; if (!p) continue; p.use = now; a.step(dt); const m = p.m, u = P.u, f = c.frame(w, h, a), s = f.d / p.d * (a.z >= 1 ? c.zoom : 1);
      gl.useProgram(P.p); const vb = (l, b, n, st, o) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, o); };
      vb(0, p.S, 4, 0, 0); const A = p.V[EX.indexOf(a.A)], B = p.V[EX.indexOf(a.B)]; for (let i = 0; i < 3; i++) { vb(1 + i, A, 4, 48, i * 16); vb(4 + i, B, 4, 48, i * 16); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.ix);
      [p.sheet, p.nrm, p.msk, p.live, p.ex[EX.indexOf(a.A)], p.ex[EX.indexOf(a.B)], bgx].forEach((t, i) => at(i, t)); ['body_', 'nrm', 'msk', 'live', 'hA', 'hB', 'bg'].forEach((n, i) => gl.uniform1i(u[n], i));
      const e = a.p, fc = still.matches ? 1 : ease(a.t), sy = f.flip || 1;
      gl.uniform4f(u.F, m.x, m.e, m.m, 0); gl.uniform1f(u.d, p.d); gl.uniform1f(u.t, fc); gl.uniform1f(u.T, a.T); gl.uniform4f(u.K, Math.max(0, -a.gz), Math.max(0, a.gz), a.ka, a.ko); gl.uniform1f(u.B, a.kb);
      gl.uniform3f(u.torso, sy * e[0] * D, e[2] * D, e[1] * D); gl.uniform3f(u.head, sy * e[4] * D, e[5] * D, e[6] * D); gl.uniform2f(u.shift, e[4] * .004, e[5] * .004); gl.uniform3f(u.body, a.breath, e[3], 0); gl.uniform4f(u.hair, ...a.hair, 0);
      gl.uniform4f(u.view, 2 * s / w, -2 * s / h, f.x * 2 / w - 1, 1 - f.y * 2 / h); gl.uniform4f(u.sheet, m.x0, m.y0, m.SW, m.SH); gl.uniform2f(u.HW, m.W, m.H); const q = m.rect; gl.uniform4f(u.rx, q[0], q[1], q[2], q[3]); gl.uniform2f(u.ry, q[4], q[5]);
      gl.uniform1f(u.iA, EX.indexOf(a.A)); gl.uniform1f(u.iB, EX.indexOf(a.B)); gl.uniform1f(u.soft, a.blur); gl.uniform1f(u.dim, a.dim * a.dm); gl.uniform2f(u.res, W, H); gl.uniform4fv(u.bgv, bv); gl.uniform3fv(u.ld, L.d); gl.uniform3fv(u.lc, L.c); gl.uniform4f(u.lk, L.k, L.e, L.a, L.r);
      gl.disableVertexAttribArray(7); gl.vertexAttrib4f(7, 0, 0, 0, 0); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0);
      if (p.sn) { vb(0, p.SS, 4, 0, 0); vb(7, p.SC, 4, 0, 0); const A = p.SV[EX.indexOf(a.A)], B = p.SV[EX.indexOf(a.B)]; for (let i = 0; i < 3; i++) { vb(1 + i, A, 4, 48, i * 16); vb(4 + i, B, 4, 48, i * 16); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.SI); gl.drawElements(gl.TRIANGLES, p.sn, gl.UNSIGNED_INT, 0); }
    }
    if (bgx && !c.on) { c.on = 1; cv.classList.add('on'); }
    loop();
  }
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (cur) loop(); setTimeout(mend, 600); });

  // o: { bg, cast: [{ id, ex, x, z, blur, dim }], frame(w, h, actor) → { x, y, d } }；d 是眼到嘴的像素距離，(x, y) 是眼睛的位置
  async function show(host, o) {
    if (!init()) throw Error('no webgl2');
    const c = cur = { host, o, bg: o.bg, bx: o.bx, push: o.push, frame: o.frame, T: 0, n: 0, cast: [] }; cv.classList.remove('on'); host.prepend(cv);
    const all = o.actors; await scene(o.bg); if (cur !== c) return; last = performance.now();
    await Promise.all(all.map(a => person(a.id))); if (cur !== c) return; c.cast = all; loop();
  }
  return { EX, Actor, show, warm: id => script(id).catch(() => {}), ok: init, bright: n => (SCENE[n] || SCENE.cafe).e / SCENE.cafe.e, get fit() { return fit; }, get cur() { return cur; }, people };
})();
