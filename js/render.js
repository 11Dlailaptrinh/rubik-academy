/* Vẽ khối Rubik 3D (canvas, chiếu trực giao) và sơ đồ nhìn từ trên (SVG). */
(function (root) {
  'use strict';
  const C = root.Cube;
  const NS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];
  const GRAY = '#4b5160', BODY = '#14161b';
  const TANGENTS = NS.map(n => n[0] !== 0 ? [[0, 1, 0], [0, 0, 1]] : n[1] !== 0 ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]);
  const BODY_PTS = [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5];
  const nIdx = n => n[1] ? (n[1] > 0 ? 0 : 1) : n[2] ? (n[2] > 0 ? 2 : 3) : (n[0] > 0 ? 4 : 5);
  const sKey = (x, y, z, ni) => ((x + 16) << 15) | ((y + 16) << 10) | ((z + 16) << 5) | ni;
  const COORDS_CACHE = Object.create(null);
  function coordsOf(NN) {
    let cs = COORDS_CACHE[NN];
    if (!cs) { cs = []; for (let i = 0; i < NN; i++) cs.push(NN === 3 ? i - 1 : 2 * i - (NN - 1)); COORDS_CACHE[NN] = cs; }
    return cs;
  }
  function axisRotMat(k, a) {
    const c = Math.cos(a), s = Math.sin(a), ic = 1 - c, kx = k[0], ky = k[1], kz = k[2];
    return [
      c + kx * kx * ic, kx * ky * ic - kz * s, kx * kz * ic + ky * s,
      ky * kx * ic + kz * s, c + ky * ky * ic, ky * kz * ic - kx * s,
      kz * kx * ic - ky * s, kz * ky * ic + kx * s, c + kz * kz * ic
    ];
  }

  /* ---- ma trận xoay 3x3 (hàng ưu tiên) ---- */
  function matFromYP(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  }
  // Đi theo cung ngắn nhất, kể cả khi cảm biến đổi dấu quaternion.
  function slerp(a,b,t){
    const dot=a.reduce((sum,v,i)=>sum+v*b[i],0);
    const angle=Math.acos(Math.min(1,Math.abs(dot)));
    const sin=Math.sin(angle);
    const u=sin<1e-5?1-t:Math.sin((1-t)*angle)/sin;
    const v=(sin<1e-5?t:Math.sin(t*angle)/sin)*(dot<0?-1:1);
    return a.map((x,i)=>x*u+b[i]*v);
  }
  function gyroMatrix([w,x,y,z]){
    return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
      2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
      2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
  }
  function relativePose([a,b,c,d],[w,x,y,z]){
    return [a*w+b*x+c*y+d*z,a*x-b*w-c*z+d*y,
      a*y+b*z-c*w-d*x,a*z-b*y+c*x-d*w];
  }
  function gyroAxis(home,pose){
    const [w,...v]=relativePose(home,pose);
    const size=Math.hypot(...v);
    if(Math.abs(w)<.42 || Math.abs(w)>.89)return 0;
    const i=v.findIndex(n=>Math.abs(n)>.9*size);
    return i<0?0:(i+1)*Math.sign(w*v[i]);
  }
  const matMul = (A, B) => {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
    return r;
  };
  const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  function orthonormal(M) {
    let a = M.slice(0, 3), b = M.slice(3, 6);
    const n = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map(x => x / l); };
    a = n(a);
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    b = n([b[0] - d * a[0], b[1] - d * a[1], b[2] - d * a[2]]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return [...a, ...b, ...c];
  }

  // sticker bo góc, dựng trong mặt phẳng của mặt (mảng phẳng [a0, b0, a1, b1, ...] để tránh cấp phát khi vẽ)
  const makeSticker = (h, r) => {
    const out = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sa, sb], ci) => {
      for (let k = 0; k <= 4; k++) {
        const t = ci * Math.PI / 2 + k * Math.PI / 8;
        out.push(sa * (h - r) + r * Math.cos(t), sb * (h - r) + r * Math.sin(t));
      }
    });
    return new Float64Array(out);
  };
  const STICKER = makeSticker(0.43, 0.1);
  const STICKER_BIG = makeSticker(0.44, 0.08);

  /* o: {cx, cy, scale, yaw, pitch | mat, persp, colorFn, N, anim:{k, lay, angle}} */
  function drawCube(ctx, state, o) {
    const map = new Map();
    for (let i = 0; i < state.length; i++) {
      const s = state[i];
      map.set(sKey(s.p[0], s.p[1], s.p[2], nIdx(s.n)), s);
    }
    const M = o.mat || matFromYP(o.yaw, o.pitch);
    const anim = o.anim;
    const MR = anim ? matMul(M, axisRotMat(anim.k, anim.angle)) : M;
    const D = o.persp || 0; // khoảng cách camera (đơn vị = 1 khối con); 0 = chiếu song song
    const NN = o.N || 3, cs = coordsOf(NN), kk = NN === 3 ? 1 : 3 / (2 * NN), uu = NN === 3 ? 1 : 3 / NN, stk0 = NN === 3 ? STICKER : STICKER_BIG;
    const step = NN === 3 ? 1 : 2, lim = cs[cs.length - 1];
    const halfU = uu * 0.5;
    // tính sẵn pháp tuyến và vector tiếp tuyến (đã nhân uu) trong hệ toạ độ camera cho cả 6 hướng
    const prepBasis = mat => NS.map((n, ni) => {
      const [t1, t2] = TANGENTS[ni];
      return {
        nx: mat[0] * n[0] + mat[1] * n[1] + mat[2] * n[2],
        ny: mat[3] * n[0] + mat[4] * n[1] + mat[5] * n[2],
        nz: mat[6] * n[0] + mat[7] * n[1] + mat[8] * n[2],
        t1x: (mat[0] * t1[0] + mat[1] * t1[1] + mat[2] * t1[2]) * uu,
        t1y: (mat[3] * t1[0] + mat[4] * t1[1] + mat[5] * t1[2]) * uu,
        t1z: (mat[6] * t1[0] + mat[7] * t1[1] + mat[8] * t1[2]) * uu,
        t2x: (mat[0] * t2[0] + mat[1] * t2[1] + mat[2] * t2[2]) * uu,
        t2y: (mat[3] * t2[0] + mat[4] * t2[1] + mat[5] * t2[2]) * uu,
        t2z: (mat[6] * t2[0] + mat[7] * t2[1] + mat[8] * t2[2]) * uu
      };
    });
    const basisS = prepBasis(M), basisM = anim ? prepBasis(MR) : basisS;
    const units = [];
    const pt = [0, 0, 0], nb = [0, 0, 0];
    for (let xi = 0; xi < NN; xi++) {
      const x = cs[xi], xk = x * kk; pt[0] = x;
      for (let yi = 0; yi < NN; yi++) {
        const y = cs[yi], yk = y * kk; pt[1] = y;
        for (let zi = 0; zi < NN; zi++) {
          const z = cs[zi], zk = z * kk; pt[2] = z;
          const moving = anim ? !!anim.lay(pt) : false;
          const mat = moving ? MR : M;
          const bas = moving ? basisM : basisS;
          for (let ni = 0; ni < 6; ni++) {
            const n = NS[ni];
            const nx = x + n[0] * step, ny = y + n[1] * step, nz = z + n[2] * step;
            // mặt áp vào ô con khác: chỉ lộ khi 2 ô kề nhau khác trạng thái quay (tại mặt cắt khi đang xoay)
            if (Math.abs(nx) <= lim && Math.abs(ny) <= lim && Math.abs(nz) <= lim) {
              if (!anim) continue;
              nb[0] = nx; nb[1] = ny; nb[2] = nz;
              if (moving === !!anim.lay(nb)) continue;
            }
            const cx0 = xk + n[0] * halfU, cy0 = yk + n[1] * halfU, cz0 = zk + n[2] * halfU;
            const vcx = mat[0] * cx0 + mat[1] * cy0 + mat[2] * cz0;
            const vcy = mat[3] * cx0 + mat[4] * cy0 + mat[5] * cz0;
            const vcz = mat[6] * cx0 + mat[7] * cy0 + mat[8] * cz0;
            const b = bas[ni];
            // ẩn mặt quay lưng về camera trước khi tính các đỉnh
            const facing = D ? b.nx * -vcx + b.ny * -vcy + b.nz * (D - vcz) : b.nz;
            if (facing <= 1e-3) continue;
            const dz = D - vcz;
            const depth = D ? -(vcx * vcx + vcy * vcy + dz * dz) : vcz;
            units.push({ depth, vcx, vcy, vcz, b, st: map.get(sKey(x, y, z, ni)) });
          }
        }
      }
    }
    units.sort((a, b) => a.depth - b.depth);
    const ocx = o.cx, ocy = o.cy, sc = o.scale, bodyCol = o.body || BODY, colorFn = o.colorFn, mapColor = o.mapColor;
    const drawPoly = (u, pts) => {
      const b = u.b, vcx = u.vcx, vcy = u.vcy, vcz = u.vcz;
      const t1x = b.t1x, t1y = b.t1y, t1z = b.t1z, t2x = b.t2x, t2y = b.t2y, t2z = b.t2z;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const a = pts[i], bb = pts[i + 1];
        const vx = vcx + a * t1x + bb * t2x;
        const vy = vcy + a * t1y + bb * t2y;
        const vz = vcz + a * t1z + bb * t2z;
        const f = D ? sc * D / (D - vz) : sc;
        const X = ocx + vx * f, Y = ocy - vy * f;
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 1;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      drawPoly(u, BODY_PTS);
      ctx.fillStyle = bodyCol; ctx.fill(); ctx.stroke();
      if (!u.st) continue;
      drawPoly(u, stk0);
      const col = colorFn ? colorFn(u.st) : C.FACE_COLORS[u.st.c];
      ctx.fillStyle = mapColor ? mapColor(col) : col;
      ctx.fill();
    }
  }

  function setupCanvas(canvas, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }
  const grayLL = s => (s.home[1] === 1 ? GRAY : C.FACE_COLORS[s.c]);
  const D2R = Math.PI / 180;
  // F2L: chỉ cặp cần giải có màu đầy đủ; phần đã giải làm mờ; tầng cuối xám; tâm giữ màu để định hướng
  const mix = (hex, to, k) => {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const ch = sh => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  };
  const MUTED = Object.fromEntries(Object.entries(C.FACE_COLORS).map(([f, c]) => [f, mix(c, '#1a1e28', 0.62)]));
  const isPairS = s => s.home[0] === 1 && s.home[2] === 1 && s.home[1] <= 0;
  const isCenter = s => Math.abs(s.home[0]) + Math.abs(s.home[1]) + Math.abs(s.home[2]) === 1;
  const SLOT_XZ = { FR: [1, 1], FL: [-1, 1], BR: [1, -1], BL: [-1, -1] };
  // N×N: quy toạ độ gốc của mảnh về -1/0/1 như 3×3 (lớp trong → 0)
  const sg3 = N => { const e = N && N !== 3 ? N - 1 : 1; return v => (Math.abs(v) === e ? Math.sign(v) : 0); };
  const pairOf = (slot, N) => { const [x, z] = SLOT_XZ[slot || 'FR'], g = sg3(N); return s => g(s.home[0]) === x && g(s.home[2]) === z && g(s.home[1]) <= 0; };
  // chỉ 2 mảnh của cặp cần giải có màu đầy đủ; mọi thứ khác giữ đúng màu nhưng làm nhạt
  const f2lColorFor = (slot, N) => { const ip = pairOf(slot, N); return s => ip(s) ? C.FACE_COLORS[s.c] : MUTED[s.c]; };
  const f2lColor = f2lColorFor('FR');
  // WV: cặp trước-phải màu đầy đủ, tầng trên chỉ phân biệt vàng / không vàng, phần còn lại nhạt
  const wvColor = s => pairOf('FR')(s) ? C.FACE_COLORS[s.c] : s.home[1] === 1 ? (s.c === 'U' ? C.FACE_COLORS.U : GRAY) : MUTED[s.c];
  // góc nhìn đẹp nhất cho từng rãnh
  const SLOT_YAW = { FR: -38, FL: 38, BR: -142, BL: 142 };
  // Thẻ F2L: một góc nhìn lớn hướng vào rãnh đích, có phối cảnh
  function renderF2LThumb(canvas, state, w = 200, h = 165, slot = 'FR', N) {
    const ctx = setupCanvas(canvas, w, h);
    drawCube(ctx, state, { cx: w / 2, cy: h * 0.53, scale: h * 0.205, persp: 9, yaw: SLOT_YAW[slot] * D2R, pitch: 30 * D2R, colorFn: f2lColorFor(slot, N), N });
  }
  function renderCubeThumb(canvas, state, w = 120, h = 120, colorFn, yawDeg = -35, N) {
    const ctx = setupCanvas(canvas, w, h);
    drawCube(ctx, state, { cx: w / 2, cy: h / 2 + 2, scale: h * 0.31, yaw: yawDeg * D2R, pitch: 30 * D2R, colorFn, N });
  }

  /* ---------- Khối 3D dạng SVG (để in: nét, không vỡ) ----------
     Dùng lại drawCube với một "context" ghi lại các đường vẽ thành <path>. */
  function svgContext() {
    const parts = []; let d = '', lastFill = null;
    const f = v => Math.round(v * 100) / 100;
    return { parts, lineJoin: 'round', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
      beginPath() { d = ''; }, moveTo(x, y) { d += 'M' + f(x) + ' ' + f(y); }, lineTo(x, y) { d += 'L' + f(x) + ' ' + f(y); }, closePath() { d += 'Z'; },
      fill() { parts.push('<path d="' + d + '" fill="' + this.fillStyle + '"/>'); lastFill = d; },
      stroke() { // thân khối: tô + viền cùng màu → gộp vào 1 path
        if (lastFill === d) parts[parts.length - 1] = parts[parts.length - 1].replace('/>', ' stroke="' + this.strokeStyle + '" stroke-width="' + this.lineWidth + '" stroke-linejoin="round"/>');
        else parts.push('<path d="' + d + '" fill="none" stroke="' + this.strokeStyle + '" stroke-width="' + this.lineWidth + '"/>');
      }, clearRect() {}, setTransform() {} };
  }
  // màu cho giấy trắng: phần "làm nhạt" chuyển sang tông sáng thay vì tối
  const LIGHT = Object.fromEntries(Object.entries(C.FACE_COLORS).map(([f, c]) => [f, mix(c, '#ffffff', 0.7)]));
  const MUTED2LIGHT = Object.fromEntries(Object.entries(MUTED).map(([f, c]) => [c, LIGHT[f]]));
  const printColor = c => MUTED2LIGHT[c] || (c === GRAY ? '#c9cdd4' : c);
  function cubeSVG(state, o) {
    const w = o.w || 200, h = o.h || 165, ctx = svgContext();
    drawCube(ctx, state, { cx: w / 2, cy: h * 0.5, scale: h * 0.19, persp: 9, yaw: (o.yaw ?? -38) * D2R, pitch: (o.pitch ?? 30) * D2R,
      colorFn: o.colorFn, N: o.N, body: o.body, mapColor: o.print ? printColor : undefined });
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" role="img">' + ctx.parts.join('') + '</svg>';
  }

  /* ---------- Sơ đồ nhìn từ trên ---------- */
  let svgUid = 0;
  function topViewSVG(state, mode, opts) { // mode: 'oll' (vàng/xám) | 'pll' (màu thật)
    const N = (opts && opts.N) || 3, ext = N === 3 ? 1 : N - 1, ix = v => (N === 3 ? v + 1 : (v + N - 1) / 2);
    const gap = N === 3 ? 2 : N === 4 ? 1.6 : 1.3, t = 8, g = 2, gw = 3 * 19 + 2 * 2, s = (gw - (N - 1) * gap) / N;
    const margin = 4, gx = margin + t + g, gy = gx, total = gw + 2 * (margin + t + g);
    const OFF = opts && opts.print ? '#b9bec7' : '#3b4152';
    const colorOf = st => mode === 'cmll' && (!st.p[0] || !st.p[2]) ? OFF
      : mode === 'oll' ? (st.c === 'U' ? '#ffd500' : OFF)
      : mode === 'f2l' ? (pairOf(opts && opts.slot, N)(st) ? C.FACE_COLORS[st.c] : (opts && opts.print ? LIGHT[st.c] : MUTED[st.c])) : C.FACE_COLORS[st.c];
    let out = `<svg viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg" role="img">`;
    const rect = (x, y, w, h, col) => out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${col}"/>`;
    for (const st of state) {
      if (st.p[1] !== ext) continue;
      const col = colorOf(st), cx = ix(st.p[0]), cz = ix(st.p[2]);
      if (st.n[1] === 1) rect(gx + cx * (s + gap), gy + cz * (s + gap), s, s, col);
      else if (st.n[2] === 1) rect(gx + cx * (s + gap), gy + gw + g, s, t, col);
      else if (st.n[2] === -1) rect(gx + cx * (s + gap), gy - g - t, s, t, col);
      else if (st.n[0] === 1) rect(gx + gw + g, gy + cz * (s + gap), t, s, col);
      else if (st.n[0] === -1) rect(gx - g - t, gy + cz * (s + gap), t, s, col);
    }
    if (opts && opts.arrows) {
      const { c, e } = C.pllPerm(opts.state3 || state); // khối lớn: hoán vị lấy từ trạng thái 3×3 tương ứng
      const k3 = (N - 1) / 2;
      const mid = (slots, i) => [gx + (slots[i][0] + 1) * k3 * (s + gap) + s / 2, gy + (slots[i][2] + 1) * k3 * (s + gap) + s / 2];
      const uid = 'ah' + (++svgUid);
      out += `<defs><marker id="${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>`;
      const draw = (perm, slots, col) => {
        const done = new Set();
        perm.forEach((cur, home) => {
          if (cur === home || done.has(home)) return;
          const A = mid(slots, cur), B = mid(slots, home);
          const two = perm[home] === cur; if (two) done.add(cur);
          const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy), k = 5 / L;
          const x1 = A[0] + dx * k, y1 = A[1] + dy * k, x2 = B[0] - dx * k, y2 = B[1] - dy * k;
          const ms = `marker-end="url(#${uid})"${two ? ` marker-start="url(#${uid})"` : ''}`;
          out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0b0e14" stroke-width="5" stroke-linecap="round" opacity=".55"/>`;
          out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="2.2" stroke-linecap="round" ${ms}/>`;
        });
      };
      draw(c, C.CORNER_SLOTS, '#fff'); draw(e, C.EDGE_SLOTS, '#fff');
    }
    return out + '</svg>';
  }

  /* ---------- Trình phát có hoạt hình ---------- */
  class Player {
    constructor(canvas, opts) {
      this.canvas = canvas; this.size = opts.size || 340;
      this.defYaw = opts.yaw ?? -35; this.defPitch = opts.pitch ?? 30;
      this.mat = matFromYP(this.defYaw * D2R, this.defPitch * D2R); this.zoom = 1; this.inertia = null;
      this.colorFn = opts.colorFn; this.onChange = opts.onChange || (() => {});
      this.E = opts.engine || C; this.N = opts.N;
      this.speed = 1; this.playing = false; this.anim = null;
      this._animRaf = 0; this._contTimer = 0; this._dragRaf = 0; this._destroyed = false;
      this._liveQ = [];
      this.ctx = setupCanvas(canvas, this.size, this.size);
      this.bindDrag();
    }
    load(startState, alg) {
      this._cancelAnim(); this._liveQ = [];
      this.moves = this.E.parseAlg(alg);
      this.states = [startState];
      for (const mv of this.moves) { const n = this.E.clone(this.states[this.states.length - 1]); this.E.applyMove(n, mv); this.states.push(n); }
      this.index = 0; this.anim = null; this.playing = false; this.draw(); this.onChange();
    }
    // xoay trực tiếp từng nước (dùng cho Smart Cube: mượt 110ms và tự tăng tốc nếu xoay rất nhanh)
    liveMove(moveStr, receivedState) {
      if (this._destroyed) return;
      let mv; try { mv = this.E.parseMove(moveStr); } catch (e) { return; }
      // Khi đang chạy hoạt hình, index vẫn trỏ vào đầu nước đang xoay.
      const base = this._liveQ.at(-1)?.to ?? this.states?.[this.anim?.live ? 1 : this.index] ?? this.E.solved();
      const next = receivedState ? this.E.clone(receivedState) : this.E.applyMove(this.E.clone(base), mv);
      this._liveQ.push({ from: base, mv, to: next, received:performance.now() });
      // Mỗi mục giữ trạng thái đầy đủ nên có thể bỏ khung cũ mà không mất nước.
      if (this._liveQ.length > 3) this._liveQ.shift();
      if (!this.anim) this._runLive();
    }
    _runLive() {
      if (this._destroyed || !this._liveQ.length) return;
      const item = this._liveQ.shift();
      this.states = [item.from, item.to]; this.moves = [item.mv]; this.index = 0;
      const dur = this._liveQ.length >= 2 ? 38 : this._liveQ.length === 1 ? 60 : 95;
      this.anim = { i: 0, dir: 1, t: 0, t0: performance.now(), dur, live: true };
      const tick = now => {
        if (!this.anim || this._destroyed) { this._animRaf = 0; return; }
        // Sau một khung hình bị treo, không phát lại các nước đã quá cũ.
        if (this._liveQ.length && now-this._liveQ.at(-1).received > 140) {
          this.load(this._liveQ.at(-1).to,'');
          return;
        }
        this.anim.t = Math.max(0, Math.min(1, (now - this.anim.t0) / this.anim.dur));
        if (this.anim.t >= 1) {
          this._animRaf = 0; this.index = 1; this.anim = null; this.draw();
          if (this._liveQ.length) this._runLive();
          return;
        }
        this.draw(); this._animRaf = requestAnimationFrame(tick);
      };
      this._animRaf = requestAnimationFrame(tick);
    }
    get total() { return this.moves.length; }
    _cancelAnim() {
      if (this._animRaf) { cancelAnimationFrame(this._animRaf); this._animRaf = 0; }
      if (this._contTimer) { clearTimeout(this._contTimer); this._contTimer = 0; }
    }
    draw() {
      if (this._destroyed) return;
      const ctx = this.ctx, S = this.size;
      ctx.clearRect(0, 0, S, S);
      let state = this.states[this.index], anim = null;
      if (this.anim) {
        const mv = this.moves[this.anim.i];
        state = this.states[this.anim.i];
        const e = this.anim.t, ease = this.anim.live ? e*e*(3-2*e) : (e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2);
        const full = -mv.q * (Math.PI / 2); // chiều kim đồng hồ = góc âm quanh trục
        anim = { k: mv.k, lay: mv.lay, angle: full * (this.anim.dir > 0 ? ease : 1 - ease) };
      }
      drawCube(ctx, state, { cx: S / 2, cy: S / 2, scale: S * 0.172 * this.zoom, persp: 9, mat: this.gyroMat ? matMul(this.mat,this.gyroMat) : this.mat, colorFn: this.colorFn, anim, N: this.N });
    }
    setGyroReference(ref,mode){
      this.clearGyro();
      this.stopInertia();
      this.gyroBase=ref.sample.slice();
      this.mat=matFromYP(ref.yaw*D2R,ref.pitch*D2R);
      // The two colour conventions differ by half a turn around the green axis.
      if(ref.mode!==mode)this.mat=matMul(this.mat,[-1,0,0,0,-1,0,0,0,1]);
      this.draw();
    }
    clearGyro(){
      cancelAnimationFrame(this.gyroFrame);
      this.gyroFrame=0;
      this.gyroSamples=[];
      this.gyroTime=null;
      this.gyroBase=this.gyroMat=this.gyroCurrent=null;
    }
    followGyro(sample,orient,record=true){
      if(this._destroyed)return;
      // GAN: đỏ, xanh dương, trắng. WCA: đỏ, trắng, xanh lá.
      if(!this.gyroBase)this.gyroBase=sample.slice();
      const relative=relativePose(this.gyroBase,sample);
      const axes=this.gyroAxes || (orient==='wca'?[1,3,-2]:[-1,-3,-2]);
      const q=[relative[0],...axes.map(n=>Math.sign(n)*relative[Math.abs(n)])];
      if(record)this.onPose?.(gyroMatrix(q));
      const samples=this.gyroSamples??=[];
      const stamp=performance.now();
      if(samples.length && stamp-samples.at(-1).time>250)samples.length=0;
      if(samples.at(-1)?.time===stamp)samples.pop();
      samples.push({time:stamp,q});
      if(samples.length>32)samples.shift();
      if(this.gyroFrame)return;
      const tick=now=>{
        this.gyroFrame=0;
        if(!this.gyroBase||this._destroyed)return;
        // Chừa một mẫu ở 20 Hz để nội suy trong lúc chờ gói Bluetooth tiếp theo.
        const time=now-52;
        while(samples.length>1&&samples[1].time<=time)samples.shift();
        const [a,b]=samples;
        const target=b?slerp(a.q,b.q,Math.max(0,(time-a.time)/(b.time-a.time))):a.q;
        const dt=this.gyroTime==null?0:Math.max(0,now-this.gyroTime);
        this.gyroTime=now;
        const current=this.gyroCurrent||target;
        const close=Math.abs(current.reduce((s,v,i)=>s+v*target[i],0))>.99999999;
        this.gyroCurrent=close?target:slerp(current,target,1-Math.exp(-dt/16));
        this.gyroMat=gyroMatrix(this.gyroCurrent);
        if(!this.anim)this.draw();
        if(b||!close)this.gyroFrame=requestAnimationFrame(tick);
      };
      this.gyroFrame=requestAnimationFrame(tick);
    }
    // chuyển động i (tiến dir=1: từ trạng thái i; lùi dir=-1: từ trạng thái i+1 về i)
    followStep(index){
      this.followTarget=index;
      if(this.anim?.guided||this.index===index)return;
      if(index<this.index||index-this.index>4)this.seek(Math.max(0,index-1));
      this._start(this.index,1,true);
    }
    _start(i, dir, guided=false) {
      this._cancelAnim();
      this.anim = { i, dir, t: 0, t0: performance.now(), dur: (this.moves[i].q === 2 || this.moves[i].q === -2 ? 620 : 420) / this.speed };
      if(guided){
        this.anim.guided=this.anim.live=true;
        this.anim.dur=Math.max(38,95/(this.followTarget-i));
      }
      const tick = now => {
        if (!this.anim || this._destroyed) { this._animRaf = 0; return; }
        this.anim.t = Math.max(0,Math.min(1, (now - this.anim.t0) / this.anim.dur));
        if (this.anim.t >= 1) {
          this._animRaf = 0;
          this.index = dir > 0 ? i + 1 : i; this.anim = null; this.draw(); this.onChange();
          if(guided && this.index<this.followTarget){this.followStep(this.followTarget);return;}
          if (this.playing) this._continue(); return;
        }
        this.draw(); this._animRaf = requestAnimationFrame(tick);
      };
      this._animRaf = requestAnimationFrame(tick);
    }
    _continue() {
      if (this._destroyed) return;
      if (this.index >= this.total) { this.playing = false; this.onChange(); return; }
      clearTimeout(this._contTimer);
      this._contTimer = setTimeout(() => { this._contTimer = 0; if (!this._destroyed && this.playing && !this.anim) this._start(this.index, 1); }, 90 / this.speed);
    }
    play() {
      if (this._destroyed || this.anim || !this.total) return;
      clearTimeout(this._contTimer); this._contTimer = 0;
      if (this.index >= this.total) this.seek(0);
      this.playing = true; this.onChange(); this._start(this.index, 1);
    }
    pause() { this.playing = false; clearTimeout(this._contTimer); this._contTimer = 0; this.onChange(); }
    toggle() { this.playing ? this.pause() : this.play(); }
    next() { this.playing = false; clearTimeout(this._contTimer); this._contTimer = 0; if (!this.anim && this.index < this.total) this._start(this.index, 1); this.onChange(); }
    prev() { this.playing = false; clearTimeout(this._contTimer); this._contTimer = 0; if (!this.anim && this.index > 0) this._start(this.index - 1, -1); this.onChange(); }
    seek(i) { this.playing = false; this._cancelAnim(); this.anim = null; this.index = Math.max(0, Math.min(this.total, i)); this.draw(); this.onChange(); }
    setView(yawDeg, pitchDeg) {
      this.stopInertia(); this.mat = matFromYP(yawDeg * D2R, pitchDeg * D2R); this.draw();
    }
    resetView() { this.zoom = 1; this.setView(this.defYaw, this.defPitch); }
    stopInertia() { if (this.inertia) { cancelAnimationFrame(this.inertia); this.inertia = null; } }
    destroy() {
      this.clearGyro();
      this._destroyed = true; this.playing = false; this.anim = null; this._liveQ = [];
      this._cancelAnim(); this.stopInertia();
      if (this._dragRaf) { cancelAnimationFrame(this._dragRaf); this._dragRaf = 0; }
    }
    // xoay "trackball": khối bám theo con trỏ, quay quanh trục màn hình, không bị khoá ở đỉnh/đáy
    spin(dx, dy) {
      const k = 1 / (this.size * 0.172 * this.zoom * 1.7); // rad / px
      this.mat = orthonormal(matMul(matMul(rotX(dy * k), rotY(dx * k)), this.mat));
    }
    bindDrag() {
      let drag = null;
      const c = this.canvas;
      const schedDraw = () => { if (!this._dragRaf) this._dragRaf = requestAnimationFrame(() => { this._dragRaf = 0; this.draw(); }); };
      c.style.touchAction = 'none'; c.style.cursor = 'grab';
      c.title = 'Kéo để xoay · cuộn để phóng to/thu nhỏ · nháy đúp để về góc nhìn mặc định';
      c.addEventListener('pointerdown', e => {
        this.stopInertia();
        drag = { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 };
        c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing';
      });
      c.addEventListener('pointermove', e => {
        if (!drag) return;
        const now = performance.now(), dt = Math.max(1, now - drag.t);
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        this.spin(dx, dy);
        drag.vx = 0.8 * drag.vx + 0.2 * (dx / dt * 16); drag.vy = 0.8 * drag.vy + 0.2 * (dy / dt * 16);
        drag.x = e.clientX; drag.y = e.clientY; drag.t = now; schedDraw();
      });
      const end = () => {
        if (!drag) return;
        let { vx, vy } = drag; const idle = performance.now() - drag.t; drag = null; c.style.cursor = 'grab';
        if (idle > 80 || Math.hypot(vx, vy) < 0.6) return; // dừng tay trước khi thả → không trượt
        const tick = () => {
          if (this._destroyed) { this.inertia = null; return; }
          vx *= 0.94; vy *= 0.94;
          if (Math.hypot(vx, vy) < 0.05) { this.inertia = null; return; }
          this.spin(vx, vy); this.draw(); this.inertia = requestAnimationFrame(tick);
        };
        this.inertia = requestAnimationFrame(tick);
      };
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
      c.addEventListener('dblclick', () => this.resetView());
      c.addEventListener('wheel', e => {
        e.preventDefault();
        this.zoom = Math.max(0.65, Math.min(1.3, this.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); schedDraw();
      }, { passive: false });
    }
  }

  root.Render = { MUTED, cubeSVG, printColor, drawCube, renderF2LThumb, renderCubeThumb, topViewSVG, Player, grayLL, f2lColor, f2lColorFor, wvColor, SLOT_YAW, setupCanvas };
  root.Render.gyroAxis=gyroAxis;
})(window);
