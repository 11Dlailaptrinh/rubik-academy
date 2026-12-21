/* Bộ giải CFOP từng bước cho khối do người dùng nhập màu.
   Cross: tìm ngắn nhất (meet-in-the-middle). F2L / OLL / PLL: dùng đúng các công thức trong app,
   nên mỗi bước đều trỏ được về thẻ tương ứng để người học xem lại. */
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const C = isNode ? require('./cube.js') : root.Cube;
  const LL = () => (isNode ? require('./data-last-layer.js') : root.LLData);
  const F2L = () => root.F2LData;

  const FACE_ORDER = ['U', 'L', 'F', 'R', 'B', 'D'];
  const COLOR_NAME = { U: 'vàng', D: 'trắng', F: 'xanh lá', B: 'xanh dương', R: 'cam', L: 'đỏ' };
  // vị trí sticker (hàng r, cột c của 1 mặt trên hình trải phẳng) -> toạ độ mảnh
  function cellPos(f, r, c) {
    switch (f) {
      case 'F': return [c - 1, 1 - r, 1];
      case 'R': return [1, 1 - r, 1 - c];
      case 'B': return [1 - c, 1 - r, -1];
      case 'L': return [-1, 1 - r, c - 1];
      case 'U': return [c - 1, 1, r - 1];
      case 'D': return [c - 1, -1, 1 - r];
    }
  }
  const cellKey = (f, i) => f + i;
  const stickerAt = (st, f, i) => { const p = cellPos(f, Math.floor(i / 3), i % 3), n = C.FACES[f]; return st.find(s => C.eq(s.p, p) && C.eq(s.n, n)); };
  function toFacelets(st) { const o = {}; for (const f of FACE_ORDER) for (let i = 0; i < 9; i++) o[cellKey(f, i)] = stickerAt(st, f, i).c; return o; }

  const S0 = C.solved();
  const posKey = p => p.join(',');
  const PIECES = [...new Set(S0.filter(s => Math.abs(s.p[0]) + Math.abs(s.p[1]) + Math.abs(s.p[2]) >= 2).map(s => posKey(s.p)))].map(k => k.split(',').map(Number));
  const colorsAt = (st, p) => st.filter(s => C.eq(s.p, p)).map(s => s.c);
  const setKey = cs => cs.slice().sort().join('');
  const HOME_BY_SET = new Map(PIECES.map(p => [setKey(colorsAt(S0, p)), p]));
  const isCorner = p => Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) === 3;

  /* Dựng trạng thái từ màu nhập vào + kiểm tra hợp lệ. Trả về { state } hoặc { errors:[{msg, cells}] } */
  function fromFacelets(fl) {
    const errors = [];
    const st = C.solved();
    const blank = [];
    for (const f of FACE_ORDER) for (let i = 0; i < 9; i++) {
      const c = fl[cellKey(f, i)];
      if (!c) blank.push(cellKey(f, i)); else stickerAt(st, f, i).c = c;
    }
    if (blank.length) return { errors: [{ msg: `Còn ${blank.length} ô chưa tô màu.`, cells: blank }] };
    const cnt = {}; for (const f of FACE_ORDER) for (let i = 0; i < 9; i++) cnt[fl[cellKey(f, i)]] = (cnt[fl[cellKey(f, i)]] || 0) + 1;
    const badCnt = Object.keys(COLOR_NAME).filter(c => cnt[c] !== 9);
    if (badCnt.length) errors.push({ msg: 'Mỗi màu phải có đúng 9 ô: ' + badCnt.map(c => `${COLOR_NAME[c]} đang có ${cnt[c] || 0}`).join(', ') + '.', cells: [] });
    const cellsOf = p => { const out = []; for (const f of FACE_ORDER) for (let i = 0; i < 9; i++) if (C.eq(cellPos(f, Math.floor(i / 3), i % 3), p)) out.push(cellKey(f, i)); return out; };
    const used = new Map();
    for (const p of PIECES) {
      const home = HOME_BY_SET.get(setKey(colorsAt(st, p)));
      if (!home || isCorner(home) !== isCorner(p)) { errors.push({ msg: `Mảnh có màu ${colorsAt(st, p).map(c => COLOR_NAME[c]).join('–')} không tồn tại trên khối Rubik.`, cells: cellsOf(p) }); continue; }
      const k = posKey(home);
      if (used.has(k)) { errors.push({ msg: `Mảnh ${colorsAt(S0, home).map(c => COLOR_NAME[c]).join('–')} xuất hiện 2 lần.`, cells: cellsOf(p).concat(cellsOf(used.get(k))) }); continue; }
      used.set(k, p);
      st.filter(s => C.eq(s.p, p)).forEach(s => { s.home = home; });
    }
    // kiểm tra 6 tâm đúng hệ màu chuẩn (người dùng cầm vàng trên, xanh lá trước)
    if (errors.length) return { errors };
    const inv = invariants(st);
    if (inv.twist) errors.push({ msg: 'Tổng độ xoắn của các góc không hợp lệ — có thể bạn nhập nhầm màu của 1 góc, hoặc 1 góc trên khối thật đã bị vặn.', cells: [] });
    if (inv.flip) errors.push({ msg: 'Có số lẻ cạnh bị lật — có thể bạn nhập nhầm 2 màu của 1 cạnh, hoặc 1 cạnh trên khối thật đã bị lắp ngược.', cells: [] });
    if (inv.parity) errors.push({ msg: 'Hoán vị không hợp lệ (như thể 2 mảnh bị đổi chỗ) — kiểm tra lại các ô đã nhập, hoặc khối thật đã bị tháo ra lắp sai.', cells: [] });
    return errors.length ? { errors } : { state: st };
  }
  function parityOf(perm) { let par = 0; const seen = []; for (let i = 0; i < perm.length; i++) { if (seen[i]) continue; let j = i, L = 0; while (!seen[j]) { seen[j] = true; j = perm[j]; L++; } par += L - 1; } return par % 2; }
  function invariants(st) {
    let tw = 0, fl = 0; const cp = [], ep = [];
    const corners = PIECES.filter(isCorner), edges = PIECES.filter(p => !isCorner(p));
    for (const p of corners) {
      const ss = st.filter(s => C.eq(s.p, p)), ud = ss.find(s => s.c === 'U' || s.c === 'D');
      const ny = [0, p[1], 0];
      tw += C.eq(ud.n, ny) ? 0 : C.dot(C.cross(ny, ud.n), p) > 0 ? 1 : 2;
      cp.push(corners.findIndex(q => C.eq(q, ss[0].home)));
    }
    for (const p of edges) {
      const ss = st.filter(s => C.eq(s.p, p));
      const prim = ss.find(s => s.c === 'U' || s.c === 'D') || ss.find(s => s.c === 'F' || s.c === 'B');
      const slotN = p[1] !== 0 ? [0, p[1], 0] : [0, 0, p[2]];
      if (!C.eq(prim.n, slotN)) fl++;
      ep.push(edges.findIndex(q => C.eq(q, ss[0].home)));
    }
    return { twist: tw % 3 !== 0, flip: fl % 2 !== 0, parity: parityOf(cp) !== parityOf(ep) };
  }

  /* ---------- công cụ tìm kiếm (tối ưu: bảng hoán vị 54 ô + MITM số nguyên 24-bit) ---------- */
  const keyPN = (p, n) => p.join(',') + '|' + n.join(',');
  const slotOf = new Map(S0.map((s, i) => [keyPN(s.p, s.n), i]));
  // sắp cặp mặt đối diện kề nhau (U/D, R/L, F/B) để tỉa nhanh các nước giao hoán trùng lặp
  const FACES6 = ['U', 'D', 'R', 'L', 'F', 'B'];
  const ALL18 = FACES6.flatMap(f => [f, f + "'", f + '2']);
  const INV_IDX = ALL18.map((_, i) => { const f = (i / 3) | 0, t = i % 3; return f * 3 + (t === 0 ? 1 : t === 1 ? 0 : 2); });
  const PERM = Object.create(null);
  const permFor = m => PERM[m] || (PERM[m] = Uint8Array.from(C.applyAlg(C.solved(), m).map(s => slotOf.get(keyPN(s.p, s.n)))));
  const PERM18 = ALL18.map(permFor);

  const atHome = s => C.eq(s.p, s.home) && C.eq(s.n, C.FACES[s.c]);
  const CROSS = [[0, -1, 1], [0, -1, -1], [1, -1, 0], [-1, -1, 0]];
  const SLOTS = { FR: [1, 1], FL: [-1, 1], BR: [1, -1], BL: [-1, -1] };
  const SLOT_KEYS = Object.keys(SLOTS);
  const SLOT_VN = { FR: 'trước-phải', FL: 'trước-trái', BR: 'sau-phải', BL: 'sau-trái' };
  const crossOK = S => S.filter(s => CROSS.some(h => C.eq(h, s.home))).every(atHome);
  const slotOK = (S, k) => { const [x, z] = SLOTS[k]; return S.filter(s => s.home[0] === x && s.home[2] === z && s.home[1] <= 0).every(atHome); };
  const solvedSlots = S => SLOT_KEYS.filter(k => slotOK(S, k));
  const apply = (S, alg) => C.applyAlg(C.clone(S), alg);
  const len = a => C.tokens(a).length;
  const AUF = ['', 'U', "U'", 'U2'];

  // ánh xạ công thức của rãnh trước-phải sang rãnh khác (tương đương xoay y / y2 / y', không cần mô phỏng lúc khởi động)
  const ROTS = ['', 'y', 'y2', "y'"];
  const REMAP = {
    '': { U: 'U', D: 'D', R: 'R', F: 'F', L: 'L', B: 'B' },
    y: { U: 'U', D: 'D', R: 'B', F: 'R', L: 'F', B: 'L' },
    y2: { U: 'U', D: 'D', R: 'L', F: 'B', L: 'R', B: 'F' },
    "y'": { U: 'U', D: 'D', R: 'F', F: 'L', L: 'B', B: 'R' }
  };
  const remap = (alg, r) => C.tokens(alg).map(t => REMAP[r][t[0]] + t.slice(1)).join(' ');
  const SLOT_OF_ROT = { '': 'FR', y: 'BR', y2: 'BL', "y'": 'FL' };

  // gộp các nước cùng mặt liền nhau (vd "U U'" -> bỏ, "U2 U" -> "U'")
  function simplify(alg) {
    const q = t => (t.endsWith('2') ? 2 : t.endsWith("'") ? 3 : 1);
    const out = [];
    for (const t of C.tokens(alg)) {
      const last = out[out.length - 1];
      if (last && last[0] === t[0] && /^[RLUDFB]/.test(t) && last.length <= 2 && t.length <= 2) {
        const s = (q(last) + q(t)) % 4; out.pop();
        if (s) out.push(t[0] + ['', '', '2', "'"][s]);
      } else out.push(t);
    }
    return out.join(' ');
  }

  // chỉ số sticker dùng cho tìm kiếm nhanh trên mảng 54 ô
  const CROSS_D_IDS = CROSS.map(h => S0.findIndex(s => C.eq(s.home, h) && s.c === 'D'));
  const CROSS_IDS = S0.map((_, i) => i).filter(i => CROSS.some(h => C.eq(h, S0[i].home)));
  const SLOT_IDS = Object.fromEntries(SLOT_KEYS.map(k => {
    const [x, z] = SLOTS[k];
    return [k, S0.map((_, i) => i).filter(i => S0[i].home[0] === x && S0[i].home[2] === z && S0[i].home[1] <= 0)];
  }));
  const F2L_INTACT_IDS = S0.map((_, i) => i).filter(i => S0[i].home[1] <= 0);
  const TOP_U_IDS = S0.map((_, i) => i).filter(i => S0[i].c === 'U' && !(S0[i].home[0] === 0 && S0[i].home[2] === 0));
  const IS_TOP_NONCENTER = Uint8Array.from(S0.map(s => (s.n[1] === 1 && s.p[1] === 1 && !(s.p[0] === 0 && s.p[2] === 0)) ? 1 : 0));

  const stateToPos = S => {
    const pos = new Uint8Array(54);
    for (let i = 0; i < 54; i++) {
      const s = S[i];
      const homeId = slotOf.get(keyPN(s.home, C.FACES[s.c]));
      pos[homeId] = slotOf.get(keyPN(s.p, s.n));
    }
    return pos;
  };
  const applyPerm = (pos, P) => {
    const out = new Uint8Array(54);
    for (let i = 0; i < 54; i++) out[i] = P[pos[i]];
    return out;
  };
  const algPermCache = new Map();
  function permOfAlg(alg) {
    let P = algPermCache.get(alg);
    if (P) return P;
    P = Uint8Array.from(C.applyAlg(C.solved(), alg).map(s => slotOf.get(keyPN(s.p, s.n))));
    algPermCache.set(alg, P);
    return P;
  }

  // bảng BFS ngược (từ dấu cộng đã giải, độ sâu 0..4) lưu đệm dùng chung giữa các lần giải
  const CROSS_GOAL_KEY = (CROSS_D_IDS[0] << 18) | (CROSS_D_IDS[1] << 12) | (CROSS_D_IDS[2] << 6) | CROSS_D_IDS[3];
  const crossBackLevels = [new Map([[CROSS_GOAL_KEY, 0]])];
  const crossBackSeen = new Set([CROSS_GOAL_KEY]);
  function expandCrossLevel(prev, seen) {
    const nx = new Map();
    for (const [key, path] of prev) {
      const s0 = (key >>> 18) & 63, s1 = (key >>> 12) & 63, s2 = (key >>> 6) & 63, s3 = key & 63;
      const lastF = path ? (((path & 31) - 1) / 3) | 0 : -1;
      for (let m = 0; m < 18; m++) {
        const f = (m / 3) | 0;
        if (f === lastF || ((f ^ 1) === lastF && f < lastF)) continue;
        const P = PERM18[m];
        const nk = (P[s0] << 18) | (P[s1] << 12) | (P[s2] << 6) | P[s3];
        if (seen.has(nk)) continue;
        seen.add(nk);
        nx.set(nk, (path << 5) | (m + 1));
      }
    }
    return nx;
  }
  function ensureBackDepth(d) {
    while (crossBackLevels.length <= d) {
      crossBackLevels.push(expandCrossLevel(crossBackLevels[crossBackLevels.length - 1], crossBackSeen));
    }
  }
  function decodePath(packed, invert) {
    const out = [];
    let p = packed;
    while (p) { out.push((p & 31) - 1); p >>>= 5; }
    if (invert) return out.map(m => ALL18[INV_IDX[m]]);
    return out.reverse().map(m => ALL18[m]);
  }
  function solveCross(S) {
    const pos = stateToPos(S);
    const startKey = (pos[CROSS_D_IDS[0]] << 18) | (pos[CROSS_D_IDS[1]] << 12) | (pos[CROSS_D_IDS[2]] << 6) | pos[CROSS_D_IDS[3]];
    if (startKey === CROSS_GOAL_KEY) return '';
    // độ sâu 1..4: tra trực tiếp trong bảng BFS ngược đã lưu đệm
    for (let d = 1; d <= 4; d++) {
      ensureBackDepth(d);
      const bp = crossBackLevels[d].get(startKey);
      if (bp !== undefined) return decodePath(bp, true).join(' ');
    }
    // độ sâu 5..8: mở rộng dần từ trạng thái bắt đầu (1..4 bước) và gặp bảng ngược độ sâu 4
    const fSeen = new Set([startKey]);
    let fCur = new Map([[startKey, 0]]);
    const b4 = crossBackLevels[4];
    for (let fd = 1; fd <= 4; fd++) {
      const fNext = new Map();
      for (const [key, path] of fCur) {
        const s0 = (key >>> 18) & 63, s1 = (key >>> 12) & 63, s2 = (key >>> 6) & 63, s3 = key & 63;
        const lastF = path ? (((path & 31) - 1) / 3) | 0 : -1;
        for (let m = 0; m < 18; m++) {
          const f = (m / 3) | 0;
          if (f === lastF || ((f ^ 1) === lastF && f < lastF)) continue;
          const P = PERM18[m];
          const nk = (P[s0] << 18) | (P[s1] << 12) | (P[s2] << 6) | P[s3];
          if (fSeen.has(nk)) continue;
          const npath = (path << 5) | (m + 1);
          const bp = b4.get(nk);
          if (bp !== undefined) {
            const bLastF = (((bp & 31) - 1) / 3) | 0;
            if (f !== bLastF) return decodePath(npath, false).concat(decodePath(bp, true)).join(' ');
          }
          fSeen.add(nk);
          if (fd < 4) fNext.set(nk, npath);
        }
      }
      fCur = fNext;
    }
    return null;
  }

  // biên dịch sẵn các bảng công thức F2L / OLL / PLL (chỉ tạo 1 lần khi giải lần đầu)
  let f2lTable = null, ollTable = null, pllTable = null;
  function getF2LTable() {
    if (f2lTable) return f2lTable;
    f2lTable = {};
    for (const r of ROTS) {
      const slot = SLOT_OF_ROT[r], arr = [];
      for (const a of AUF) for (const d of F2L()) {
        const alg = simplify(a + ' ' + remap(d.alg, r));
        arr.push({ alg, n: len(alg), slot, id: d.id, rot: r, P: permOfAlg(alg) });
      }
      f2lTable[slot] = arr;
    }
    return f2lTable;
  }
  function getOLLTable() {
    if (ollTable) return ollTable;
    ollTable = [];
    for (const a of AUF) for (const o of LL().OLL) {
      const alg = simplify(a + ' ' + o.alg);
      ollTable.push({ alg, n: len(alg), id: o.id, a, P: permOfAlg(alg) });
    }
    return ollTable;
  }
  function getPLLTable() {
    if (pllTable) return pllTable;
    pllTable = [];
    const list = [{ name: '', alg: '' }].concat(LL().PLL);
    for (const a of AUF) for (const p of list) for (const b of AUF) {
      const alg = simplify([a, p.alg, b].join(' '));
      if (!alg && !p.name) continue;
      pllTable.push({ alg, n: len(alg), name: p.name, a, b, P: permOfAlg(alg) });
    }
    return pllTable;
  }

  function idsHome(pos, P, ids) {
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (P[pos[id]] !== id) return false;
    }
    return true;
  }
  function bestF2LFrom(pos, done, pre, preLen, curBest) {
    const tbl = getF2LTable();
    let best = curBest;
    const doneIds = done.flatMap(k => SLOT_IDS[k]);
    for (const slot of SLOT_KEYS) {
      if (done.includes(slot)) continue;
      const slotIds = SLOT_IDS[slot], cands = tbl[slot];
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i], total = preLen + c.n;
        if (best && total >= best.total) continue;
        if (!idsHome(pos, c.P, slotIds)) continue;
        if (!idsHome(pos, c.P, CROSS_IDS)) continue;
        if (doneIds.length && !idsHome(pos, c.P, doneIds)) continue;
        best = { alg: c.alg, slot: c.slot, id: c.id, rot: c.rot, pre, total };
      }
    }
    return best;
  }
  function solveF2LStep(S) {
    const done = solvedSlots(S), pos = stateToPos(S);
    let best = bestF2LFrom(pos, done, '', 0, null);
    if (best) return best;
    const EXTRACT = ["R U R'", "R U' R'"];
    const extractions = [];
    for (const r of ROTS) if (!done.includes(SLOT_OF_ROT[r])) for (const e of EXTRACT) {
      const alg = remap(e, r);
      extractions.push({ alg, n: len(alg), P: permOfAlg(alg) });
    }
    for (const e of extractions) {
      best = bestF2LFrom(applyPerm(pos, e.P), done, e.alg, e.n, best);
    }
    if (best) return best;
    const doneIds = done.flatMap(k => SLOT_IDS[k]);
    for (const e1 of extractions) {
      const p1 = applyPerm(pos, e1.P);
      for (const e2 of extractions) {
        if (!idsHome(p1, e2.P, CROSS_IDS)) continue;
        if (doneIds.length && !idsHome(p1, e2.P, doneIds)) continue;
        best = bestF2LFrom(applyPerm(p1, e2.P), done, e1.alg + ' ' + e2.alg, e1.n + e2.n, best);
      }
    }
    return best;
  }

  /* ---------- giải toàn bộ, trả về các bước có giải thích ---------- */
  function solve(state) {
    let S = C.clone(state);
    const steps = [];
    const push = (stage, title, alg, info) => { steps.push({ stage, title, alg, before: S, ...info }); S = apply(S, alg); };

    const cross = solveCross(S);
    if (cross === null) throw new Error('Không tìm được lời giải cho dấu cộng.');
    push('cross', 'Dấu cộng trắng (Cross)', cross, { desc: cross ? `Đưa 4 cạnh trắng xuống mặt dưới, mỗi cạnh khớp màu tâm bên cạnh. Lời giải ngắn nhất: ${len(cross)} nước.` : 'Dấu cộng trắng đã có sẵn — bỏ qua.' });

    for (let n = 1; n <= 4; n++) {
      if (solvedSlots(S).length === 4) break;
      const b = solveF2LStep(S);
      if (!b) throw new Error('Không giải được F2L (trạng thái lạ).');
      const pairName = (() => { const [x, z] = SLOTS[b.slot]; return S0.filter(s => s.home[0] === x && s.home[2] === z && s.home[1] === 0).map(s => COLOR_NAME[s.c]).join('–'); })();
      const alg = simplify(b.pre + ' ' + b.alg);
      push('f2l', `F2L cặp ${solvedSlots(S).length + 1}: rãnh ${SLOT_VN[b.slot]}`, alg, {
        slot: b.slot, f2lId: b.id, extract: b.pre,
        desc: (b.pre ? `Mảnh của cặp đang kẹt trong rãnh khác — trước hết lấy ra bằng <code>${b.pre}</code>. ` : '') +
          `Ghép góc trắng với cạnh ${pairName} rồi chèn vào rãnh ${SLOT_VN[b.slot]}.` +
          (b.rot ? ` Đây là công thức của rãnh trước-phải được "chuyển" sang rãnh này (tương đương cầm khối xoay <code>${b.rot}</code> rồi làm công thức gốc).` : '')
      });
      if (solvedSlots(S).length === 4) break;
    }
    if (solvedSlots(S).length < 4 || !crossOK(S)) throw new Error('F2L chưa hoàn tất.');

    // OLL
    const yellowTop = T => { const i = C.ollInfo(T); return i.edges + i.corners === 8; };
    if (yellowTop(S)) push('oll', 'OLL: mặt trên đã vàng sẵn', '', { desc: 'May mắn — mặt trên đã vàng hết (OLL skip).' });
    else {
      const pos = stateToPos(S), olls = getOLLTable();
      let best = null;
      for (let i = 0; i < olls.length; i++) {
        const o = olls[i];
        if (best && o.n >= best.n) continue;
        let ok = true;
        for (let j = 0; j < TOP_U_IDS.length; j++) { if (!IS_TOP_NONCENTER[o.P[pos[TOP_U_IDS[j]]]]) { ok = false; break; } }
        if (ok && idsHome(pos, o.P, F2L_INTACT_IDS)) best = o;
      }
      if (!best) throw new Error('Không nhận ra trường hợp OLL — trạng thái không hợp lệ.');
      push('oll', `OLL ${best.id}`, best.alg, { ollId: best.id, desc: (best.a ? `Xoay <code>${best.a}</code> để mặt trên giống sơ đồ OLL ${best.id}, rồi` : 'Mặt trên đang giống sơ đồ OLL ' + best.id + ' —') + ' làm công thức để cả mặt trên thành màu vàng.' });
    }
    // PLL
    const done = T => T.every(atHome);
    if (!done(S)) {
      const pos = stateToPos(S), plls = getPLLTable();
      let best = null;
      for (let i = 0; i < plls.length; i++) {
        const p = plls[i];
        if (best && p.n >= best.n) continue;
        let ok = true;
        for (let j = 0; j < 54; j++) { if (p.P[pos[j]] !== j) { ok = false; break; } }
        if (ok) best = p;
      }
      if (!best) throw new Error('Không nhận ra trường hợp PLL — trạng thái không hợp lệ.');
      if (best.name) push('pll', `PLL ${best.name}`, best.alg, { pllName: best.name, desc: `${best.a ? `Xoay <code>${best.a}</code> để tầng trên khớp sơ đồ PLL ${best.name}, rồi làm` : `Tầng trên đang là PLL ${best.name} — làm`} công thức để đưa các mảnh về đúng chỗ.${best.b ? ` Cuối cùng xoay <code>${best.b}</code> cho các mặt bên khớp màu tâm (AUF).` : ''}` });
      else push('pll', 'PLL: chỉ cần xoay mặt trên', best.alg, { desc: 'Các mảnh tầng trên đã đúng chỗ so với nhau — chỉ cần xoay mặt trên cho khớp màu (PLL skip).' });
    } else push('pll', 'PLL: đã xong', '', { desc: 'Khối đã được giải xong sau OLL!' });

    if (!done(S)) throw new Error('Lời giải không đưa khối về trạng thái đã giải.');
    return steps;
  }

  const api = { FACE_ORDER, COLOR_NAME, cellPos, fromFacelets, toFacelets, solve, invariants, simplify };
  if (isNode) module.exports = api; else root.Solver = api;
})(typeof window !== 'undefined' ? window : globalThis);
