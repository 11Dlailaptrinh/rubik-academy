(function () {
  'use strict';
  const C = window.Cube, R = window.Render;
  const $ = s => document.querySelector(s);
  const view = $('#view');
  const D2R = Math.PI / 180;

  /* ---------- tiến độ (lưu trên trình duyệt) ---------- */
  const loadLearned = () => { try { return new Set(JSON.parse(localStorage.getItem('rubik-learned') || '[]')); } catch (e) { return new Set(); } };
  const learned = loadLearned();
  const saveLearned = () => { try { localStorage.setItem('rubik-learned', JSON.stringify([...learned])); } catch (e) { /* bỏ qua */ } updateNav(); };
  const toggleLearned = k => { learned.has(k) ? learned.delete(k) : learned.add(k); saveLearned(); };
  // Ghim công thức hay dùng ra màn hình chính: [{ key, vi (cách giải đã chọn), note }]
  const PIN_KEY = 'rubik-pins';
  const pins = (() => { try { const a = JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && p.key) : []; } catch (e) { return []; } })();
  const pinMap = new Map();
  const rebuildPinMap = () => { pinMap.clear(); for (let i = 0; i < pins.length; i++) pinMap.set(pins[i].key, pins[i]); };
  rebuildPinMap();
  const savePins = () => { rebuildPinMap(); try { localStorage.setItem(PIN_KEY, JSON.stringify(pins)); } catch (e) { /* bỏ qua */ } };
  const pinOf = k => pinMap.get(k);
  const lazyProp = (obj, prop, fn) => Object.defineProperty(obj, prop, {
    configurable: true, enumerable: true,
    get() { const v = fn.call(this); Object.defineProperty(this, prop, { value: v, writable: true, configurable: true, enumerable: true }); return v; }
  });

  /* ---------- dữ liệu ---------- */
  const SHAPE_VN = { dot: 'Chấm', line: 'Đường thẳng', L: 'Chữ L', cross: 'Chữ thập', other: 'Khác' };
  const NICK = { 21: 'H', 22: 'Pi', 23: 'U', 24: 'T', 25: 'L', 26: 'Anti-Sune', 27: 'Sune' };
  const OLL_STAR = { 2: 'Chấm: làm cả 2 bước cạnh', 44: 'Bước cạnh (chữ L)', 45: 'Bước cạnh (đường thẳng)' };
  for (let i = 21; i <= 27; i++) OLL_STAR[i] = 'Bước góc';
  const PLL_STAR = { Aa: 'Bước góc', Ab: 'Bước góc', E: 'Bước góc', Ua: 'Bước cạnh', Ub: 'Bước cạnh', H: 'Bước cạnh', Z: 'Bước cạnh' };

  const LESSONS = window.BasicsData.LESSONS;

  /* ---------- F2L: xoay tình huống về phía trước-phải + phân nhóm theo cách nhận dạng ---------- */
  const F2L_GROUPS = [
    ['Cặp đã ghép sẵn', 'Góc và cạnh đã dính nhau đúng màu — chỉ cần đưa cả cặp vào rãnh. Học nhóm này đầu tiên.'],
    ['Góc trắng hướng lên', 'Ô trắng của góc nằm trên mặt trên — phải tách góc ra, ghép với cạnh rồi mới chèn.'],
    ['Góc & cạnh tách rời', 'Góc ở tầng trên (ô trắng hướng ngang), cạnh nằm chỗ khác trên tầng trên — ghép cặp rồi chèn.'],
    ['Kề nhau nhưng ghép sai', 'Góc và cạnh nằm sát nhau nhưng màu không khớp — cần tách ra và ghép lại.'],
    ['Góc đã ở trong rãnh', 'Góc nằm sẵn trong rãnh (có thể bị xoắn), cạnh ở tầng trên.'],
    ['Cạnh đã ở trong rãnh', 'Cạnh nằm sẵn trong rãnh, góc ở tầng trên.'],
    ['Cả hai trong rãnh (sai hướng)', 'Cả góc và cạnh đều ở trong rãnh nhưng sai hướng — các trường hợp khó nhất.']
  ];
  const isPair = s => s.home[0] === 1 && s.home[2] === 1 && s.home[1] <= 0;
  function mergeAUF(pre, alg) { // pre = số phần tư vòng U thêm vào đầu công thức
    const toks = C.tokens(alg), q = t => (t === 'U' ? 1 : t === 'U2' ? 2 : t === "U'" ? 3 : -1);
    let total = pre % 4;
    if (toks.length && q(toks[0]) >= 0) total = (total + q(toks.shift())) % 4;
    if (total) toks.unshift(['', 'U', 'U2', "U'"][total]);
    return toks.join(' ');
  }
  function f2lFeatures(st) {
    const cs = st.filter(s => isPair(s) && s.home[1] === -1), es = st.filter(s => isPair(s) && s.home[1] === 0);
    const cTop = cs[0].p[1] === 1, eTop = es[0].p[1] === 1;
    const white = cs.find(s => s.c === 'D');
    let group;
    if (!cTop && !eTop) group = 6;
    else if (!cTop) group = 4;
    else if (!eTop) group = 5;
    else if (white.n[1] === 1) group = 1;
    else {
      const cp = cs[0].p, ep = es[0].p;
      const adj = Math.abs(cp[0] - ep[0]) + Math.abs(cp[2] - ep[2]) === 1;
      if (!adj) group = 2;
      else {
        const match = es.every(e => { const c = cs.find(x => C.eq(x.n, e.n)); return !c || c.c === e.c; });
        group = match ? 0 : 3;
      }
    }
    return { group, whiteDir: white.n[1] === 1 ? 'lên trên' : 'sang ngang' };
  }
  function buildF2L() {
    const items = window.F2LData.map(d => {
      const base = C.caseState(d.alg);
      // chọn lần xoay U để cặp cần giải lộ rõ nhất từ góc nhìn trước-phải (giữ luôn trạng thái tốt nhất, không tính lại caseState)
      let best = null, cur = base;
      for (let a = 0; a < 4; a++) {
        const st = a ? C.applyAlg(C.clone(cur), 'U') : base;
        cur = st;
        const vis = st.filter(s => isPair(s) && (s.n[1] === 1 || s.n[2] === 1 || s.n[0] === 1)).length;
        const corner = st.find(s => isPair(s) && s.home[1] === -1);
        const sc = vis * 10 + (C.eq(corner.p, [1, 1, 1]) ? 3 : 0) - a * 0.1;
        if (!best || sc > best.sc) best = { a, sc, st };
      }
      const alg = mergeAUF((4 - best.a) % 4, d.alg);
      const f = f2lFeatures(best.st);
      return { key: 'f2l-' + d.id, kind: 'f2l', alg, play: alg, pre: '', state: best.st, group: F2L_GROUPS[f.group][0], gi: f.group, tags: [], star: false, len: C.tokens(alg).length };
    });
    items.sort((a, b) => a.gi - b.gi || a.len - b.len);
    items.forEach((it, i) => { it.title = 'F2L ' + (i + 1); });
    return items;
  }
  const GROUP_DESC = Object.fromEntries(F2L_GROUPS);
  // OLL theo nhóm hình dạng mà speedcuber dùng để nhận dạng (đã đối chiếu bằng mô phỏng: cùng nhóm thì cùng số cạnh/góc vàng)
  const OLL_FAM = [
    ['Chữ thập (OCLL)', [21, 22, 23, 24, 25, 26, 27], 'Đã có chữ thập vàng, chỉ còn 4 góc: H, Pi, U, T, L, Sune, Anti-Sune. Là bước 2 của 2-look OLL — học nhóm này đầu tiên.'],
    ['Góc đã vàng', [28, 57], '4 góc đã vàng, chỉ còn 2 cạnh bị lật (dạng chữ L hoặc đường thẳng). Công thức ngắn, dùng M.'],
    ['Chữ T', [33, 45], 'Mẫu vàng hình chữ T: một thanh 3 ô và đường thẳng qua tâm. OLL 45 (F R U R\' U\' F\') cũng là bước 1 của 2-look.'],
    ['Hình vuông', [5, 6], 'Một khối vuông 2×2 vàng nằm ở một góc mặt trên.'],
    ['Chữ C', [34, 46], 'Mẫu vàng hình chữ C (chữ U) mở về một phía, 2 góc vàng.'],
    ['Chữ W', [36, 38], 'Mẫu vàng hình bậc thang (chữ W), 2 góc vàng.'],
    ['Chữ P', [31, 32, 43, 44], 'Mẫu vàng hình chữ P: khối 2×2 có thêm một ô lồi ra.'],
    ['Con cá', [9, 10, 35, 37], 'Mẫu vàng giống con cá: đường chéo qua tâm và một "đuôi" chữ L.'],
    ['Tia chớp', [7, 8, 11, 12, 39, 40], 'Mẫu vàng zíc zắc: 7, 8, 11, 12 là tia chớp nhỏ (1 góc vàng); 39, 40 là tia chớp lớn (2 góc vàng).'],
    ['Chữ L (không góc)', [47, 48, 49, 50, 53, 54], 'Hai cạnh vàng tạo chữ L quanh tâm, không góc nào vàng trên mặt trên.'],
    ['Đường thẳng (chữ I)', [51, 52, 55, 56], 'Một đường thẳng vàng qua tâm, không góc nào vàng trên mặt trên.'],
    ['Mã (knight move)', [13, 14, 15, 16], 'Đường thẳng vàng qua tâm + 1 góc vàng lệch sang bên, như nước đi quân mã.'],
    ['Khó nhận (awkward)', [29, 30, 41, 42], 'Hình không đối xứng, khó gọi tên — nhận theo vị trí 2 góc vàng so với cạnh vàng.'],
    ['Chấm', [1, 2, 3, 4, 17, 18, 19, 20], 'Chỉ có tâm vàng, không cạnh nào vàng — 8 ca khó nhất. 2-look: dùng OLL 2 (hoặc 45 rồi 44) để ra chữ thập.']
  ];
  const OLL_FAM_OF = {}; OLL_FAM.forEach(([n, ids, d], r) => { ids.forEach(id => { OLL_FAM_OF[id] = { n, r }; }); GROUP_DESC[n] = d; });
  // PLL theo thứ tự học: 2-look trước (chỉ cạnh, chỉ góc), rồi đổi 2 góc kề, G-perm, đổi 2 góc chéo
  const PLL_GRP = { 'Cạnh': 'Chỉ hoán vị cạnh', 'Góc': 'Chỉ hoán vị góc', 'Hoán đổi 2 góc kề': 'Đổi 2 góc kề', 'G-perm': 'G-perm', 'Hoán đổi 2 góc chéo': 'Đổi 2 góc chéo' };
  const PLL_ORDER = ['Ua', 'Ub', 'H', 'Z', 'Aa', 'Ab', 'E', 'T', 'Ja', 'Jb', 'Ra', 'Rb', 'F', 'Ga', 'Gb', 'Gc', 'Gd', 'Y', 'V', 'Na', 'Nb'];
  Object.assign(GROUP_DESC, {
    'Chỉ hoán vị cạnh': 'Góc đã đúng chỗ, chỉ cạnh đổi chỗ (Ua, Ub, H, Z). Nhận dạng: cả 4 mặt bên đều có "đèn pha" (2 góc cùng màu). Bước 2 của 2-look PLL.',
    'Chỉ hoán vị góc': 'Cạnh đã đúng chỗ, chỉ góc đổi chỗ (Aa, Ab, E). A-perm có đúng một mặt có đèn pha, E-perm không có. Bước 1 của 2-look PLL.',
    'Đổi 2 góc kề': 'Hai góc nằm cạnh nhau đổi chỗ, kèm một cặp cạnh: T, Ja, Jb, Ra, Rb, F.',
    'G-perm': 'Đổi 2 góc kề và xoay vòng 3 cạnh: Ga, Gb, Gc, Gd — khó nhận nhất, nên học sau cùng.',
    'Đổi 2 góc chéo': 'Hai góc chéo nhau đổi chỗ: Y, V, Na, Nb.'
  });
  const SETS = {
    f2l: buildF2L(),
    oll: window.LLData.OLL.map(d => {
      const st = C.caseState(d.alg), info = C.ollInfo(st);
      const fam = OLL_FAM_OF[d.id], tags = [SHAPE_VN[info.shape]];
      if (NICK[d.id]) tags.push(NICK[d.id]);
      return { key: 'oll-' + d.id, kind: 'oll', num: d.id, title: 'OLL ' + d.id, nick: NICK[d.id] || '', alg: d.alg, play: d.alg, pre: '', state: st, group: fam.n, fr: fam.r, tags, info, star: OLL_STAR[d.id] || false };
    }).sort((a, b) => a.fr - b.fr || a.num - b.num),
    pll: window.LLData.PLL.map(d => {
      const st0 = C.caseState(d.alg), info = C.pllInfo(st0);
      const g = PLL_GRP[d.group] || d.group;
      // xoay U (AUF) sao cho hình tình huống gọn nhất, giống sơ đồ chuẩn
      let best = 99, ba = 0, stBest = st0, cur = st0;
      for (let a = 0; a < 4; a++) {
        if (a) cur = C.applyAlg(C.clone(cur), 'U');
        const pp = C.pllPerm(cur), mv = pp.c.filter((v, i) => v !== i).length + pp.e.filter((v, i) => v !== i).length;
        if (mv < best) { best = mv; ba = a; stBest = cur; }
      }
      const pre = ba ? ['', "U'", 'U2', 'U'][ba] : '';
      const play = pre ? pre + ' ' + d.alg : d.alg;
      const it = { key: 'pll-' + d.name, kind: 'pll', name: d.name, title: 'PLL ' + d.name, alg: d.alg, play, pre, state: stBest, alts: d.alts || [], group: g, tags: d.alts && d.alts.length ? [g, (d.alts.length + 1) + ' công thức'] : [g], info, star: PLL_STAR[d.name] || false };
      if (it.alts.length) lazyProp(it, 'variants', () => it.alts.map(alg => {
        for (const a of ['', 'U', 'U2', "U'"]) for (const c of ['', 'U', 'U2', "U'"]) {
          const S = C.applyAlg(C.clone(stBest), [a, alg, c].join(' '));
          if (S.every(s => C.eq(s.p, s.home) && C.eq(s.n, C.FACES[s.c]))) { const pl = [a, alg, c].filter(Boolean).join(' '); return { alg, pre: a, post: c, play: pl, setup: C.invertAlg(pl) }; }
        }
        return null;
      }).filter(Boolean));
      return it;
    }).sort((a, b) => PLL_ORDER.indexOf(a.name) - PLL_ORDER.indexOf(b.name))
  };
  /* ---------- Bộ mở rộng: COLL, ZBLL, Winter Variation ---------- */
  const ZB_SHAPE = { T: 'T', U: 'U', L: 'L', H: 'H', Pi: 'Pi', S: 'Sune', AS: 'Anti-Sune' };
  const ZB_OLL = { T: 24, U: 23, L: 25, H: 21, Pi: 22, S: 27, AS: 26 };
  const ZB_COLOR = { T: '#ffd500', U: '#ff7a1a', L: '#3ddc84', H: '#4aa8ff', Pi: '#c77dff', S: '#ff5d8f', AS: '#2dd4bf' };
  const ZB_COLL = {}; window.ZBLLData.forEach(d => { if (d.coll) ZB_COLL[d.shape + d.set] = d; });
  SETS.zbll = window.ZBLLData.map(d => {
    const it = {
      key: 'zbll-' + d.id, kind: 'zbll', title: 'ZBLL ' + d.id, alg: d.alg, play: d.alg, pre: '', shape: d.shape, set: d.set, coll: d.coll, fb: d.fb, fbPre: d.fbPre,
      group: `${ZB_SHAPE[d.shape]} · nhóm góc ${d.set}`, chip: ZB_SHAPE[d.shape],
      tags: [ZB_SHAPE[d.shape], ...(d.coll ? ['COLL'] : ['Cạnh: ' + d.fb])], star: false
    };
    lazyProp(it, 'state', () => C.caseState(d.alg));
    return it;
  });
  SETS.coll = window.ZBLLData.filter(d => d.coll).map(d => {
    const it = {
      key: 'coll-' + d.shape + d.set, kind: 'coll', title: `COLL ${d.shape}${d.set}`, alg: d.alg, play: d.alg, pre: '', shape: d.shape, set: d.set, zbll: d.id,
      group: ZB_SHAPE[d.shape], tags: [ZB_SHAPE[d.shape]], star: false
    };
    lazyProp(it, 'state', () => C.caseState(d.alg));
    return it;
  });
  const OLL_BY_ID = Object.fromEntries(SETS.oll.map(o => [o.num, o]));
  const OCLL_KEYS = Object.entries(ZB_OLL).map(([sh, id]) => [C.ollKey(OLL_BY_ID[id].state), sh]);
  SETS.wv = window.WVData.map(d => {
    // nếu chỉ chèn cặp bằng R U R' thì mặt trên sẽ thành hình OCLL nào?
    const baseSt = C.caseState(d.alg);
    let after = null;
    for (const a of ['', 'U', 'U2', "U'"]) {
      const s2 = C.applyAlg(C.clone(baseSt), a + " R U R'");
      if (!C.isF2LIntact(s2)) continue;
      const i = C.ollInfo(s2); after = i.corners === 4 ? 'skip' : (OCLL_KEYS.find(([k]) => k === C.ollKey(s2)) || [])[1]; break;
    }
    const g = after === 'skip' ? 'Mặt trên sẽ vàng sẵn' : after ? `Nếu chèn thường sẽ ra ${ZB_SHAPE[after]}` : 'Khác';
    return { key: 'wv-' + d.id, kind: 'wv', title: d.id, alg: d.alg, play: d.alg, pre: '', state: baseSt, wvAfter: after, group: g, tags: after && after !== 'skip' ? [ZB_SHAPE[after]] : [], star: false };
  });
  const PALETTE = ['#ffd500', '#ff7a1a', '#3ddc84', '#4aa8ff', '#c77dff', '#ff5d8f', '#2dd4bf', '#f4a261', '#9aa3b8'];
  for (const k in SETS) {
    const groups = [...new Set(SETS[k].map(i => i.group))];
    for (const it of SETS[k]) {
      it.gc = it.shape ? ZB_COLOR[it.shape] : PALETTE[groups.indexOf(it.group) % PALETTE.length];
    }
  }
  // Trường hợp đặc biệt: hiện thêm trong từng mục, nhưng không tính vào tiến độ / bài kiểm tra
  const SPECIAL_G = '⚠️ Trường hợp đặc biệt';
  const SPECIAL_DESC = {
    f2l: 'Chèn trực tiếp vào 3 rãnh còn lại (không cần xoay khối), và khi góc/cạnh của cặp bị kẹt trong một rãnh khác.',
    oll: 'Mặt trên không giống OLL nào trong 57 trường hợp? Thường là do F2L bị sai ngầm (có công thức sửa) hoặc khối đã bị bung mảnh / vặn góc (phải sửa bằng tay). Mẹo: số cạnh vàng trên mặt trên luôn phải CHẴN (0, 2, 4).',
    pll: 'Tầng trên không giống PLL nào trong 21 trường hợp — ví dụ chỉ có đúng 2 cạnh hoặc 2 góc đổi chỗ? Kiểm tra F2L trước (có công thức sửa); nếu F2L đúng hết thì khối đã bị lắp sai (phải sửa bằng tay).'
  };
  const SPECIAL = {};
  for (const k of ['f2l', 'oll', 'pll']) SPECIAL[k] = window.SpecialData[k].map((d, i) => {
    const tags = d.impossible ? ['Khối bị lắp sai', 'Sửa bằng tay'] : d.tamper ? ['F2L sai ngầm', 'Có công thức sửa'] : ['Đặc biệt', ...(d.slot && d.slot !== 'FR' ? ['Rãnh ' + d.slot] : [])];
    const it = { key: `sp-${k}-${i}`, kind: k, title: d.title, alg: d.alg, play: d.alg, group: SPECIAL_G, gc: d.impossible ? '#ff4d4d' : '#ff5d8f', tags, star: false, special: true, desc: d.note, slot: d.slot,
      impossible: d.impossible, fixText: d.fixText, after: d.after, setup: d.setup, view3d: !!d.tamper && !d.impossible };
    lazyProp(it, 'state', () => d.tamper ? C.tamper(C.solved(), d.tamper) : C.caseState(d.alg));
    if (k === 'oll') lazyProp(it, 'info', function () { return C.ollInfo(this.state); });
    else if (k === 'pll') lazyProp(it, 'info', function () { return C.pllInfo(this.state); });
    return it;
  });

  /* ---------- Khối lớn: 4×4 và 5×5 (phương pháp thu gọn) ---------- */
  const BCUBE = window.BigCube;
  const BIG_PAL = ['#4aa8ff', '#3ddc84', '#ffd500', '#c77dff', '#ff7a1a', '#2dd4bf', '#ff5d8f'];
  const BIG_GROUP_DESC = {
    'Ký hiệu lớp rộng & lớp trong': 'Trên khối lớn, ngoài R U F… còn có nước đi nhiều lớp (Rw, 3Rw) và nước đi lớp trong (2R, 3R). Bấm từng thẻ để xem lớp nào quay — lớp đang quay được tô màu đầy đủ, phần còn lại làm nhạt.',
    'Hai tâm cuối (L2C)': 'Đủ 7 thế có thể gặp khi chỉ còn tâm trên (vàng) và tâm trước (xanh lá) lẫn nhau. Chỉ dùng Rw, U, F — đúng kiểu speedcuber. Trước khi làm, xoay U / F để mặt trên và mặt trước khớp hình (2 nước này không phá gì).',
    'Hai tâm cuối (L2C) — ghép thanh 1×3': 'Thao tác nền tảng: đưa thanh 1×3 ở cột phải của mặt trước lên mặt trên (Rw), xoay U để đổi chỗ, rồi đưa cột về (Rw\'). Ghép xong thanh ở mặt trên rồi mới chèn — giống cách làm L2C 4×4.',
    'Sửa ô lẻ cuối — tâm chéo': 'Khi chỉ còn vài ô tâm chéo (X-center) lẫn giữa mặt trên và mặt trước.',
    'Sửa ô lẻ cuối — tâm chữ thập': 'Khi chỉ còn vài ô tâm chữ thập (T-center) lẫn giữa mặt trên và mặt trước. 3R là lớp giữa (giống M\' của 3×3).',
    'Ghép cạnh 3-2-3 (Yau)': 'Ghép 2 cạnh FL và FR cùng lúc bằng "flip-flop" R U R\' F R\' F\' R kẹp giữa 2 nước lệch lớp. Không đụng cạnh tầng dưới nên dùng được cả khi đã làm cross (phương pháp Yau).',
    'Hai cạnh cuối (L2E)': 'Khi chỉ còn 2 cạnh chưa ghép: đặt chúng ở FL và FR rồi dùng công thức L2E — ngắn hơn flip-flop.'
  };
  Object.assign(GROUP_DESC, BIG_GROUP_DESC);
  const bigStateOf = (N, d) => {
    const B = BCUBE.make(N);
    if (d.start && d.start.flip) return B.flipEdge(B.solved(), d.start.flip);
    return d.demo ? B.solved() : B.caseState(d.alg);
  };
  const META = {
    f2l: {
      name: 'F2L', full: 'First Two Layers', count: 41,
      intro: 'F2L giải cùng lúc 2 tầng đầu: ghép <b>1 góc + 1 cạnh</b> thành cặp rồi đưa vào <b>rãnh trước-phải</b>. Có đúng 41 trường hợp. Với rãnh khác, xoay cả khối (y, y2, y\') để đưa rãnh đó về vị trí trước-phải rồi dùng cùng công thức. <br><b>Cách đọc hình:</b> chỉ <b>cặp cần giải</b> có màu đầy đủ, mọi mảnh khác giữ màu thật nhưng được làm nhạt; rãnh đích là góc dưới-trước-phải. Ô nhỏ ở góc thẻ là hình nhìn từ trên xuống để thấy cả mặt sau. Các trường hợp được xếp theo nhóm nhận dạng, từ dễ đến khó.'
    },
    oll: {
      name: 'OLL', full: 'Orient Last Layer', count: 57,
      intro: 'OLL làm cho <b>toàn bộ mặt trên cùng màu vàng</b> (chưa cần đúng vị trí). Có 57 trường hợp. Sơ đồ: ô <b>vàng</b> là đã đúng hướng, ô <b>xám</b> là chưa; các vạch mỏng quanh viền là sticker ở cạnh bên. Nhận dạng theo hình dạng mẫu vàng trên mặt trên, xoay U cho đến khi giống sơ đồ rồi thực hiện công thức.'
    },
    pll: {
      name: 'PLL', full: 'Permute Last Layer', count: 21,
      intro: 'PLL <b>hoán vị</b> các mảnh tầng cuối (mặt trên đã vàng) để hoàn thành khối. Có 21 trường hợp. Sơ đồ hiện màu thật của mặt trên và các sticker bên cạnh. Mẹo nhận dạng: tìm <b>đèn pha</b> (2 góc cùng màu cạnh nhau) và <b>thanh</b> (3 ô cùng màu), rồi xoay U để khớp sơ đồ. Sau công thức có thể cần 1 lần xoay U (AUF).'
    },
    coll: {
      name: 'COLL', full: 'Corners of the Last Layer', count: 40,
      intro: 'Dùng khi tầng trên <b>đã có chữ thập vàng</b> (cạnh đã định hướng). COLL làm vàng mặt trên <b>và</b> đưa 4 góc về đúng chỗ trong 1 công thức, giữ nguyên thứ tự các cạnh — sau đó chỉ còn một PLL cạnh (Ua, Ub, H, Z) hoặc xong luôn. Có 40 trường hợp, chia theo 7 hình góc (giống OLL 21–27). Đây là bước đệm tốt nhất trước khi học ZBLL. Sơ đồ hiện màu thật để nhận dạng vị trí góc.'
    },
    zbll: {
      name: 'ZBLL', full: 'Zborowski–Bruchem Last Layer', count: 472,
      intro: 'Khi chữ thập vàng đã có, ZBLL giải <b>toàn bộ tầng trên trong 1 công thức</b> (thay cho OLL + PLL). Có 472 trường hợp, chia theo <b>hình góc</b> (T, U, L, H, Pi, Sune, Anti-Sune) → <b>nhóm góc</b> (cùng cách xếp góc, mỗi nhóm 12 ca, riêng H 10 ca) → cách xếp cạnh. Ca đầu tiên của mỗi nhóm là <b>COLL</b>. Cách học: thuộc COLL trước, rồi học dần từng nhóm. Ca nào chưa thuộc có thể giải 2 bước: COLL của nhóm + 1 PLL cạnh (ghi ở mỗi thẻ). Mọi công thức do máy tìm (≤16 nước, chỉ dùng R U F D) và đã kiểm chứng bằng mô phỏng.'
    },
    b4: { name: '4×4', full: 'Phương pháp thu gọn (Reduction) · tâm · cạnh · parity', count: 0,
      intro: 'Khối <b>4×4</b> không có tâm cố định: mỗi mặt có 4 ô tâm, và mỗi cạnh gồm <b>2 cánh</b> (wing). Cách giải phổ biến là <b>phương pháp thu gọn (reduction)</b> — biến 4×4 thành một khối 3×3 rồi giải như thường:<ol><li><b>Tâm:</b> ghép 4 ô tâm mỗi mặt thành một màu (đặt đúng sơ đồ: vàng ↔ trắng, xanh lá ↔ xanh dương, cam ↔ đỏ; vàng trên, xanh lá trước thì cam phải, đỏ trái).</li><li><b>Ghép cạnh:</b> ghép 2 cánh cùng cặp màu thành 1 cạnh (đủ 12 cạnh) mà không phá tâm đã làm.</li><li><b>Giải như 3×3:</b> coi mỗi cạnh ghép là một cạnh, 4 ô tâm là một tâm, dùng CFOP / từng tầng. Chỉ dùng nước mặt ngoài (R, U, F…).</li><li><b>Parity:</b> đôi khi gặp tình huống không thể có trên 3×3 — công thức nằm ở phần <b>Trường hợp đặc biệt</b> của mục <b>OLL</b> và <b>PLL</b> 4×4.</li></ol>Mục <b>Tâm</b> và <b>Ghép cạnh</b> có các công thức <b>commutator</b> (A B A\' B\') chỉ hoán vị vòng 3 mảnh — dùng cho các ô lẻ cuối cùng. Mục <b>F2L / OLL / PLL</b> là toàn bộ CFOP đã dịch sang ký hiệu 4×4 (<code>r</code> → <code>3Rw</code>, <code>M</code> → <code>2-3L</code>). Mọi công thức đã được kiểm chứng bằng mô phỏng khối 4×4. Bên dưới là các ký hiệu riêng của khối lớn.' },
    b5: { name: '5×5', full: 'Phương pháp thu gọn (Reduction) · tâm · cạnh', count: 0,
      intro: 'Khối <b>5×5</b> có tâm cố định (như 3×3), mỗi mặt có 9 ô tâm: 1 tâm cố định + 4 <b>T-center</b> (dấu cộng) + 4 <b>X-center</b> (4 góc). Mỗi cạnh gồm <b>3 mảnh</b>: 2 cánh (wing) + 1 cạnh giữa. Cách giải là <b>thu gọn về 3×3</b>:<ol><li><b>Tâm:</b> ghép X-center và T-center cho từng mặt (tâm cố định cho biết màu của mặt đó).</li><li><b>Ghép cạnh:</b> ghép cặp cánh + cạnh giữa thành cạnh hoàn chỉnh (đủ 12 cạnh).</li><li><b>Giải như 3×3.</b></li></ol>Khác 4×4, <b>5×5 không có parity</b> — nhờ có tâm cố định và cạnh giữa nên mọi tình huống ở bước 3 đều là tình huống 3×3 bình thường. Công thức tâm chéo và cánh cạnh của 4×4 dùng được nguyên cho 5×5 (nước <code>2U</code>, <code>2R</code> là lớp thứ 2); thêm các công thức dùng lớp giữa <code>3U</code>… cho T-center và cạnh giữa. Mục <b>F2L / OLL / PLL</b> là toàn bộ CFOP đã dịch sang ký hiệu 5×5 (<code>r</code> → <code>4Rw</code>, <code>M</code> → <code>2-4L</code>). Mọi công thức đã được kiểm chứng bằng mô phỏng khối 5×5. Bên dưới là các ký hiệu riêng của khối lớn.' },
    wv: {
      name: 'Winter Variation', full: 'WV — chèn cặp cuối + làm vàng mặt trên', count: 27,
      intro: 'Khi còn <b>cặp F2L cuối</b> đã ghép sẵn, sẵn sàng chèn bằng <code>R U R\'</code>, và tầng trên <b>đã có chữ thập vàng</b>: WV chèn cặp và làm vàng cả mặt trên trong <b>1 công thức</b>, bỏ qua bước OLL. Có 27 trường hợp, xếp theo hình mặt trên sẽ ra nếu chỉ chèn bình thường. <b>Cách đọc hình:</b> cặp trước-phải có màu đầy đủ, tầng trên chỉ hiện vàng / xám, phần đã giải bị làm nhạt.'
    }
  };

  /* ---------- tiện ích ---------- */
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  const progress = kind => {
    const list = kind === 'learn' ? LESSONS : SETS[kind], n = list.filter(i => learned.has(i.key)).length;
    return { n, total: list.length, pct: list.length ? Math.round(n * 100 / list.length) : 0 };
  };

  /* ---------- Các loại khối (sổ đăng ký) ----------
     Mỗi loại khối là một mục chính trên thanh bên; bên trong là các mục con (CFOP + trường hợp đặc biệt riêng).
     Thêm khối mới, vd 6×6: sinh BigData[6] (tools/gen-big.js + tools/build-big.js) — bigPuzzle(6) tự dựng
     Tâm / Ghép cạnh / F2L / OLL / PLL (CFOP dịch tự động từ 3×3, kiểm chứng bằng tools/verify-big-cfop.js). */
  const BIG_INTRO = { 4: META.b4.intro, 5: META.b5.intro };
  delete META.b4; delete META.b5;
  function bigItem(N, d, groups) {
    const it = { key: d.id, kind: 'big', big: true, N, title: d.title, alg: d.alg, play: d.alg,
      group: d.special ? SPECIAL_G : d.group, gc: d.special ? '#ff5d8f' : BIG_PAL[Math.max(0, groups.indexOf(d.group)) % BIG_PAL.length],
      tags: d.tags || [], star: false, desc: d.desc, special: !!d.special, demo: !!d.demo, after: d.after, parity: d.kind === 'parity', hl: d.hl,
      setup: d.start ? (d.start.flip ? `(1 cặp cạnh ${d.start.flip} bị lật — tình huống này xuất hiện khi ghép cạnh, không tạo bằng xoay thường)` : undefined) : d.demo ? '' : undefined };
    lazyProp(it, 'state', () => bigStateOf(N, d));
    lazyProp(it, 'colorFn', function () {
      const B = BCUBE.make(N), state = this.state;
      let hlFn;
      if (d.demo) { const lay = B.parseAlg(d.alg)[0].lay; hlFn = s => lay(s.home); }
      else if (d.hl === 'centers') hlFn = s => /center|fixed/.test(B.kind(s.home));
      else if (d.hl === 'edges') {
        const ext = N - 1, nm = p => (Math.abs(p[1]) === ext ? (p[1] > 0 ? 'U' : 'D') : '') + (Math.abs(p[2]) === ext ? (p[2] > 0 ? 'F' : 'B') : '') + (Math.abs(p[0]) === ext ? (p[0] > 0 ? 'R' : 'L') : '');
        const set = new Set(state.filter(s => /wing|mid-edge/.test(B.kind(s.p)) && d.hlEdges.includes(nm(s.p))).map(s => s.home.join() + '|' + s.c));
        hlFn = s => set.has(s.home.join() + '|' + s.c);
      } else { const set = new Set(B.misplaced(state).map(s => s.home.join() + '|' + s.c)); hlFn = s => set.has(s.home.join() + '|' + s.c); }
      return s => (hlFn(s) ? C.FACE_COLORS[s.c] : R.MUTED[s.c]);
    });
    return it;
  }
  function bigPuzzle(N) {
    const id = N + 'x' + N, nm = N + '×' + N, B = BCUBE.make(N), data = window.BigData[N];
    const secOf = d => d.sec || (d.kind === 'notation' ? 'intro' : d.kind === 'parity' ? d.stage : /center/.test(d.kind) ? 'centers' : 'edges');
    const groups = [...new Set(data.filter(d => !d.special).map(d => d.group))];
    for (const sec of ['intro', 'centers', 'edges', 'f2l', 'oll', 'pll']) { SETS[id + '/' + sec] = []; SPECIAL[id + '/' + sec] = []; }
    for (const d of data) (d.special && d.kind !== 'notation' ? SPECIAL : SETS)[id + '/' + secOf(d)].push(bigItem(N, d, groups));
    // CFOP: dịch nguyên bộ 3×3 sang ký hiệu N×N (r → (N-1)Rw, M → 2-(N-1)L), trạng thái tính lười khi mở mục
    for (const k of ['f2l', 'oll', 'pll']) SETS[id + '/' + k] = SETS[k].map(it => {
      const play = B.from3x3(it.play);
      const copy = {
        key: id + '-' + it.key, kind: it.kind, num: it.num, name: it.name, title: it.title, nick: it.nick,
        N, alg: B.from3x3(it.alg), play, pre: it.pre ? B.from3x3(it.pre) : '',
        group: it.group, gc: it.gc, tags: it.tags.filter(t => !/ công thức$/.test(t)), info: it.info, star: it.star,
        alts: it.alts, state3: it.state
      };
      if (it.alts && it.alts.length) lazyProp(copy, 'variants', () => it.variants);
      lazyProp(copy, 'state', () => B.caseState(play));
      return copy;
    });
    const conv = `<code>r</code> → <code>${N - 1}Rw</code>, <code>M</code> → <code>2-${N - 1}L</code>`;
    const cfop = (k, txt) => ({ name: META[k].name, full: `${nm} · ${META[k].full}`, intro: `Sau khi thu gọn (tâm + ghép cạnh xong), ${nm} được giải như một khối 3×3 — đây là đủ ${SETS[k].length} trường hợp ${META[k].name}, công thức đã dịch sang ký hiệu ${nm} (${conv}; các nước mặt ngoài giữ nguyên). Mọi công thức đã kiểm chứng trên khối ${nm} mô phỏng: sau khi thu gọn, trạng thái khớp tuyệt đối với 3×3. ${txt}` });
    Object.assign(META, {
      [id + '/intro']: { name: 'Phương pháp & ký hiệu', full: nm + ' · phương pháp thu gọn (Reduction)', intro: BIG_INTRO[N] },
      [id + '/centers']: { name: 'Tâm', full: nm + ' · bước 1 của phương pháp thu gọn', intro: N === 4
        ? 'Cách speedcuber làm tâm 4×4: <b>2 tâm đối diện đầu tiên</b> (vd trắng rồi vàng) làm bằng trực giác — ghép từng thanh 1×2 rồi chèn bằng nước lớp rộng (<code>Rw</code>, <code>Uw</code>). Tiếp theo <b>2 tâm kế</b> cũng bằng trực giác, chỉ dùng <code>Rw</code> và <code>U</code> để không phá 2 tâm đầu. Còn <b>2 tâm cuối (L2C)</b>: xoay khối cho chúng nằm ở mặt trên và mặt trước rồi dùng 1 trong 7 công thức dưới. <b>Cách đọc hình:</b> chỉ các ô tâm có màu đầy đủ, cạnh và góc làm nhạt (ở bước này chưa cần quan tâm).'
        : 'Cách speedcuber làm tâm 5×5: mỗi mặt gồm tâm cố định + 4 tâm chữ thập + 4 tâm chéo. Ghép thành <b>thanh 1×3</b> (tâm chéo – tâm chữ thập – tâm chéo) rồi chèn cả thanh bằng <code>Rw</code> / <code>3Rw</code> — nhanh hơn nhiều so với từng ô. Làm 4 tâm đầu bằng trực giác; <b>2 tâm cuối</b> ở mặt trên + mặt trước dùng các thao tác ghép thanh, cuối cùng sửa các ô lẻ bằng công thức. <b>Cách đọc hình:</b> chỉ các ô tâm có màu đầy đủ.' },
      [id + '/edges']: { name: 'Ghép cạnh', full: nm + ' · bước 2 của phương pháp thu gọn', intro: (N === 4
        ? 'Cách speedcuber ghép cạnh 4×4 (Yau / Redux): đặt 2 cạnh chưa ghép ở <b>FL</b> và <b>FR</b> sao cho 2 cánh cùng màu nằm <b>cùng độ cao</b> (cùng nửa trên hoặc cùng nửa dưới) ở hai bên. Lệch lớp (<code>Uw\'</code> hoặc <code>Dw</code>), dùng flip-flop <code>R U R\' F R\' F\' R</code> (lật cạnh FR tại chỗ) rồi trả lớp — cả 2 cạnh được ghép. Trong lúc ghép, đưa cạnh chưa ghép từ tầng trên xuống bằng <code>U</code> và các nước mặt ngoài; 2 cạnh cuối cùng dùng <b>L2E</b>. '
        : 'Cách speedcuber ghép cạnh 5×5: cạnh giữa cho biết cạnh đó là cạnh nào — ghép 2 cánh vào hai bên cạnh giữa. Dùng y hệt công thức của 4×4 (Uw / Dw là 2 lớp nên cạnh giữa không bị lệch): đặt 2 cạnh ở FL và FR, lệch lớp, flip-flop hoặc L2E, trả lớp. Cạnh cuối cùng có thể gặp <b>parity cạnh</b> (xem phần Trường hợp đặc biệt). ')
        + '<b>Cách đọc hình:</b> chỉ các mảnh của 2 cạnh đang ghép có màu đầy đủ. Mọi mô tả tình huống và cách làm đều được sinh từ mô phỏng nên khớp đúng hình.' },
      [id + '/f2l']: cfop('f2l', 'Cross làm bằng trực giác như 3×3.'),
      [id + '/oll']: cfop('oll', N % 2 ? '5×5 không có parity: mọi hình mặt trên đều là một trong 57 OLL.' : 'Nếu mặt trên có số cạnh vàng LẺ (1 hoặc 3) thì đó là <b>parity OLL</b> — xem phần Trường hợp đặc biệt ở cuối trang.'),
      [id + '/pll']: cfop('pll', N % 2 ? '5×5 không có parity: mọi tầng trên đều là một trong 21 PLL.' : 'Nếu chỉ có 2 cạnh đổi chỗ (không giống PLL nào) thì đó là <b>parity PLL</b> — xem phần Trường hợp đặc biệt ở cuối trang.')
    });
        SPECIAL_DESC[id + '/edges'] = 'Parity cạnh 5×5 — chỉ gặp ở cạnh cuối cùng khi ghép cạnh: 2 cánh bị lật so với cạnh giữa, hoặc 2 cạnh đối diện tráo cánh cho nhau. L2E không giải được.';
    SPECIAL_DESC[id + '/oll'] = 'Parity OLL — chỉ có trên 4×4: đúng 1 cạnh bị lật (số cạnh vàng lẻ). Không có OLL 3×3 nào giải được.';
    SPECIAL_DESC[id + '/pll'] = 'Parity PLL — chỉ có trên 4×4: chỉ 2 cạnh đổi chỗ. Không có PLL 3×3 nào giải được.';
    return { id, name: nm, N, icon: N === 4 ? '🟦' : '🟪', desc: N % 2 ? 'Thu gọn về 3×3 · tâm chéo + chữ thập · không parity' : 'Thu gọn về 3×3 · tâm · ghép cạnh · parity',
      sections: [['intro', 'Phương pháp', '📘'], ['centers', 'Tâm', '🎯'], ['edges', 'Ghép cạnh', '🔗'], ['f2l', 'F2L', '🧩'], ['oll', 'OLL', '🟨'], ['pll', 'PLL', '🔄']] };
  }
  const PUZZLES = [
    { id: '3x3', name: '3×3', N: 3, icon: '🧊', desc: 'CFOP, Roux + COLL, ZBLL, Winter Variation',
      sections: [['learn', 'Học từ đầu', '🎓'], ['notation', 'Ký hiệu', '📖'], ['f2l', 'F2L', '🧩'], ['oll', 'OLL', '🟨'], ['pll', 'PLL', '🔄'], ['coll', 'COLL', '🔶'], ['zbll', 'ZBLL', '🧠'], ['wv', 'Winter Variation', '❄️'], ['smart', 'Smart Cube', '📡'], ['solve', 'Giải khối của bạn', '🛠️'], ['practice', 'Luyện tập', '🎯'], ['exam', 'Kiểm tra', '📝']] },
    ...Object.keys(window.BigData).map(Number).sort((a, b) => a - b).map(bigPuzzle)
  ];
  const setKeyOf = (pz, sec) => (pz.id === '3x3' ? sec : pz.id + '/' + sec);
  // tiến độ của cả một loại khối = tổng các mục có danh sách công thức
  const pzProgress = pz => {
    let n = 0, total = 0;
    for (const [sec] of pz.sections) { const k = pz.id === '3x3' && sec === 'learn' ? 'learn' : setKeyOf(pz, sec); if (k === 'learn' || SETS[k]) { const p = progress(k); n += p.n; total += p.total; } }
    return { n, total, pct: total ? Math.round(n * 100 / total) : 0 };
  };
  const ITEM_MAP = new Map();
  for (const k in SETS) for (const it of SETS[k]) ITEM_MAP.set(it.key, { it, list: SETS[k] });
  for (const k in SPECIAL) for (const it of SPECIAL[k]) ITEM_MAP.set(it.key, { it, list: SPECIAL[k] });

  const viewMode = it => ({ zbll: 'pll', coll: 'pll', wv: 'oll' })[it.kind] || it.kind;
  const needsCanvas = it => !!(it.big || it.kind === 'f2l' || it.view3d || it.kind === 'wv');
  const thumbHTML = it => it._thumb || (it._thumb = it.big ? '<canvas></canvas>' : it.kind === 'f2l' || it.view3d || it.kind === 'wv' ? `<canvas></canvas><div class="mini" title="Nhìn từ trên xuống">${R.topViewSVG(it.state, viewMode(it), { slot: it.slot, N: it.N })}</div>` : it.kind === 'zbll' || it.kind === 'coll' ? R.topViewSVG(it.state, 'pll', { arrows: false }) : R.topViewSVG(it.state, it.kind, { arrows: it.kind === 'pll', N: it.N, state3: it.state3 }));
  function fillThumb(root, it) {
    const cv = root.querySelector('canvas');
    if (!cv || cv.dataset.drawn) return;
    cv.dataset.drawn = '1';
    if (it.big) {
      const ctx = R.setupCanvas(cv, 200, 165), d = Math.PI / 180;
      R.drawCube(ctx, it.state, { cx: 100, cy: 165 * 0.53, scale: 165 * 0.205, persp: 9, yaw: -38 * d, pitch: 30 * d, colorFn: it.colorFn, N: it.N });
    } else if (it.kind === 'f2l') R.renderF2LThumb(cv, it.state, 200, 165, it.slot || 'FR', it.N);
    else if (it.view3d || it.kind === 'wv') {
      const ctx = R.setupCanvas(cv, 200, 165), d = Math.PI / 180;
      R.drawCube(ctx, it.state, { cx: 100, cy: 165 * 0.53, scale: 165 * 0.205, persp: 9, yaw: -38 * d, pitch: 30 * d, colorFn: it.kind === 'wv' ? R.wvColor : undefined });
    }
  }

  /* ---------- router ---------- */
  let timerW = null, stopHero = null, notationPlayer = null, currentRoute = 'home', routeQuery, curPz = PUZZLES[0];
  let activePlayers = [], thumbObserver = null;
  const regPlayer = p => { activePlayers.push(p); return p; };
  const cleanupPage = () => {
    if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
    for (let i = 0; i < activePlayers.length; i++) activePlayers[i].destroy();
    activePlayers = []; notationPlayer = null;
  };
  try { curPz = PUZZLES.find(p => p.id === localStorage.getItem('rubik-puzzle')) || curPz; } catch (e) { /* bỏ qua */ }
  const lastSec = {};
  const SHORT = { wv: 'WV', learn: 'Học', notation: 'Ký hiệu', smart: 'Smart', solve: 'Giải', practice: 'Luyện', exam: 'Kiểm tra', intro: 'Cách giải', centers: 'Tâm', edges: 'Cạnh' };
  const cfop = ['f2l','oll','pll','coll','zbll','wv'];
  PUZZLES[0].sections.splice(2, 0, ['cfop','CFOP','🧩'], ['roux','Roux','🧱']);
  const PAGES_3 = { cfop: renderCFOP, roux: renderRoux, learn: renderLearn, notation: renderNotation, smart: renderSmart, practice: renderPractice, solve: renderSolve, exam: renderExam };

  function renderCFOP() {
    const cards = cfop.map(k => {
      const p = progress(k);
      return `<a class="method-row" href="#/3x3/${k}"><b>${META[k].name}</b><span>${META[k].full}</span><small>${p.n}/${p.total}</small><progress value="${p.n}" max="${p.total}"></progress></a>`;
    });
    view.innerHTML = `<h1>CFOP</h1><p class="lead">Cross → F2L → OLL → PLL</p>
      <a class="method-row" href="#/learn?3"><b>Cross</b><span>Ghép chữ thập trắng và căn bốn cạnh theo màu tâm.</span>›</a>
      ${cards.slice(0,3).join('')}<h2>Mở rộng</h2>${cards.slice(3).join('')}`;
  }

  const rouxSets = window.RouxCases(C, window.ZBLLData);
  for (const list of Object.values(rouxSets)) for (const it of list) ITEM_MAP.set(it.key,{it,list});
  const rouxGuide = {
    fb: ['FB','Dựng khối trái','Ghép 1 cạnh đáy và 2 cặp góc–cạnh thành khối 1×2×3.',[
      ['Tìm cạnh trắng–đỏ','Đặt tâm đỏ bên trái. Tìm cạnh trắng–đỏ, bỏ qua các góc. Nếu cạnh ở tầng trên với trắng hướng lên, căn U cho nó ở UL rồi xoay L2. Nếu trắng quay ngang, đưa cạnh về UF hoặc UB rồi dùng M hoặc M′ để đổi hướng.'],
      ['Ghép cặp sau','Tìm góc trắng–đỏ–xanh dương và cạnh đỏ–xanh dương. Hãy hình dung chúng nằm sát nhau với hai ô đỏ cùng hướng. Mở rãnh sau bằng L, dùng U để đưa cặp vào đường xoay, trả L′. Nếu cặp ghép ngược, tách bằng một lần mở rãnh, xoay U rồi đóng lại.'],
      ['Chèn cặp trước','Tìm góc trắng–đỏ–xanh lá và cạnh đỏ–xanh lá. Nếu cạnh bị kẹt ở DF hoặc DB, dùng M để đưa lên trên. Thử cụm L′ U′ L trên thẻ đầu tiên của nhóm cặp trước. Khi đóng rãnh, kiểm tra cạnh đáy đã trở về DL.'],
      ['Tự kiểm tra','Hai hàng dưới bên trái phải có sáu ô đỏ. Mặt trước có hai ô xanh lá liền nhau ở cột trái, phía sau là xanh dương, dưới đáy là ba ô trắng. Nếu mặt đỏ đúng nhưng phía sau sai, kiểm tra xem có ghép nhầm hai góc trắng hay không.']
    ]],
    sb: ['SB','Dựng khối phải','Giữ nguyên khối trái và tận dụng lát giữa còn tự do.',[
      ['Bảo vệ khối trái','Giữ đỏ ở trái. Thử U, R và M rồi đảo ngược từng nước. Cả ba đều để nguyên sáu mảnh của khối trái. Tránh xoay riêng F, B hoặc D khi chưa có cách trả khối.'],
      ['Đặt cạnh trắng–cam','Đưa cạnh trắng–cam về DR. Nếu cạnh ở UB và trắng hướng lên, dùng U để căn sang UR theo góc nhìn từ trên rồi R2. Khi cạnh ở dưới lát giữa, dùng M hoặc M′ để đưa lên trước.'],
      ['Chèn từng cặp','Ghép trắng–cam–xanh dương với cam–xanh dương ở sau bằng cụm R′ U R hoặc R′ U′ R. Tiếp theo, tìm cặp xanh lá ở trước. R U R′ mở và đóng rãnh trước mà không làm hỏng cặp sau khi thực hiện xong.'],
      ['Đọc trước khi xoay','Tạm dừng sau mỗi cụm ba nước và tìm mảnh tiếp theo. Nếu tâm trên bị đổi màu do M, hãy dựa vào tâm đỏ, cam và hai khối để xác định hướng. Hai cột bên của mặt trước phải đúng màu, cột giữa còn tự do.']
    ]],
    cmll: ['CMLL','Giải bốn góc trên','Nhận dạng theo hướng ô vàng, rồi so màu hai góc trên từng mặt bên.',[
      ['Chọn nhóm theo số góc vàng trên U','4 góc là O. Với 2 góc, nếu chúng nằm chéo thì chọn L. Nếu đứng cạnh nhau, hai ô vàng còn lại cùng nhìn về một mặt là U, nhìn về hai phía đối diện là T. Với 0 góc, hai cặp vàng đối diện là H, một cặp và hai ô rời là Pi.'],
      ['Phân biệt Sune và Anti-Sune','Khi chỉ một góc vàng ngửa lên, căn góc đó về trước trái. Nhìn góc trước phải. Nếu vàng hướng về trước thì chọn Sune, nếu vàng quay sang phải thì chọn Anti-Sune.'],
      ['Đọc sơ đồ từ trên','Cạnh dưới hình là mặt trước. Các ô xám không cần xét. Đọc hướng vàng theo thứ tự trước trái, trước phải, sau phải, sau trái. So các cặp màu trùng nhau, đối nhau hoặc kề nhau trên bốn mặt bên. Có thể xoay U để khớp hình.'],
      ['Cách học hai lượt','Lúc đầu, chọn một thẻ cho mỗi hình vàng để làm vàng cả bốn góc. Sau đó dùng nhóm O. Nếu có một cặp góc cùng màu trên một mặt bên, đặt cặp đó bên trái và thử O 1. Nếu không có cặp nào, dùng O 2. Căn U cuối cùng. Khi đã quen, nhận dạng cả màu bên để giải trong một lượt.'],
      ['Từ 2 lượt đến 42 trường hợp','Bộ này dùng hai hoán vị góc và 40 công thức COLL có thể dùng cho CMLL. Chúng giữ hai khối. Trên khối thật, các cạnh có thể khác hình. Chỉ chuyển sang LSE khi hai góc mỗi bên khớp màu với nhau và với khối dưới sau khi căn U.']
    ]],
    lse: ['LSE','Sáu cạnh cuối','Dùng U và M để giải sáu cạnh cùng các tâm còn lại.',[
      ['4a · Đếm cạnh sai hướng','Kiểm tra UF, UL, UB, UR ở trên và DF, DB ở dưới. Một cạnh sai khi ô trắng hoặc vàng quay ngang. Số cạnh sai chỉ có thể là 0, 2, 4 hoặc 6. Ví dụ, nếu UF, UB, DF và DB đều sai, một nước M sẽ đổi hướng cả bốn.'],
      ['Đọc thẻ EO','Chọn nhóm theo số cạnh sai rồi tìm đúng các vị trí ghi trên thẻ. U đổi vị trí bốn cạnh trên. M hoặc M′ đổi hướng bốn cạnh trong lát giữa, M2 giữ hướng. Sau khi giải hướng cạnh, căn U sao cho bốn góc khớp hai khối.'],
      ['4b · Đưa hai cạnh bên về chỗ','Tìm vàng–đỏ và vàng–cam. Tên thẻ cho biết vị trí hiện tại của cạnh cần về UL và UR. Nếu cả hai đã đúng, bỏ qua bước này. M2 chuyển hai cạnh trên xuống dưới và ngược lại. Cụm M U2 M′ đổi vị trí một số cạnh nhưng khôi phục hướng của chúng.'],
      ['4c · Đọc bốn cạnh cuối','Giữ nguyên hướng cầm, kiểm tra tâm trên vàng hay trắng. Đọc lần lượt UF, UB, DF, DB và gọi tên đích của từng cạnh theo hai màu. Vàng–xanh lá về UF, vàng–xanh dương về UB, trắng–xanh lá về DF, trắng–xanh dương về DB. Ghép dãy đích với tiêu đề thẻ.'],
      ['Ví dụ và lỗi thường gặp','Nếu tâm trên trắng và thứ tự đích là DB DF UB UF, dùng M2. Nếu còn hai cạnh bên sai sau 4c, quay lại 4b và kiểm tra góc đã căn chưa. Các thẻ 4a và 4b chỉ đảm bảo mục tiêu của bước đang học khi áp dụng cho khối khác.']
    ]]
  };
  function renderRoux() {
    const keys=Object.keys(rouxGuide), k=keys.includes(routeQuery)?routeQuery:null;
    const score=list=>list.filter(it=>learned.has(it.key)).length;
    const head='<h1>Roux</h1><p class="lead">Vàng trên · Xanh lá trước · Đỏ trái · Cam phải</p>';
    const legend='<details class="box rx-guide"><summary>Ký hiệu và cách cầm khối</summary><p>U trên, D dưới, L trái, R phải, F trước, B sau. UF là cạnh trên–trước, DLF là góc dưới–trái–trước. M là lát giữa L và R, xoay cùng chiều L, đưa tâm trên về trước. Dấu ′ đảo chiều, số 2 là nửa vòng. Luôn giữ hướng khối theo hai mặt bên dù tâm giữa di chuyển.</p><a class="btn sm" href="#/notation">Xem ký hiệu</a></details>';
    if(!k){
      const all=keys.flatMap(id=>rouxSets[id]);
      view.innerHTML=head+'<div class="sec-h"><h2>Lộ trình 4 bước</h2><span class="pill" id="rx-total"></span></div><div id="rx-path"></div>'+legend+
        '<h2>Giải mẫu từ đầu đến cuối</h2><div class="box rx-guide"><p>Từ khối đã giải, xáo một lần bằng dãy dưới đây. Mở bước 1 và bấm “Sau” để tiếp tục trên cùng tình huống. Hãy thử đoán vị trí mảnh tiếp theo trước khi chạy.</p><code>'+rouxSets.demo[0].setup+'</code><div class="toolbar" id="rx-demo"></div></div>';
      function refresh(){
        $('#rx-total').textContent=score(all)+'/'+all.length+' đã thuộc';
        $('#rx-path').innerHTML=keys.map((id,i)=>{
          const [short,title,note]=rouxGuide[id],list=rouxSets[id],n=score(list);
          return `<a class="method-row" href="#/roux?${id}"><b>${i+1} · ${short}</b><span><b>${title}</b><br>${note}</span><small>${n}/${list.length}</small><progress value="${n}" max="${list.length}"></progress></a>`;
        }).join('');
      }
      refresh();
      rouxSets.demo.forEach((it,i)=>{
        const b=el(`<button class="btn sm">${i+1}. ${it.title}</button>`);
        b.onclick=()=>openDetail(it,rouxSets.demo);
        $('#rx-demo').appendChild(b);
      });
      return;
    }
    const [short,title,note,lessons]=rouxGuide[k], list=rouxSets[k];
    const groups=[...new Set(list.map(it=>it.group))];
    view.innerHTML=`<div class="toolbar"><a class="btn sm" href="#/roux">← Roux</a>${keys.map(id=>`<a class="btn sm ${id===k?'pri':''}" href="#/roux?${id}">${rouxGuide[id][0]}</a>`).join('')}</div>
      <div class="sec-h"><h1>${short} · ${title}</h1><span class="pill" id="rx-score"></span></div><p class="lead">${note}</p>
      <div class="box rx-guide">${lessons.map(([t,p],i)=>`<details ${i===0?'open':''}><summary>${i+1}. ${t}</summary><p>${p}</p></details>`).join('')}</div>${legend}
      <h2>Luyện nhận dạng</h2><p class="lead">Chọn thẻ để xem cách nhận dạng, công thức đảo và mô phỏng từng nước. ${k==='fb'||k==='sb'?'Các thẻ là bài tập độc lập. Những mảnh ngoài mục tiêu có thể khác trên khối của bạn.':''}</p>
      <div class="toolbar"><input type="search" id="rx-q" placeholder="Tìm tên, vị trí, công thức…" aria-label="Tìm bài Roux"><button class="btn sm" id="rx-new">Chưa thuộc</button><button class="btn sm" id="rx-hide">Ẩn công thức</button><button class="btn sm" id="rx-random">Ôn ngẫu nhiên</button></div>
      <div class="toolbar" id="rx-groups"></div><div id="rx-results"></div>`;
    let group='',onlyNew=false,hide=false,shown=[];
    const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[’′]/g,"'");
    function edgeStrip(state){
      const positions=[...C.EDGE_SLOTS,[0,-1,1],[0,-1,-1]];
      return '<span class="rx-edges">'+positions.map((p,i)=>{
        const colors=state.filter(s=>C.eq(s.p,p)).sort((a,b)=>Math.abs(b.n[1])-Math.abs(a.n[1]));
        return '<span>'+['UF','UL','UB','UR','DF','DB'][i]+colors.map(s=>'<i style="background:'+C.FACE_COLORS[s.c]+'"></i>').join('')+'</span>';
      }).join('')+'</span>';
    }
    if(k==='lse')$('#rx-results').insertAdjacentHTML('beforebegin','<p class="lead">Dải màu dưới mỗi khối cho biết sáu cạnh. Hàng đầu là ô trên mặt U hoặc D, hàng sau là ô quay ngang.</p>');
    function draw(){
      const q=norm($('#rx-q').value.trim());
      $('#rx-score').textContent=score(list)+'/'+list.length+' đã thuộc';
      $('#rx-groups').replaceChildren();
      for(const g of ['',...groups]){
        const subset=g?list.filter(it=>it.group===g):list;
        const b=el(`<button class="chip ${g===group?'on':''}">${g||'Tất cả'} · ${score(subset)}/${subset.length}</button>`);
        b.onclick=()=>{group=g;draw();};
        $('#rx-groups').appendChild(b);
      }
      shown=list.filter(it=>(!group||it.group===group)&&(!onlyNew||!learned.has(it.key))&&norm([it.title,it.alg,it.desc,it.group,it.hint].join(' ')).includes(q));
      const target=$('#rx-results');
      target.innerHTML=shown.length?'':'<p class="lead">Không còn bài phù hợp. Hãy đổi nhóm hoặc bỏ bộ lọc.</p>';
      $('#rx-random').disabled=!shown.length;
      for(const g of groups){
        const items=shown.filter(it=>it.group===g);
        if(!items.length)continue;
        const grid=el('<div class="grid rx-grid"></div>');
        target.append(el('<h3>'+g+'</h3>'),grid);
        for(const it of items){
          const done=learned.has(it.key);
          const card=el(`<button class="rx-card ${done?'rx-done':''}"><div>${k==='cmll'?R.topViewSVG(it.state,'cmll'):'<canvas></canvas>'}</div><b>${done?'✓ ':''}${it.title}</b><small>${it.hint||it.group}</small><code>${hide?'Xem đáp án':it.alg}</code></button>`);
          grid.appendChild(card);
          if(k==='lse')card.querySelector('b').insertAdjacentHTML('beforebegin',edgeStrip(it.state));
          if(k!=='cmll')R.renderCubeThumb(card.querySelector('canvas'),it.state,148,124,it.slot?R.f2lColorFor(it.slot):undefined,it.yaw);
          card.onclick=()=>openDetail(it,shown,draw);
        }
      }
    }
    $('#rx-q').oninput=draw;
    $('#rx-new').onclick=e=>{onlyNew=!onlyNew;e.currentTarget.classList.toggle('on',onlyNew);draw();};
    $('#rx-hide').onclick=e=>{hide=!hide;e.currentTarget.textContent=hide?'Hiện công thức':'Ẩn công thức';draw();};
    $('#rx-random').onclick=()=>openDetail(shown[Math.floor(Math.random()*shown.length)],shown,draw);
    draw();
  }
  function updateNav() {
    const side = $('.side'), sy = side ? side.scrollTop : 0;
    $('#pzsw').innerHTML = PUZZLES.map(p => `<a href="#/${p.id}/${lastSec[p.id] || p.sections[0][0]}" class="${p === curPz && !['home', 'timer', 'print', 'settings'].includes(currentRoute) ? 'on' : p === curPz ? 'cur' : ''}" title="${esc(p.desc)}">${p.name}</a>`).join('');
    const link = (href, on, ic, t, short, key) => {
      const hasP = !!key, pr = hasP && progress(key);
      return `<a href="${href}" class="${on ? 'on' : ''}"><span class="ic">${glyph(href.split('/').at(-1))}</span><span class="lb">${t}</span><span class="lbs">${short || t}</span>${hasP ? ` <small class="cnt" style="margin-left:auto;opacity:.7">${pr.n}/${pr.total}</small><span class="pg"><i style="width:${pr.pct}%"></i></span>` : ''}</a>`;
    };
    $('#tabs').innerHTML = link('#/home', currentRoute === 'home', '🏠', 'Trang chủ', 'Trang chủ') + link('#/timer', currentRoute === 'timer', '⏱️', 'Bấm giờ', 'Bấm giờ') + link('#/print', currentRoute === 'print', '🖨️', 'In / Xuất PDF', 'In PDF') +
      `<div class="navh">Khối ${curPz.name}</div>` +
      curPz.sections.map(([sec, t, ic]) => {
        if (curPz.id === '3x3' && cfop.includes(sec)) return '';
        if (sec === 'cfop') return link('#/3x3/cfop', currentRoute === '3x3/cfop' || cfop.some(k => currentRoute === '3x3/' + k), ic, t);
        const k = curPz.id === '3x3' && sec === 'learn' ? 'learn' : setKeyOf(curPz, sec);
        return link(`#/${curPz.id}/${sec}`, currentRoute === curPz.id + '/' + sec, ic, t, SHORT[sec], k === 'learn' || (SETS[k] && SETS[k].length) ? k : null);
      }).join('') + link('#/settings',currentRoute==='settings','','Cài đặt','Cài đặt');
    if (side) side.scrollTop = sy;
    const tabs=$('#tabs');
    const primary=curPz.id==='3x3'?['home','timer','smart','practice']:['home','timer','intro','centers'];
    const on=tabs.querySelector('a.on');
    if(on){
      on.setAttribute('aria-current','page');
      const page=on.hash.split('/').at(-1);
      if(!primary.includes(page))primary[3]=page;
    }
    for(const a of tabs.querySelectorAll('a'))a.classList.toggle('quick',primary.includes(a.hash.split('/').at(-1)));
    const more=el('<button class="more-nav" aria-expanded="false"><svg width="21" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="20" cy="12" r="2"/></svg><span>Thêm</span></button>');
    tabs.append(more);
    function expand(open){
      tabs.classList.toggle('expanded',open);
      more.setAttribute('aria-expanded',String(open));
      more.lastChild.textContent=open?'Thu gọn':'Thêm';
    }
    expand(false);
    more.onclick=()=>expand(!tabs.classList.contains('expanded'));
    tabs.onclick=e=>{if(e.target.closest('a'))expand(false);};
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#tabs'))$('#tabs.expanded .more-nav')?.click();
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')$('#tabs.expanded .more-nav')?.click();
  });

  function route() {
    closeModal();
    cleanupPage();
    if (stopHero) { stopHero(); stopHero = null; }
    if (timerW) { timerW.destroy(); timerW = null; }
    const [path, qs] = (location.hash.replace(/^#\/?/, '') || 'home').split('?'); routeQuery = qs;
    let [a, b] = path.split('/'), pz = PUZZLES.find(p => p.id === a), sec = b;
    if (!pz) { // đường dẫn cũ: #/f2l, #/learn… thuộc 3×3; #/b4, #/b5 là 4×4, 5×5
      const old = { b4: '4x4', b5: '5x5' }[a];
      if (old) { pz = PUZZLES.find(p => p.id === old); sec = 'intro'; }
      else if (PUZZLES[0].sections.some(x => x[0] === a)) { pz = PUZZLES[0]; sec = a; }
    }
    if (pz && !pz.sections.some(x => x[0] === sec)) sec = pz.sections[0][0];
    if (!pz) { currentRoute = ['timer','print','settings'].includes(a) ? a : 'home'; }
    else {
      curPz = pz; lastSec[pz.id] = sec; currentRoute = pz.id + '/' + sec;
      try { localStorage.setItem('rubik-puzzle', pz.id); } catch (e) { /* bỏ qua */ }
    }
    view.dataset.page=currentRoute.split('/').at(-1);
    updateNav();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if(currentRoute==='settings')return renderSettings();
    if (!pz) return currentRoute === 'timer' ? renderTimer() : currentRoute === 'print' ? window.PrintPage.render(view, routeQuery) : renderHome();
    if (pz.id === '3x3' && PAGES_3[sec]) return PAGES_3[sec]();
    renderSet(setKeyOf(pz, sec));
  }
  window.addEventListener('hashchange', route);
  // dữ liệu dùng chung cho trang In / Xuất PDF (js/print.js)
  window.RA = { SETS, SPECIAL, META, PUZZLES, GROUP_DESC, SPECIAL_DESC, SPECIAL_G, setKeyOf, pins, learned, esc, NICK };

  /* ---------- Trang chủ ---------- */
  function glyph(name){
    const paths={
      settings:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4h4v4H8ZM13 10h4v4h-4ZM6 16h4v4H6Z',
      home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
      timer:'M9 2h6m-3 0v3m6 2 2-2M12 9v5l3 1M4 13a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
      print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6ZM17 11h1',
      learn:'M2 9 12 4l10 5-10 5ZM6 11v6q6 5 12 0v-6m4-2v7',
      notation:'M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
      cfop:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
      roux:'M3 4h7v16H3Zm11 0h7v7h-7Zm0 11h7v5h-7Z',
      smart:'M2 12h4l4-9 4 18 4-9h4',
      practice:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 12l9-9m-4 0v4h4',
      exam:'M9 4H5v17h14V4h-4M9 2h6v5H9Zm0 12 2 2 5-5',
      arrow:'M4 12h16m-6-6 6 6-6 6',
      cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10'
    };
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.cube}"/></svg>`;
  }
  function coverCube(){
    const colors=['#ffdb59','#47e7c1','#488bff','#ff697c','#f4f7ff','#ff9148'];
    function face(transform,pattern){
      return `<g transform="${transform}"><rect width="120" height="120" fill="#15193b" rx="6"/>${[...pattern].map((n,i)=>`<g transform="translate(${i%3*40+2} ${Math.floor(i/3)*40+2})"><rect width="36" height="36" rx="6" fill="${colors[n]}"/><rect width="36" height="36" rx="6" fill="url(#shine)"/></g>`).join('')}</g>`;
    }
    return `<svg class="cover-art" viewBox="0 0 380 260" aria-hidden="true">
      <defs><linearGradient id="shine" x2="0" y2="1"><stop stop-color="white" stop-opacity=".26"/><stop offset="1" stop-color="#141247" stop-opacity=".11"/></linearGradient></defs>
      <g fill="none" stroke="#fff" opacity=".23" transform="rotate(-28 190 130)"><ellipse cx="190" cy="130" rx="190" ry="80"/><ellipse cx="190" cy="130" rx="213" ry="103"/></g>
      <g transform="rotate(10 190 130)">
      ${face('matrix(.82 .43 0 .95 91.6 78)','311114115')}
      ${face('matrix(.82 -.43 0 .95 190 129.6)','224222032')}
      ${face('matrix(.82 .43 -.82 .43 190 26.4)','000200040')}</g>
      <path fill="#c5fff4" d="M65 43q1 14 14 15-13 1-14 15-1-14-14-15 13-1 14-15M304 160q1 19 19 20-18 1-19 20-1-19-19-20 18-1 19-20"/><circle cx="326" cy="51" r="5" fill="#ffde73"/></svg>`;
  }
  function dashboard(){
    const big=curPz.id!=='3x3';
    const groups=big?['centers','edges','pll']:['f2l','oll','pll'];
    return `<section class="cover">${coverCube()}<div><div class="overline">RUBIK ACADEMY</div>
      <h1>Luyện xoay ${curPz.name}</h1>
      <div class="launch"><a href="${big?'#/'+curPz.id+'/intro':'#/3x3/practice'}">${big?'Học phương pháp':'Luyện tập'} ${glyph('arrow')}</a><a href="#/3x3/smart">${glyph('smart')} Smart Cube</a></div>
    </div></section><div class="tracks">${groups.map((g,i)=>{
      const key=setKeyOf(curPz,g),p=progress(key);
      return `<a href="#/${curPz.id}/${g}" style="--tone:${['#64ebcc','#ffd270','#b7a0ff'][i]}"><span class="dial" style="--fill:${p.pct}%">${p.pct}<small>%</small></span><span><b>${curPz.sections.find(s=>s[0]===g)[1]}</b><small>${p.n} / ${p.total} đã học</small></span>${glyph('arrow')}</a>`;
    }).join('')}</div>`;
  }
  const defaults={theme:'navy',accent:'mint',size:'normal',motion:true,preview:true,tracks:true};
  const palettes={navy:'Xanh đêm',plum:'Tím mận',black:'Đen OLED'};
  const accents={mint:['Bạc hà','#64ebcc'],sky:['Xanh trời','#82c8ff'],lilac:['Tím','#c3a6ff'],peach:['Đào','#ffa78e'],gold:['Vàng','#ffda70']};
  const sizes={normal:'Tiêu chuẩn',large:'Lớn'};
  const prefs={...defaults},prefKey='rubik-appearance-v1';
  try{
    const saved=JSON.parse(localStorage.getItem(prefKey)||'{}');
    for(const [k,options] of Object.entries({theme:palettes,accent:accents,size:sizes}))
      if(typeof saved[k]==='string'&&Object.hasOwn(options,saved[k]))prefs[k]=saved[k];
    for(const k of ['motion','preview','tracks'])if(typeof saved[k]==='boolean')prefs[k]=saved[k];
  }catch{}
  function applyAppearance(){
    const root=document.documentElement;
    for(const k of Object.keys(defaults))root.dataset[k]=prefs[k];
    root.style.setProperty('--accent',accents[prefs.accent][1]);
    document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--bg').trim();
  }
  function renderSettings(){
    const radio=(key,val,label,art='')=>`<label><input type="radio" name="${key}" value="${val}" ${prefs[key]===val?'checked':''}><span>${art}${label}</span></label>`;
    const toggle=(key,label)=>`<label class="pref-switch">${label}<input type="checkbox" name="${key}" ${prefs[key]?'checked':''}></label>`;
    view.innerHTML=`<section class="preferences"><h1>Cài đặt giao diện</h1>
      <p class="lead" role="status" id="pref-status">Thay đổi được áp dụng ngay và lưu trên thiết bị này.</p>
      <div class="box"><fieldset><legend>Chủ đề</legend><div class="choices themes">
      ${Object.entries(palettes).map(([k,v])=>radio('theme',k,v,`<i class="mini ${k}"><i></i></i>`)).join('')}</div></fieldset>
      <fieldset><legend>Màu nhấn</legend><div class="choices tones">
      ${Object.entries(accents).map(([k,[label,color]])=>radio('accent',k,label,`<i style="background:${color}"></i>`)).join('')}</div></fieldset>
      <fieldset><legend>Cỡ chữ nội dung</legend><div class="choices">
      ${Object.entries(sizes).map(([k,v])=>radio('size',k,v)).join('')}</div></fieldset></div>
      <h2>Hiển thị</h2><div class="box">
      ${toggle('tracks','Tiến độ học trên trang chủ')}
      ${toggle('preview','Hình khối xáo trộn cạnh đồng hồ')}
      ${toggle('motion','Hiệu ứng chuyển động của giao diện')}</div>
      <div class="pref-actions"><button class="btn" id="pref-reset">Khôi phục giao diện mặc định</button><a href="#/home" class="btn pri">Về trang chủ</a></div>
    </section>`;
    function save(){
      applyAppearance();
      try{localStorage.setItem(prefKey,JSON.stringify(prefs));$('#pref-status').textContent='Đã lưu trên thiết bị này.';}
      catch{$('#pref-status').textContent='Không lưu được trên thiết bị này. Thay đổi chỉ áp dụng trong phiên hiện tại.';}
    }
    $('.preferences').onchange=({target:t})=>{
      if(!Object.hasOwn(defaults,t.name))return;
      prefs[t.name]=t.type==='checkbox'?t.checked:t.value;
      save();
    };
    $('#pref-reset').onclick=()=>{Object.assign(prefs,defaults);renderSettings();save();};
  }

  function renderHome() {
    view.innerHTML = dashboard() + '<section class="home-timer" id="timerw"></section><section class="pins home-pins" id="pins"></section>';
    timerW = window.Timer.mount($('#timerw'));
    drawPins();
  }
  function renderTimer() {
    view.innerHTML = '<section id="timerw"></section>';
    timerW = window.Timer.mount($('#timerw'), { full: true });
  }

  // tìm mục theo key trong mọi bộ công thức (O(1) qua ITEM_MAP)
  function findItem(key) { return ITEM_MAP.get(key) || null; }
  const variantOf = (it, vi) => vi && it.variants && it.variants[vi - 1] ? Object.assign({}, it, it.variants[vi - 1], { base: it, vi }) : it;
  function drawPins() {
    const box = $('#pins'); if (!box) return;
    const rows = pins.map(p => ({ p, f: findItem(p.key) })).filter(r => r.f);
    box.innerHTML = '<h1 class="pins-h">📌 Công thức của tôi <span class="pins-n">' + rows.length + '</span></h1>' + (rows.length ? '<div class="pin-grid"></div>' :
      `<div class="box pin-empty"><b>Chưa có công thức nào được ghim.</b><br>Mở một trường hợp bất kỳ, chọn cách giải bạn hay dùng rồi bấm <b>📌 Ghim ra màn hình chính</b>. Bạn có thể đặt tên riêng và ghi chú cho từng công thức.
        <div class="pin-links"><a class="btn" href="#/f2l">🧩 F2L</a><a class="btn" href="#/oll">🟨 OLL</a><a class="btn" href="#/pll">🔄 PLL</a><a class="btn" href="#/learn">🎓 Học từ đầu</a></div></div>`);
    const grid = box.querySelector('.pin-grid'); if (!grid) return;
    rows.forEach(({ p, f }, i) => {
      const it = f.it, v = variantOf(it, p.vi), orig = (it.N ? it.N + '×' + it.N + ' · ' : '') + it.title + (p.vi ? ' · cách ' + (p.vi + 1) : '');
      const c = el(`<article class="card pin-card" style="--gc:${it.gc}">
        <div class="thumb">${thumbHTML(it)}</div>
        <div class="t"><b class="pin-name">${esc(p.name || orig)}</b><span class="pin-tools"><button class="pin-mv" data-m="-1" title="Lên trước" ${i ? '' : 'disabled'}>‹</button><button class="pin-mv" data-m="1" title="Xuống sau" ${i < rows.length - 1 ? '' : 'disabled'}>›</button><button class="pin-ed" title="Đặt tên / ghi chú">✎</button><button class="pin-x" title="Bỏ ghim">✕</button></span></div>
        ${p.name ? '<div class="pin-orig">' + esc(orig) + '</div>' : ''}
        <div class="alg pin-alg">${v.pre ? '<span class="auf" title="Xoay U trước (AUF)">' + esc(v.pre) + '</span> ' : ''}${esc(v.alg || '')}${v.post ? ' <span class="auf" title="Xoay U sau (AUF)">' + esc(v.post) + '</span>' : ''}</div>
        ${p.note ? '<div class="pin-note">' + esc(p.note) + '</div>' : ''}
        <form class="pin-form hidden">
          <label>Tên của bạn<input name="name" maxlength="60" placeholder="${esc(orig)}" value="${esc(p.name || '')}"></label>
          <label>Ghi chú<textarea name="note" rows="3" maxlength="300" placeholder="vd: dùng khi thấy đèn pha bên trái...">${esc(p.note || '')}</textarea></label>
          <div class="ctrls"><button class="btn pri" type="submit">Lưu</button><button class="btn" type="button" data-cancel>Huỷ</button></div>
        </form></article>`);
      grid.appendChild(c); fillThumb(c, it);
      const form = c.querySelector('.pin-form');
      form.onsubmit = e => { e.preventDefault(); p.name = form.querySelector('[name=name]').value.trim(); p.note = form.querySelector('[name=note]').value.trim(); savePins(); drawPins(); };
      c.onclick = e => {
        if (e.target.closest('.pin-form')) { if (e.target.closest('[data-cancel]')) drawPins(); return; }
        const idx = pins.indexOf(p);
        if (e.target.closest('.pin-x')) { if (confirm('Bỏ ghim "' + (p.name || orig) + '"?')) { pins.splice(idx, 1); savePins(); drawPins(); } return; }
        if (e.target.closest('.pin-ed')) { c.classList.add('editing'); form.classList.remove('hidden'); form.querySelector('[name=name]').focus(); return; }
        const mv = e.target.closest('.pin-mv');
        if (mv) { const j = idx + +mv.dataset.m; if (j >= 0 && j < pins.length) { [pins[idx], pins[j]] = [pins[j], pins[idx]]; savePins(); drawPins(); } return; }
        openDetail(v, f.list, () => drawPins());
      };
    });
  }

  /* ---------- Học từ đầu ---------- */
  function renderLearn() {
    const cur = Math.max(1, Math.min(LESSONS.length, parseInt(routeQuery, 10) || 1));
    const L = LESSONS[cur - 1];
    const doneN = LESSONS.filter(l => learned.has(l.key)).length;
    view.innerHTML = `
      <div class="sec-h"><div><h1>🎓 Học từ đầu</h1><p class="lead" style="margin:0">Từ lúc chưa biết gì đến khi tự giải xong khối 3×3 — 10 bài ngắn, có hình và hoạt hình.</p></div><span class="pill">Đã học ${doneN}/${LESSONS.length}</span></div>
      <div class="learn">
        <nav class="lessons">${LESSONS.map(l => `<a href="#/learn?${l.id}" class="${l.id === cur ? 'on' : ''} ${learned.has(l.key) ? 'done' : ''}"><span class="num">${learned.has(l.key) ? '✓' : l.id}</span><span><b>${esc(l.title)}</b><small>${esc(l.time)}</small></span></a>`).join('')}</nav>
        <article class="lesson">
          <div class="lhead"><span class="big-ic">${L.icon}</span><div><small>Bài ${L.id}/${LESSONS.length} · ${esc(L.time)}</small><h2 style="margin:0">${esc(L.title)}</h2></div></div>
          <div class="goal">🎯 <b>Mục tiêu:</b> ${esc(L.goal)}</div>
          ${L.special === 'anatomy' ? `<div class="anat"><div class="stage"><canvas id="acv"></canvas><div class="ctrls" id="amodes">
              <button class="btn pri" data-m="all">Tất cả</button><button class="btn" data-m="center">6 tâm</button><button class="btn" data-m="edge">12 cạnh</button><button class="btn" data-m="corner">8 góc</button></div>
              <div class="legend" id="adesc" style="text-align:center;max-width:340px"></div></div></div>` : ''}
          <div class="ltext">${L.html}</div>
          ${L.link ? `<p><a class="btn pri" style="text-decoration:none" href="${L.link[0]}">${esc(L.link[1])} →</a></p>` : ''}
          ${L.demos.length ? `<h3>Xem trực tiếp <small style="color:var(--muted);font-weight:400">— bấm để mở khối 3D và chạy từng bước</small></h3><div class="grid demos" id="demos"></div>` : ''}
          ${(window.SpecialData.basic[L.id] || []).length ? `<h3 class="sp-h">⚠️ Trường hợp đặc biệt <small style="color:var(--muted);font-weight:400">— những lúc bị "kẹt", cách xử lý</small></h3><div class="grid demos" id="spdemos"></div>` : ''}
          ${L.tips && L.tips.length ? `<div class="note">💡 ${L.tips.map(esc).join('<br>💡 ')}</div>` : ''}
          <div class="lnav">
            <button class="btn" ${cur === 1 ? 'disabled' : ''} data-go="${cur - 1}">‹ Bài trước</button>
            <button class="btn ${learned.has(L.key) ? 'ok' : ''}" id="ldone">${learned.has(L.key) ? '✓ Đã học xong bài này' : 'Đánh dấu đã học xong'}</button>
            <button class="btn pri" ${cur === LESSONS.length ? 'disabled' : ''} data-go="${cur + 1}">Bài tiếp theo ›</button>
          </div>
        </article>
      </div>`;
    // minh hoạ cấu tạo khối
    if (L.special === 'anatomy') {
      const P = regPlayer(new R.Player($('#acv'), { size: 340 }));
      P.load(C.solved(), '');
      const DESC = {
        all: '26 mảnh: 6 tâm + 12 cạnh + 8 góc. Bấm để xem từng loại.',
        center: '6 tâm — 1 màu, KHÔNG đổi chỗ. Tâm chính là màu của mặt.',
        edge: '12 cạnh — 2 màu, nằm giữa hai tâm.',
        corner: '8 góc — 3 màu, nằm ở các đỉnh khối.'
      };
      const set = m => {
        P.colorFn = m === 'all' ? undefined : s => {
          const n = Math.abs(s.home[0]) + Math.abs(s.home[1]) + Math.abs(s.home[2]);
          return ({ center: 1, edge: 2, corner: 3 }[m] === n) ? C.FACE_COLORS[s.c] : '#3a3f4d';
        };
        P.draw(); $('#adesc').textContent = DESC[m];
        $('#amodes').querySelectorAll('button').forEach(b => b.classList.toggle('pri', b.dataset.m === m));
      };
      $('#amodes').onclick = e => { const b = e.target.closest('button'); if (b) set(b.dataset.m); };
      set('all');
    }
    // các ví dụ
    const items = L.demos.map((d, i) => {
      const state = d.scramble !== undefined ? C.applyAlg(C.solved(), d.scramble) : C.caseState(d.alg);
      return { key: `demo-${L.id}-${i}`, kind: 'basic', title: d.title, alg: d.alg, play: d.alg, state, setup: d.scramble, desc: d.note, tags: [`Bài ${L.id}`], star: false, group: L.title, gc: '#ffd500' };
    });
    const spItems = (window.SpecialData.basic[L.id] || []).map((d, i) => ({
      key: `spdemo-${L.id}-${i}`, kind: 'basic', title: d.title, alg: d.alg, play: d.alg,
      state: C.caseState(d.startFrom || d.alg), setup: d.startFrom ? C.invertAlg(d.startFrom) : undefined,
      desc: d.note, tags: [`Bài ${L.id}`, 'Đặc biệt'], star: false, group: L.title, gc: '#ff5d8f'
    }));
    const fillDemos = (grid, list) => grid && list.forEach(it => {
      const c = el(`<article class="card" style="--gc:${it.gc}"><div class="thumb"><canvas></canvas></div><div class="t"><b>${esc(it.title)}</b></div><div class="alg" style="color:var(--text)">${esc(it.alg.length > 70 ? it.alg.slice(0, 70) + '…' : it.alg)}</div></article>`);
      grid.appendChild(c); R.renderCubeThumb(c.querySelector('canvas'), it.state, 170, 150);
      c.onclick = () => openDetail(it, list);
    });
    fillDemos($('#demos'), items);
    fillDemos($('#spdemos'), spItems);
    view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = '#/learn?' + b.dataset.go; });
    $('#ldone').onclick = () => { toggleLearned(L.key); renderLearn(); };
  }

  /* ---------- Kiểm tra ---------- */
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (arr, n) => shuffle(arr).slice(0, n);
  const uniq = a => [...new Set(a)];
  // [câu hỏi, đáp án đúng, [đáp án sai], giải thích]
  const BASIC_QS = [
    ['Khối Rubik 3×3 có bao nhiêu mảnh cạnh?', '12', ['8', '6', '24'], 'Cạnh là mảnh 2 màu, nằm giữa 2 tâm: có 12 cạnh.'],
    ['Khối Rubik 3×3 có bao nhiêu mảnh góc?', '8', ['12', '6', '4'], 'Góc là mảnh 3 màu ở các đỉnh khối: có 8 góc.'],
    ['Loại mảnh nào KHÔNG bao giờ đổi chỗ so với nhau?', 'Tâm', ['Góc', 'Cạnh', 'Cả góc và cạnh'], '6 tâm luôn giữ nguyên vị trí tương đối — tâm quyết định màu của mặt.'],
    ['Theo sơ đồ màu chuẩn, màu nào đối diện màu trắng?', 'Vàng', ['Xanh lá', 'Đỏ', 'Cam'], 'Trắng ↔ vàng, xanh lá ↔ xanh dương, đỏ ↔ cam.'],
    ['Theo sơ đồ màu chuẩn, màu nào đối diện xanh lá?', 'Xanh dương', ['Vàng', 'Đỏ', 'Trắng'], 'Xanh lá ↔ xanh dương.'],
    ['Theo sơ đồ màu chuẩn, màu nào đối diện màu đỏ?', 'Cam', ['Vàng', 'Xanh dương', 'Trắng'], 'Đỏ ↔ cam.'],
    ["Ký hiệu R' nghĩa là gì?", 'Xoay mặt phải ngược chiều kim đồng hồ', ['Xoay mặt phải theo chiều kim đồng hồ', 'Xoay mặt phải 180°', 'Xoay 2 lớp bên phải'], "Dấu nháy ' = ngược chiều kim đồng hồ (khi nhìn thẳng vào mặt đó)."],
    ['Ký hiệu U2 nghĩa là gì?', 'Xoay mặt trên 180°', ['Xoay mặt dưới 180°', 'Xoay 2 lớp trên', 'Xoay cả khối theo hướng U'], 'Số 2 = quay 180° (hướng nào cũng như nhau).'],
    ['Chữ thường r nghĩa là gì?', 'Xoay cùng lúc 2 lớp bên phải', ['Xoay mặt phải ngược chiều', 'Xoay cả khối theo hướng R', 'Xoay lớp giữa'], 'Chữ thường = xoay 2 lớp (mặt đó + lớp giữa kế bên).'],
    ['Ký hiệu y nghĩa là gì?', 'Xoay cả khối theo hướng của U', ['Xoay mặt dưới', 'Xoay lớp giữa ngang', 'Xoay 2 lớp trên'], 'x, y, z là xoay cả khối (y theo hướng U).'],
    ['Bước đầu tiên của CFOP (và phương pháp từng tầng) là gì?', 'Làm chữ thập trắng (Cross)', ['Làm mặt vàng', 'Ghép cặp F2L', 'Hoán vị góc tầng cuối'], 'C trong CFOP là Cross — chữ thập.'],
    ['F2L là viết tắt của gì?', 'First Two Layers — giải 2 tầng đầu', ['Final Two Layers — 2 tầng cuối', 'First To Last', 'Face To Left'], 'F2L giải cùng lúc 2 tầng đầu bằng cách ghép cặp góc + cạnh.'],
    ['Mục đích của OLL là gì?', 'Làm toàn bộ mặt trên cùng màu', ['Hoán vị các mảnh tầng trên', 'Giải tầng giữa', 'Làm chữ thập trắng'], 'OLL = Orient Last Layer: định hướng để mặt trên cùng màu.'],
    ['Mục đích của PLL là gì?', 'Hoán vị các mảnh tầng cuối vào đúng chỗ', ['Làm mặt trên cùng màu', 'Ghép cặp góc-cạnh', 'Làm chữ thập trắng'], 'PLL = Permute Last Layer: đổi chỗ các mảnh tầng cuối.'],
    ['Có tất cả bao nhiêu trường hợp OLL?', '57', ['21', '41', '78'], 'OLL có 57 trường hợp (không tính trường hợp đã xong).'],
    ['Có tất cả bao nhiêu trường hợp PLL?', '21', ['57', '41', '13'], 'PLL có 21 trường hợp.'],
    ['Có tất cả bao nhiêu trường hợp F2L cơ bản (cho 1 rãnh)?', '41', ['21', '57', '24'], 'F2L có 41 trường hợp cho một rãnh.'],
    ["Ở bước góc trắng, ô trắng của góc hướng LÊN TRÊN thì lặp R U R' U' mấy lần?", '3 lần', ['1 lần', '5 lần', '2 lần'], 'Hướng sang phải: 1 lần · lên trên: 3 lần · ra trước: 5 lần.'],
    ["Ở bước góc trắng, ô trắng hướng RA TRƯỚC thì lặp R U R' U' mấy lần?", '5 lần', ['1 lần', '3 lần', '4 lần'], 'Hướng sang phải: 1 lần · lên trên: 3 lần · ra trước: 5 lần.'],
    ['Công thức làm chữ thập vàng (bước 4) là gì?', "F R U R' U' F'", ["R U R' U R U2 R'", "R U R' U'", "R' F R' B2 R F' R' B2 R2"], "F R U R' U' F' biến chấm → chữ L → đường thẳng → chữ thập."],
    ['Công thức Sune là gì?', "R U R' U R U2 R'", ["R U2 R' U' R U' R'", "F R U R' U' F'", "R U' R U R U R U' R' U' R2"], "Sune: R U R' U R U2 R' (ngược lại là Anti-Sune)."],
    ['"Đèn pha" (headlights) khi nhận dạng PLL là gì?', 'Hai góc cạnh nhau cùng màu trên một mặt bên', ['Hai cạnh đối diện cùng màu', 'Mặt trên toàn màu vàng', 'Một góc bị xoắn'], 'Đèn pha = 2 sticker góc cùng màu ở cùng một mặt bên.'],
    ['AUF là gì?', 'Xoay mặt trên (U) để căn chỉnh', ['Một công thức OLL', 'Xoay cả khối', 'Một kiểu ghép cặp F2L'], 'AUF = Adjust U Face: xoay U trước hoặc sau công thức để khớp.'],
    ['Trong F2L, cặp cần ghép gồm những mảnh nào?', '1 góc và 1 cạnh', ['2 cạnh', '2 góc', '1 tâm và 1 cạnh'], 'Mỗi rãnh F2L = 1 góc trắng + 1 cạnh tầng giữa.']
  ];
  const MOVE_POOL = ['R', "R'", 'R2', 'L', "L'", 'U', "U'", 'U2', 'D', "D'", 'F', "F'", 'F2', 'B', "B'", 'M', "M'", 'r', "r'", 'x', 'y', "y'"];
  function genBasic(n) {
    return sample(BASIC_QS, n).map(([q, a, w, ex]) => ({ prompt: q, vis: { type: 'icon', icon: '🧠' }, options: shuffle([a, ...w]), answer: a, explain: ex }));
  }
  function genNotation(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const m = MOVE_POOL[Math.floor(Math.random() * MOVE_POOL.length)];
      const f = m[0], suf = m.slice(1);
      const near = [f, f + "'", f + '2'].filter(x => x !== m);
      const other = shuffle(MOVE_POOL.filter(x => x[0] !== f && x.slice(1) === suf));
      const opts = uniq([m, ...shuffle(near).slice(0, 2), ...other]).slice(0, 4);
      const note = (NOTES.find(x => x[0] === m) || [m, ''])[1];
      out.push({ prompt: 'Khối vừa xoay theo nước đi nào?', vis: { type: 'move', alg: m }, options: shuffle(opts), answer: m, mono: true, explain: `${m}: ${note || 'xem trang Ký hiệu'}` });
    }
    return out;
  }
  const visOf = it => it.kind === 'f2l' ? { type: 'f2l', state: it.state } : { type: 'svg', html: R.topViewSVG(it.state, it.kind) };
  const sameGroupFirst = (it, list, key) => uniq([...shuffle(list.filter(x => x !== it && x.group === it.group)), ...shuffle(list.filter(x => x !== it))].map(key)).filter(k => k !== key(it));
  function genName(kind, n) {
    const list = SETS[kind];
    return sample(list, n).map(it => ({
      prompt: kind === 'pll' ? 'Đây là PLL nào?' : 'Đây là OLL số mấy?',
      vis: visOf(it), options: shuffle([it.title, ...sameGroupFirst(it, list, x => x.title).slice(0, 3)]), answer: it.title, item: it,
      explain: kind === 'pll' ? `${it.title}: ${it.info.text}` : `${it.title}: hình ${it.tags.join(', ')} — ${it.info.edges}/4 cạnh và ${it.info.corners}/4 góc đã vàng.`
    }));
  }
  function genF2LGroup(n) {
    const groups = F2L_GROUPS.map(g => g[0]);
    return sample(SETS.f2l, n).map(it => ({
      prompt: 'Tình huống F2L này thuộc nhóm nào?', vis: visOf(it),
      options: shuffle([it.group, ...sample(groups.filter(g => g !== it.group), 3)]), answer: it.group, item: it,
      explain: `${it.title} — ${it.group}: ${GROUP_DESC[it.group]}`
    }));
  }
  function genAlg(n) {
    const all = [...SETS.f2l, ...SETS.oll, ...SETS.pll];
    return sample(all, n).map(it => ({
      prompt: 'Công thức nào giải đúng tình huống này?' + (it.kind === 'pll' ? ' (bỏ qua bước xoay U)' : ''),
      vis: visOf(it), options: shuffle([it.alg, ...sameGroupFirst(it, SETS[it.kind], x => x.alg).slice(0, 3)]), answer: it.alg, mono: true, item: it,
      explain: `${it.title}: ${it.alg}`
    }));
  }
  const TESTS = [
    { id: 'basic', icon: '🧠', name: 'Kiến thức cơ bản', desc: 'Cấu tạo khối, màu sắc, ký hiệu, các bước CFOP.', n: 10, gen: () => genBasic(10) },
    { id: 'notation', icon: '🔤', name: 'Đọc ký hiệu', desc: 'Xem khối xoay rồi chọn đúng ký hiệu nước đi.', n: 10, gen: () => genNotation(10) },
    { id: 'pll', icon: '🔄', name: 'Nhận dạng PLL', desc: 'Nhìn sơ đồ tầng cuối, đoán tên PLL.', n: 10, gen: () => genName('pll', 10) },
    { id: 'oll', icon: '🟨', name: 'Nhận dạng OLL', desc: 'Nhìn hình mặt vàng, đoán số OLL (đáp án nhiễu cùng nhóm hình).', n: 10, gen: () => genName('oll', 10) },
    { id: 'f2l', icon: '🧩', name: 'Phân loại F2L', desc: 'Nhìn vị trí cặp góc-cạnh, chọn đúng nhóm F2L.', n: 10, gen: () => genF2LGroup(10) },
    { id: 'alg', icon: '⚙️', name: 'Chọn đúng công thức', desc: 'Tình huống F2L/OLL/PLL ngẫu nhiên — công thức nào đúng?', n: 10, gen: () => genAlg(10) },
    { id: 'mix', icon: '🏆', name: 'Bài tổng hợp', desc: '20 câu trộn tất cả các dạng — bài kiểm tra cuối khoá.', n: 20, gen: () => shuffle([...genBasic(4), ...genNotation(4), ...genName('pll', 3), ...genName('oll', 3), ...genF2LGroup(3), ...genAlg(3)]) }
  ];
  const loadBest = () => { try { return JSON.parse(localStorage.getItem('rubik-exam-best') || '{}'); } catch (e) { return {}; } };
  const saveBest = b => { try { localStorage.setItem('rubik-exam-best', JSON.stringify(b)); } catch (e) { /* bỏ qua */ } };
  const fmtTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function renderExam() {
    const best = loadBest();
    view.innerHTML = `
      <h1>Kiểm tra</h1>
      <p class="lead">Tự kiểm tra xem mình đã nắm chắc tới đâu. Câu hỏi được tạo ngẫu nhiên mỗi lần làm, chấm điểm ngay, cuối bài có phần xem lại các câu sai. Phím tắt: <kbd>1</kbd>–<kbd>4</kbd> chọn đáp án, <kbd>Enter</kbd> sang câu tiếp.</p>
      <div class="tests">${TESTS.map(t => `
        <button class="test" data-t="${t.id}">
          <span class="ticon">${t.icon}</span>
          <b>${esc(t.name)}</b><small>${esc(t.desc)}</small>
          <span class="tmeta"><span>${t.n} câu</span>${best[t.id] !== undefined ? `<span class="best ${best[t.id] >= 80 ? 'good' : ''}">Cao nhất: ${best[t.id]}%</span>` : '<span class="best">Chưa làm</span>'}</span>
        </button>`).join('')}</div>`;
    view.querySelector('.tests').onclick = e => { const b = e.target.closest('.test'); if (b) runTest(TESTS.find(t => t.id === b.dataset.t)); };
  }

  function runTest(test) {
    const S = { qs: test.gen(), i: 0, score: 0, wrong: [], t0: Date.now(), answered: false, player: null };
    let timer = setInterval(() => { const el2 = $('#etime'); if (el2) el2.textContent = fmtTime(Math.round((Date.now() - S.t0) / 1000)); }, 1000);
    const onKey = e => {
      if (!modal.classList.contains('hidden') || e.target.tagName === 'INPUT') return;
      if (/^[1-4]$/.test(e.key) && !S.answered) { const b = view.querySelectorAll('.opt2')[+e.key - 1]; b && b.click(); }
      else if (e.key === 'Enter' && S.answered) { const n = $('#enext'); n && n.click(); }
    };
    document.addEventListener('keydown', onKey);
    stopHero = () => { clearInterval(timer); document.removeEventListener('keydown', onKey); if (S.player) { S.player.destroy(); S.player = null; } };

    function visual(v, box, small) {
      if (v.type === 'svg') box.innerHTML = v.html;
      else if (v.type === 'icon') box.innerHTML = `<div class="qicon">${v.icon}</div>`;
      else if (v.type === 'f2l') {
        box.innerHTML = `<canvas></canvas><div class="mini">${R.topViewSVG(v.state, 'f2l')}</div>`;
        R.renderF2LThumb(box.querySelector('canvas'), v.state, small ? 120 : 300, small ? 100 : 250);
      } else if (v.type === 'move') {
        if (small) { box.innerHTML = `<div class="qicon mono">${esc(v.alg)}</div>`; return; }
        box.innerHTML = '<canvas></canvas><button class="btn" id="replay">↻ Xem lại</button>';
        const P = S.player = regPlayer(new R.Player(box.querySelector('canvas'), { size: 280 }));
        P.load(C.solved(), v.alg); P.speed = 0.7;
        setTimeout(() => P.play(), 350);
        box.querySelector('#replay').onclick = () => { P.seek(0); P.play(); };
      }
    }

    function show() {
      const q = S.qs[S.i]; S.answered = false;
      view.innerHTML = `
        <div class="etop"><button class="btn" id="equit">✕ Thoát</button><b>${test.icon} ${esc(test.name)}</b>
          <span class="pill">Câu ${S.i + 1}/${S.qs.length}</span><span class="pill">✓ ${S.score}</span><span class="pill">⏱ <span id="etime">${fmtTime(Math.round((Date.now() - S.t0) / 1000))}</span></span></div>
        <div class="bar ebar"><i style="width:${S.i / S.qs.length * 100}%"></i></div>
        <div class="equiz">
          <div class="qvis ${q.vis.type}"></div>
          <div><h2 class="qprompt">${esc(q.prompt)}</h2>
            <div class="opts2">${q.options.map((o, k) => `<button class="opt2 ${q.mono ? 'mono' : ''}" data-o="${esc(o)}"><span class="k">${k + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>
            <div id="efb"></div></div>
        </div>`;
      visual(q.vis, view.querySelector('.qvis'));
      $('#equit').onclick = () => { stopHero(); stopHero = null; renderExam(); };
      view.querySelector('.opts2').onclick = e => {
        const b = e.target.closest('.opt2'); if (!b || S.answered) return;
        S.answered = true;
        const ok = b.dataset.o === q.answer;
        if (ok) S.score++; else S.wrong.push({ q, picked: b.dataset.o });
        view.querySelectorAll('.opt2').forEach(x => { x.disabled = true; if (x.dataset.o === q.answer) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
        const last = S.i === S.qs.length - 1;
        $('#efb').innerHTML = `<div class="fb ${ok ? 'good' : 'badf'}"><b>${ok ? '✓ Chính xác!' : '✗ Chưa đúng — đáp án: ' + esc(q.answer)}</b><p>${esc(q.explain)}</p>
          <div class="ctrls" style="justify-content:flex-start">${q.item ? '<button class="btn" id="edemo">▶ Xem hoạt hình 3D</button>' : ''}<button class="btn pri" id="enext">${last ? 'Xem kết quả' : 'Câu tiếp theo →'}</button></div></div>`;
        if (q.item) $('#edemo').onclick = () => openDetail(q.item, [q.item]);
        $('#enext').onclick = () => { if (S.player) S.player.destroy(); S.player = null; S.i++; S.i < S.qs.length ? show() : finish(); };
      };
    }

    function finish() {
      clearInterval(timer);
      const n = S.qs.length, pct = Math.round(S.score / n * 100), secs = Math.round((Date.now() - S.t0) / 1000);
      const best = loadBest(), isBest = best[test.id] === undefined || pct > best[test.id];
      if (isBest) { best[test.id] = pct; saveBest(best); }
      const grade = pct >= 90 ? ['Xuất sắc! 🏆', 'var(--ok)'] : pct >= 70 ? ['Tốt lắm! 👍', 'var(--ok)'] : pct >= 50 ? ['Khá — ôn thêm chút nữa', 'var(--accent)'] : ['Cần ôn lại 📚', 'var(--bad)'];
      const wrongItems = uniq(S.wrong.filter(w => w.q.item).map(w => w.q.item));
      view.innerHTML = `
        <div class="eres">
          <div class="ring" style="--p:${pct};--c:${grade[1]}"><div><b>${pct}%</b><small>${S.score}/${n} câu</small></div></div>
          <div>
            <h1 style="margin:0">${grade[0]}</h1>
            <p class="lead" style="margin:6px 0">${test.icon} ${esc(test.name)} · thời gian ${fmtTime(secs)}${isBest ? ' · <b style="color:var(--accent)">Kỷ lục mới!</b>' : ` · cao nhất: ${best[test.id]}%`}</p>
            <div class="ctrls" style="justify-content:flex-start">
              <button class="btn pri" id="eagain">↻ Làm lại</button><button class="btn" id="eback">Chọn bài khác</button>
              ${wrongItems.length ? `<button class="btn" id="eunlearn">Bỏ "đã thuộc" ${wrongItems.length} trường hợp làm sai</button>` : ''}
            </div>
          </div>
        </div>
        ${S.wrong.length ? `<h2>Xem lại các câu sai (${S.wrong.length})</h2><div class="review"></div>` : '<div class="note">Không sai câu nào — tuyệt vời! 🎉</div>'}`;
      const rv = view.querySelector('.review');
      if (rv) S.wrong.forEach(w => {
        const row = el(`<div class="rrow"><div class="rvis"></div><div><b>${esc(w.q.prompt)}</b>
          <p><span class="tag" style="color:var(--bad)">Bạn chọn: ${esc(w.picked)}</span> <span class="tag" style="color:var(--ok)">Đáp án: ${esc(w.q.answer)}</span></p>
          <p class="legend" style="max-width:none">${esc(w.q.explain)}</p>${w.q.item ? '<button class="btn">▶ Xem hoạt hình</button>' : ''}</div></div>`);
        rv.appendChild(row); visual(w.q.vis, row.querySelector('.rvis'), true);
        const b = row.querySelector('.btn'); if (b) b.onclick = () => openDetail(w.q.item, [w.q.item]);
      });
      $('#eagain').onclick = () => { stopHero(); runTest(test); };
      $('#eback').onclick = () => { stopHero(); stopHero = null; renderExam(); };
      const un = $('#eunlearn');
      if (un) un.onclick = () => { wrongItems.forEach(it => learned.delete(it.key)); saveLearned(); un.disabled = true; un.textContent = 'Đã bỏ đánh dấu — hãy ôn lại các trường hợp này'; };
    }
    show();
  }

  /* ---------- Ký hiệu ---------- */
  const NOTES = [
    ['R', 'Mặt phải, theo chiều kim đồng hồ (nhìn thẳng vào mặt đó)'], ["R'", 'Mặt phải, ngược chiều kim đồng hồ'], ['R2', 'Mặt phải xoay 180°'],
    ['L', 'Mặt trái, theo chiều kim đồng hồ'], ["L'", 'Mặt trái, ngược chiều'],
    ['U', 'Mặt trên, theo chiều kim đồng hồ'], ["U'", 'Mặt trên, ngược chiều'], ['U2', 'Mặt trên xoay 180°'],
    ['D', 'Mặt dưới'], ["D'", 'Mặt dưới, ngược chiều'], ['F', 'Mặt trước'], ["F'", 'Mặt trước, ngược chiều'], ['B', 'Mặt sau'],
    ['M', 'Lớp giữa (cùng chiều L)'], ["M'", 'Lớp giữa, ngược chiều'], ['M2', 'Lớp giữa 180°'],
    ['E', 'Lớp giữa ngang (cùng chiều D)'], ['S', 'Lớp giữa đứng (cùng chiều F)'],
    ['r', 'Xoay 2 lớp phải (R + M\')'], ["r'", '2 lớp phải, ngược chiều'], ['l', 'Xoay 2 lớp trái'], ['u', 'Xoay 2 lớp trên'], ['f', 'Xoay 2 lớp trước'], ['d', 'Xoay 2 lớp dưới'],
    ['x', 'Xoay cả khối theo hướng R'], ["x'", 'Xoay cả khối ngược hướng R'], ['y', 'Xoay cả khối theo hướng U'], ["y'", 'Xoay cả khối ngược hướng U'], ['z', 'Xoay cả khối theo hướng F']
  ];
  function renderNotation() {
    view.innerHTML = `
      <h1>Ký hiệu xoay</h1>
      <p class="lead">Mỗi chữ cái là một mặt (R phải, L trái, U trên, D dưới, F trước, B sau). Không có dấu = quay <b>90° theo chiều kim đồng hồ</b> khi nhìn thẳng vào mặt đó; dấu nháy <code>'</code> = ngược chiều; số <code>2</code> = quay 180°. Chữ thường (r, u, f...) là xoay <b>2 lớp</b>; x, y, z xoay cả khối.</p>
      <div class="detail" style="margin-top:16px">
        <div class="stage"><canvas id="ncv"></canvas>
          <div class="ctrls"><button class="btn" id="nreplay">↻ Chạy lại</button><button class="btn" id="nsolved">Khối đã giải</button></div>
          <div class="algbox" id="nalg"></div></div>
        <div>
          <div class="box"><b>Thử công thức của bạn</b>
            <div class="toolbar" style="margin:8px 0 0"><input id="ncustom" placeholder="Ví dụ: R U R' U'" value="R U R' U'" style="flex:1"><button class="btn pri" id="nrun">Chạy</button></div>
            <div id="nerr" style="color:var(--bad);font-size:13px;min-height:18px"></div></div>
          <h2 style="margin-top:20px">Bấm ký hiệu để xem khối xoay</h2>
          <div class="notation" id="nlist">${NOTES.map(([t, d]) => `<button data-t="${t}"><b>${esc(t)}</b><span>${esc(d)}</span></button>`).join('')}</div>
        </div>
      </div>`;
    const P = notationPlayer = regPlayer(new R.Player($('#ncv'), { size: 340 }));
    const algbox = $('#nalg');
    P.onChange = () => { algbox.querySelectorAll('.mv').forEach((m, i) => { m.classList.toggle('cur', i === P.index - 1); }); };
    function run(alg, fresh = true) {
      try { C.parseAlg(alg); } catch (e) { $('#nerr').textContent = e.message; return; }
      $('#nerr').textContent = '';
      P.load(C.solved(), alg);
      algbox.innerHTML = C.tokens(alg).map((t, i) => `<span class="mv">${esc(t)}</span>`).join('');
      P.speed = 1; P.play();
    }
    $('#nlist').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      $('#nlist').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      $('#ncustom').value = b.dataset.t; run(b.dataset.t);
    });
    $('#nrun').onclick = () => run($('#ncustom').value);
    $('#ncustom').addEventListener('keydown', e => { if (e.key === 'Enter') run($('#ncustom').value); });
    $('#nreplay').onclick = () => { P.seek(0); P.play(); };
    $('#nsolved').onclick = () => { P.load(C.solved(), ''); algbox.innerHTML = ''; };
    run('R U R\' U\'');
  }

  /* ---------- Smart Cube trực tiếp (Bluetooth) ---------- */
  function gyroControls(host,P,orient){
    const sc=window.SmartCube;
    const panel=el('<div style="text-align:center;width:100%"><div class="ctrls"><label class="sc-chk"><input type="checkbox" checked> Con quay 3D</label><button class="btn sm">Căn lại góc cầm</button></div><small class="legend" role="status"></small></div>');
    const sim=host.querySelector('.sc-sim');
    host.insertBefore(panel,sim);
    const toggle=panel.querySelector('input'), btn=panel.querySelector('button'), msg=panel.querySelector('small');
    let last=0, since=performance.now(), mode=orient(), connected=sc.status.connected;
    const guide=el('<div><div class="ctrls"><button class="btn sm">Hiệu chỉnh hướng</button><button class="btn sm">Dùng mặc định</button></div><p role="status"></p><button class="btn sm pri">Ghi nhận tư thế</button></div>');
    panel.append(guide);
    const [begin,restore,capture]=guide.querySelectorAll('button'), note=guide.querySelector('p');
    const corner=el('<button class="btn sm" title="Giữ khối như hình màu rồi bấm để đặt mốc">Căn theo góc · 🟨 trên · 🟦 trái · 🟥 phải</button>');
    guide.prepend(corner);
    let applied=null;
    function anchor(q,yaw=0,pitch=0,frame=mode){
      applied=sc.gyroReference={sample:q.slice(),yaw,pitch,mode:frame};
      P.setGyroReference(applied,mode);
    }
    corner.onclick=()=>{
      step=-1;
      if(!sample||performance.now()-last>2000){
        promptPose('Chưa có tín hiệu mới. Nghiêng nhẹ khối rồi bấm lại.');
        return;
      }
      anchor(sample,135,Math.atan(1/Math.sqrt(2))*180/Math.PI,'cfop');
      promptPose('Đã căn theo góc vàng trên, xanh dương trái, đỏ phải.');
    };
    const key=()=>JSON.stringify(['gyro-v1',sc.status.name,sc.status.protocol,mode]);
    let sample=null,home=null,axes=[],step=-1;
    function readAxes(){
      P.gyroAxes=null;
      try{
        const a=JSON.parse(localStorage.getItem(key()));
        if(Array.isArray(a)&&a.every(Number.isInteger)&&a.map(Math.abs).sort().join()==='1,2,3')P.gyroAxes=a;
      }catch{}
    }
    function promptPose(error=''){
      const top=mode==='wca'?'trắng':'vàng';
      const instructions=[
        'Giữ xanh lá hướng về bạn, '+top+' ở trên. Xoay cả khối, không xoay từng tầng.',
        'Xoay cả khối 90° để mặt xanh lá hướng sang phải, giữ nguyên mặt trên.',
        'Về tư thế đầu rồi ngửa mặt xanh lá lên trên 90°.',
        'Về tư thế đầu rồi giữ xanh lá hướng về bạn, nghiêng 90° để mặt '+top+' hướng sang phải.'
      ];
      begin.textContent=step<0?'Hiệu chỉnh hướng':'Hủy';
      capture.hidden=step<0;
      capture.style.display=step<0?'none':'';
      note.textContent=step<0?error:error+' '+(step+1)+'/4 · '+instructions[step];
      note.hidden=!note.textContent;
    }
    begin.onclick=()=>{step=step<0?0:-1;axes=[];promptPose();};
    restore.onclick=()=>{
      try{localStorage.removeItem(key());}catch{}
      P.gyroAxes=null;reset();
    };
    capture.onclick=()=>{
      if(!sample||performance.now()-last>2000)return promptPose('Chưa có tín hiệu mới. Thử nghiêng nhẹ rồi giữ yên.');
      if(step===0)home=sample.slice();
      else{
        const axis=R.gyroAxis(home,sample);
        if(!axis||axes.some(n=>Math.abs(n)===Math.abs(axis)))return promptPose('Chưa đúng góc. Thử lại từ tư thế đầu.');
        axes.push(axis);
      }
      if(++step<4)return promptPose();
      P.gyroAxes=[-axes[1],axes[0],-axes[2]];
      let saved=true;
      try{localStorage.setItem(key(),JSON.stringify(P.gyroAxes));}catch{saved=false;}
      anchor(home);P.followGyro(sample,mode);
      step=-1;promptPose((saved?'Đã lưu. ':'Đã áp dụng cho phiên này. ')+'Đưa khối về tư thế đầu để kiểm tra.');
    };
    readAxes();promptPose();
    function status(){
      panel.hidden=!connected;
      const now=performance.now();
      const text=!toggle.checked?'Đã tắt · Kéo để xoay hình':last && now-last<2000?'Đang theo tay · Giữ đúng hướng rồi bấm căn lại nếu bị lệch':
        now-since<3500?'Đang chờ cảm biến · Thử nghiêng khối':'Chưa nhận tín hiệu con quay. Bạn vẫn có thể kéo để xoay hình.';
      if(text!==msg.textContent)msg.textContent=text;
      btn.disabled=!toggle.checked;
      guide.hidden=!toggle.checked;
    }
    function reset(rebase=false){
      if(rebase)sc.gyroReference=null;
      applied=null;
      since=performance.now();last=0;
      sample=null;step=-1;promptPose();
      P.onPoseReset?.();P.clearGyro();P.resetView();status();
    }
    toggle.onchange=()=>reset();
    btn.textContent='Căn xanh lá phía trước';
    btn.onclick=()=>reset(true);
    const off=sc.onGyro(q=>{
      if(!connected||!toggle.checked)return;
      const stale=performance.now()-last>2000;
      last=performance.now();
      sample=q;
      if(!sc.gyroReference)anchor(q);
      else if(!P.gyroBase||applied!==sc.gyroReference){
        applied=sc.gyroReference;
        P.setGyroReference(applied,mode);
      }
      P.followGyro(q,mode,step<0);
      if(stale)status();
    });
    const offStatus=sc.on(type=>{
      if(type!=='status'||(connected===sc.status.connected&&mode===orient()))return;
      connected=sc.status.connected;mode=orient();readAxes();reset();
    });
    status();
    const timer=setInterval(status,750);
    return {reset:()=>reset(true),destroy(){off();offStatus();clearInterval(timer);}};
  }
  let identifyCombo;
  function renderSmart() {
    const SC = window.SmartCube;
    const TRAIN_PRESETS = [
      ['Sexy Move', "R U R' U'"],
      ['Sune (OLL 27)', "R U R' U R U2 R'"],
      ['Anti-Sune (OLL 26)', "R U2 R' U' R U' R'"],
      ['PLL T', "R U R' U' R' F R2 U' R' U' R U R' F'"],
      ['PLL Jb', "R U R' F' R U R' U' R' F R2 U' R'"],
      ['PLL Ua', "R U' R U R U R U' R' U' R2"],
      ['PLL H', "R2 U2 R U2 R2 U2 R2 U2 R U2 R2"],
      ['PLL H · M', "M2 U M2 U2 M2 U M2"],
      ['Lát giữa', "M E S S' E' M'"],
    ];
    const stats=window.TurnStats;
    const N=window.MotionNotation;
    let mergeMoves = true, recentTurns = [], interpreted=true;
    let events=SC.history.map(({move,ts,cubeMs})=>({move,ts,cubeMs}));
    // trạng thái luyện công thức trực tiếp
    let trRaw = TRAIN_PRESETS[0][1], trSteps = [], trIdx = 0, trFix = [], trT0 = 0, trReps = 0, trBest = null, trLast = null;

    const mergeStream = () => stats.turns(interpreted?N.fixed(events):SC.history,mergeMoves);

    view.innerHTML = `
      <div class="sec-h"><div><h1>Smart Cube</h1><p class="lead" style="margin:0">Theo dõi từng nước xoay, nhận diện công thức và luyện theo từng bước.</p></div></div>
      <div class="sc-conn"><button class="btn pri" id="scconn">Kết nối Smart Cube</button><div class="sc-err" role="alert" id="scerr"></div></div>
      <div class="detail sc-layout">
        <div class="stage">
          <canvas id="sccv"></canvas>
          <div class="ctrls">
            <button class="btn" id="scsync" title="Đặt trạng thái khối 3D về đã giải (dùng khi khối thật đã giải)">↺ Đồng bộ đã giải</button>
            <button class="btn" id="scview">⟲ Góc nhìn mặc định</button>
            <button class="btn" id="scsolve" title="Đưa trạng thái hiện tại sang công cụ Giải khối CFOP">🛠️ Giải khối này</button>
          </div>
          <div class="sc-sim">
            <small>Mô phỏng nước xoay</small>
            <div class="sc-sim-btns">${[...'URFDLBMESrudflb'].flatMap(t=>[t,t+"'"]).map(m => `<button class="btn sm" data-mv="${m}">${m}</button>`).join('')}</div>
          </div>
        </div>
        <div class="sc-right">
          <div class="sc-kpis">
            <div class="sc-kpi"><small>Trạng thái</small><b id="scsol">—</b></div>
            <div class="sc-kpi"><small>Số nước</small><b id="scnum">0</b></div>
            <div class="sc-kpi"><small>TPS · 2 giây</small><b id="sctps">0.00 TPS</b></div>
            <div class="sc-kpi"><small>Thời gian</small><b id="sctm">0.00s</b></div>
          </div>
          <div class="box sc-logbox">
            <div class="sc-loghead">
              <b>Nhật ký xoay</b>
              <label class="sc-chk"><input type="checkbox" id="scmerge" checked> Gộp nước (R R → R2)</label>
              <label class="sc-chk"><input type="checkbox" id="scnotation" checked> Nhận dạng M, E, S và nước rộng</label>
              <button class="btn sm" id="sccopy">Sao chép</button>
              <button class="btn sm" id="scclear">Xóa</button>
            </div>
            <div class="sc-moves" id="scmoves"><span class="sc-empty">Hãy xoay Smart Cube (hoặc bấm nút xoay thử bên trái) — từng nước đi sẽ hiện ngay tại đây.</span></div>
            <div class="sc-loghead combo-head">
              <b>Nhận dạng công thức</b>
              <label>Chốt sau <select class="btn sm" id="combo-delay"><option value="800">0,8 giây</option><option value="1500" selected>1,5 giây</option><option value="3000">3 giây</option><option value="5000">5 giây</option></select></label>
              <button class="btn sm" id="combo-end" disabled>Chốt lượt</button>
            </div>
            <div class="legend" id="combo-status">Xoay một chuỗi rồi dừng để xem tên công thức.</div>
            <div id="combo-list" aria-live="polite"></div>
            <small class="legend">Vàng trên · Xanh lá trước. Bật con quay để phân biệt f, d, r, b, u, l với nước một mặt. Xoay cả khối không ghi vào nhật ký. Bỏ chọn nhận dạng để xem từng nước mặt ngoài.</small>
          </div>
          <div class="box sc-train">
            <div class="sc-loghead">
              <b>Luyện công thức</b>
              <select class="btn sm" id="trpre" aria-label="Chọn công thức luyện tập">${TRAIN_PRESETS.map(([n, a], i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select>
            </div>
            <div class="toolbar" style="margin:8px 0 6px">
              <input id="tralg" value="${esc(trRaw)}" placeholder="Ví dụ M2 U M2 hoặc x Rw S' y2" style="flex:1">
              <button class="btn sm" id="trset">Đặt</button>
              <button class="btn sm" id="trrst">↺ Làm lại</button>
            </div>
            <div class="algbox" id="trsteps"></div>
            <div class="sc-trstat" id="trstat"></div>
          </div>
        </div>
      </div>`;

    const colorFnOf = () => SC && SC.status.orient === 'wca' ? s => SC.WCA_COLORS[s.c] : undefined;
    const P = regPlayer(new R.Player($('#sccv'), { size: 350, colorFn: colorFnOf() }));
    P.load(SC ? C.clone(SC.state) : C.solved(), '');
    const gyro=gyroControls($('#sccv').parentElement,P,()=>SC.status.orient);

    const wide=N.wideDetector();
    P.onPoseReset=wide.reset;
    P.onPose=mat=>{
      if(wide.sample(mat,performance.now())&&!logFrame)
        logFrame=requestAnimationFrame(()=>{logFrame=0;updateLog();});
    };

    function updateStatus() {
      const st = SC.status;
      const btn = $('#scconn');
      btn.textContent = st.connected ? 'Ngắt kết nối' : st.connecting ? 'Đang kết nối…' : 'Kết nối Smart Cube';
      btn.classList.toggle('pri', !st.connected);
      btn.disabled = st.connecting;
      $('#scerr').textContent = st.error || st.syncWarning || '';
      P.colorFn = colorFnOf(); P.draw();
    }

    function updateSpeed() {
      const speed=stats.live(recentTurns,performance.now());
      $('#sctps').textContent=SC.status.syncWarning?'—':speed.toFixed(2)+' TPS';
    }
    function updateLog() {
      const stream=mergeStream();
      recentTurns=stream.filter(r=>!N.rotation(r.move));
      const shown = stream.map(x=>x.move);
      $('#scsol').innerHTML = SC.status.solved ? '<span style="color:var(--ok)">✓ Đã giải</span>' : '<span style="color:var(--accent)">Đang xoay</span>';
      $('#scnum').textContent = String(recentTurns.length);
      const dt = recentTurns.length>1 ? stats.elapsed(recentTurns[0],recentTurns.at(-1))/1000 : 0;
      $('#sctm').textContent = dt ? dt.toFixed(2) + 's' : '0.00s';
      updateSpeed();
      const box = $('#scmoves');
      if (!shown.length) {
        box.innerHTML = '<span class="sc-empty">Hãy xoay Smart Cube (hoặc bấm nút xoay thử bên trái) — từng nước đi sẽ hiện ngay tại đây.</span>';
      } else {
        if(box.firstElementChild?.classList.contains('sc-empty'))box.replaceChildren();
        while(box.childElementCount>shown.length)box.lastElementChild.remove();
        for(let i=0;i<shown.length;i++){
          let node=box.children[i];
          if(!node){node=document.createElement('span');box.appendChild(node);}
          if(node.textContent!==shown[i])node.textContent=shown[i];
          const cls=i===shown.length-1?'mv cur':'mv';
          if(node.className!==cls)node.className=cls;
        }
        box.scrollTop = box.scrollHeight;
      }
    }

    const comboList=$('#combo-list'),comboStatus=$('#combo-status'),comboEnd=$('#combo-end');
    const comboDelay=$('#combo-delay');
    let combo=[],comboTimer=0,comboNo=0;
    function finishCombo(){
      clearTimeout(comboTimer);
      if(!combo.length)return;
      const data=interpreted?N.fixed(combo):combo.filter(r=>!N.rotation(r.move)).map(r=>({...r,move:r.raw||r.move}));
      combo=[];comboEnd.disabled=true;comboStatus.textContent='';
      if(!data.length)return;
      const alg=stats.turns(data,mergeMoves).map(r=>r.move).join(' ');
      identifyCombo??=window.ComboMatcher.create(SETS,rouxSets);
      const match=identifyCombo(alg);
      const row=el(`<div class="combo-row"><small>#${++comboNo}</small><div><b>${esc(match?.label||'Chưa nhận diện')}</b>${match?.equivalent?' <small>· cùng trường hợp</small>':''}<code>${esc(alg)}</code></div>${match?.item?'<button class="btn sm">Xem thẻ</button>':''}</div>`);
      if(match?.item)row.querySelector('button').onclick=()=>openDetail(match.item,[match.item]);
      comboList.prepend(row);
      if(comboList.childElementCount>50)comboList.lastElementChild.remove();
      comboList.scrollTop=0;
    }
    function clearCombos(){
      clearTimeout(comboTimer);combo=[];comboNo=0;comboList.replaceChildren();
      comboEnd.disabled=true;comboStatus.textContent='Xoay một chuỗi rồi dừng để xem tên công thức.';
    }
    function collectCombo(rec){
      if(combo.length&&rec.ts-combo.at(-1).ts>=Number(comboDelay.value))finishCombo();
      if(!combo.length){comboEnd.disabled=false;comboStatus.textContent='Đang ghi lượt '+(comboNo+1)+'…';}
      combo.push(rec);
      clearTimeout(comboTimer);
      comboTimer=setTimeout(finishCombo,Number(comboDelay.value));
    }
    comboEnd.onclick=finishCombo;
    comboDelay.onchange=()=>{
      clearTimeout(comboTimer);
      if(combo.length)comboTimer=setTimeout(finishCombo,Math.max(0,Number(comboDelay.value)+combo.at(-1).ts-performance.now()));
    };
    // Luyện công thức: hỗ trợ nước kép (vd R2 = xoay R hai lần hoặc R' hai lần) và báo quay ngược khi sai
    let halfDone = '', trainTimer=0, pending=[], simulating=false;
    const invQ=C.invertToken;
    function record(rec){
      wide.face(rec);
      collectCombo(rec);
      events.push(rec);
      if(events.length>500)events.shift();
      if(!logFrame)logFrame=requestAnimationFrame(()=>{logFrame=0;updateLog();});
      if(!interpreted||rec.manual){if(interpreted||!N.rotation(rec.move))feedTrainer(rec.raw||rec.move,rec);return;}
      pending.push(rec);
      if(!trainTimer)trainTimer=setTimeout(flush,N.sliceWindow+1);
    }
    function flush(){
      trainTimer=0;
      const cutoff=performance.now()-N.sliceWindow;
      // Giữ gói gốc khi chưa đủ thời gian nhận nửa sau của M2.
      const decoded=N.fixed(pending);
      let through=-Infinity;
      for(const r of decoded){
        if(r.ts>cutoff)break;
        feedTrainer(r.move,r);
        through=Math.max(through,r.ts);
      }
      if(through>-Infinity)pending=pending.filter(r=>r.ts>through);
      if(pending.length)trainTimer=setTimeout(flush,Math.max(5,N.fixed(pending)[0].ts-cutoff+1));
    }
    function resetTrainer(keepStats) {
      clearTimeout(trainTimer);trainTimer=0;pending=[];
      try{
        const alg=trRaw.replace(/[’′]/g,"'");
        trSteps=/[xyz]/.test(alg)?window.CaseTrainer.plan(alg).flatMap(s=>s.turns):C.parseAlg(alg).map(m=>m.base+(m.q===2?'2':m.q<0?"'":''));
      }catch{trSteps=[];}
      trIdx = 0; trFix = []; halfDone = ''; trT0 = 0;
      if (!keepStats) { trReps = 0; trBest = null; trLast = null; }
      drawTrainer();
    }
    function drawTrainer() {
      const box = $('#trsteps');
      if (!trSteps.length) { box.textContent='Ký hiệu không hợp lệ. Dùng U D L R F B, M E S, x y z hoặc nước rộng như r, Rw.'; $('#trstat').textContent='';return; }
      box.innerHTML = trSteps.map((m, i) => {
        const cls = i < trIdx ? 'done' : i === trIdx ? (trFix.length ? 'err' : halfDone ? 'half' : 'cur') : '';
        return `<span class="mv ${cls}">${esc(m)}</span>`;
      }).join('');
      const st = $('#trstat');
      if (trFix.length) {
        st.innerHTML = `<span style="color:var(--bad)">✗ Lệch bước — xoay ngược lại: <code>${esc(trFix.slice().reverse().join(' '))}</code></span>`;
      } else {
        const info = [`Hoàn thành: <b>${trReps}</b> lần`];
        const count=trSteps.filter(t=>!N.rotation(t)).length;
        if (trLast != null) info.push(count>1 && trLast>0 ? `Vừa xong: <b>${(trLast / 1000).toFixed(2)}s</b> (${stats.rate(count,trLast).toFixed(2)} TPS)` : 'Chưa đủ dữ liệu đo TPS');
        if (trBest != null) info.push(`Nhanh nhất: <b style="color:var(--ok)">${(trBest / 1000).toFixed(2)}s</b>`);
        st.innerHTML = info.join(' · ');
      }
    }
    function feedTrainer(mv,rec) {
      if (!trSteps.length) return;
      if (mv.endsWith('2')) { feedTrainer(mv[0],rec); feedTrainer(mv[0],rec); return; }
      // nếu đang cần sửa nước sai
      if (trFix.length) {
        if (mv === trFix[trFix.length - 1]) { trFix.pop(); drawTrainer(); return; }
        trFix.push(invQ(mv)); if (trFix.length > 6) { resetTrainer(true); return; }
        drawTrainer(); return;
      }
      const want = trSteps[trIdx];
      if (!trT0) trT0 = rec;
      if (want.endsWith('2')) {
        if (mv[0] === want[0]) {
          if (!halfDone) { halfDone = mv; drawTrainer(); return; }
          if (mv === halfDone) { halfDone = ''; trIdx++; }
          else { halfDone = ''; drawTrainer(); return; } // R rồi R' = quay về trước khi làm R2
        } else {
          if (halfDone) { trFix.push(invQ(halfDone)); halfDone = ''; }
          trFix.push(invQ(mv)); drawTrainer(); return;
        }
      } else if (mv === want) {
        trIdx++;
      } else {
        trFix.push(invQ(mv)); drawTrainer(); return;
      }
      if (trIdx >= trSteps.length) {
        trLast = stats.elapsed(trT0,rec);
        trReps++; if (trSteps.length>1 && trLast>0 && (trBest == null || trLast < trBest)) trBest = trLast;
        trIdx = 0; trT0 = 0; halfDone = '';
      }
      drawTrainer();
    }

    const off = SC.on((type, data) => {
      if (type === 'move') {
        P.liveMove(data.move, data.state);
        if(!simulating)record({move:data.move,raw:data.move,ts:data.ts,cubeMs:data.cubeMs});
      } else if (type === 'reset') {
        clearCombos();wide.reset();events=[];
        if(!SC.status.connected)P.gyroMat=null;
        resetTrainer(true);
        P.load(C.clone(SC.state), '');
        updateStatus();
        updateLog();
      } else {
        updateStatus();
      }
    });
    let logFrame = 0;
    const speedTick=setInterval(updateSpeed,100);
    stopHero = () => { gyro.destroy(); off(); cancelAnimationFrame(logFrame); clearInterval(speedTick); clearTimeout(trainTimer); clearTimeout(comboTimer); };

    $('#scconn').onclick = () => { if (SC.status.connected) SC.disconnect(); else SC.connect(); };
    $('#scsync').onclick = () => SC.resetState();
    $('#scview').onclick = gyro.reset;
    $('#scsolve').onclick = () => {
      let st = C.clone(SC.state);
      // bộ giải CFOP dùng hệ màu vàng trên (U), trắng dưới (D), cam phải (R), đỏ trái (L)
      if (SC.status.orient === 'wca') {
        const Z2C = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };
        st = C.applyAlg(st, 'z2');
        st.forEach(s => { s.c = Z2C[s.c]; });
      }
      try { localStorage.setItem(SV_KEY, JSON.stringify(window.Solver.toFacelets(st))); } catch (e) { /* bỏ qua */ }
      location.hash = '#/3x3/solve';
    };
    $('#scmerge').onchange = e => { mergeMoves = e.target.checked; updateLog(); };
    $('#scnotation').onchange=e=>{interpreted=e.target.checked;resetTrainer(true);updateLog();};
    $('#sccopy').onclick = () => {
      const txt = mergeStream().map(x=>x.move).join(' ');
      if (!txt) return;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
      const b = $('#sccopy'); b.textContent = '✓ Đã chép'; setTimeout(() => { if (b) b.textContent = 'Sao chép'; }, 1200);
    };
    $('#scclear').onclick = () => { clearCombos(); wide.clear(); events=[]; SC.history.length = 0; SC.status.moveCount = 0; resetTrainer(true); updateLog(); };
    view.querySelector('.sc-sim-btns').onclick = e => {
      const b = e.target.closest('[data-mv]'); if (!b) return;
      const move=b.dataset.mv;
      simulating=true;
      try{
        for(const t of window.CaseTrainer.plan(move)[0].turns){
          SC.simulateMove(t);
        }
        record({move,ts:performance.now(),manual:true});
      }finally{simulating=false;}
    };
    $('#trpre').onchange = e => { trRaw = TRAIN_PRESETS[+e.target.value][1]; $('#tralg').value = trRaw; resetTrainer(false); };
    $('#trset').onclick = () => { trRaw = $('#tralg').value; resetTrainer(false); };
    $('#tralg').addEventListener('keydown', e => { if (e.key === 'Enter') { trRaw = $('#tralg').value; resetTrainer(false); } });
    $('#trrst').onclick = () => resetTrainer(false);

    updateStatus(); updateLog(); resetTrainer(false);
  }

  /* ---------- Danh sách ---------- */
  function renderSet(kind) {
    const m = META[kind], list = SETS[kind].concat(SPECIAL[kind] || []);
    const groups = [...new Set(list.map(i => i.group))];
    const st = { q: '', g: 'Tất cả', star: false };
    view.innerHTML = `
      <div class="sec-h"><div><h1>${m.name} <small style="font-weight:400;color:var(--muted);font-size:18px">— ${m.full}</small></h1></div><span style="display:flex;gap:8px;align-items:center"><a class="btn" href="#/print?sets=${encodeURIComponent(kind)}" title="In hoặc lưu PDF bộ công thức này (in màu)">🖨️ In / PDF</a><span class="pill" id="prog"></span></span></div>
      <p class="lead">${m.intro}</p>
      <div class="toolbar"><input id="q" type="search" placeholder="Tìm theo tên hoặc công thức…">
        <span id="chips" style="display:flex;gap:6px;flex-wrap:wrap"></span></div>
      <div id="grid"></div>`;
    if (cfop.includes(kind)) view.insertAdjacentHTML('afterbegin','<a class="btn sm" href="#/cfop">← CFOP</a>');
    const base = kind.split('/').pop();
    const chips = ['Tất cả', ...(base === 'pll' || base === 'oll' ? ['⭐ 2-look'] : []), ...(kind === 'zbll' ? ['COLL (học trước)'] : []), ...new Set(list.map(i => i.chip || i.group))];
    $('#chips').innerHTML = chips.map(c => `<button class="chip" data-g="${esc(c)}">${esc(c)}</button>`).join('');
    const draw = () => {
      if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
      const q = st.q;
      const items = list.filter(it => {
        if (st.star && !it.star) return false;
        if (st.g === 'COLL (học trước)') { if (!it.coll) return false; } else if (st.g !== 'Tất cả' && !st.star && (it.chip || it.group) !== st.g) return false;
        if (!q) return true;
        const hay = it._hay || (it._hay = (it.title + ' ' + it.alg + ' ' + it.tags.join(' ')).toLowerCase());
        return hay.includes(q);
      });
      const grid = $('#grid');
      const cardHTML = it => {
        const done = learned.has(it.key), cv = needsCanvas(it);
        return `<article class="card ${done ? 'done' : ''}" data-k="${it.key}"${cv ? ' data-cv="1"' : ''} style="--gc:${it.gc}">
          <div class="thumb">${thumbHTML(it)}</div>
          <div class="t"><b>${pinOf(it.key) ? '<span class="pinmark" title="Đã ghim ra màn hình chính">📌</span>' : ''}${esc(it.title)}</b><button class="tick ${done ? 'on' : ''}" title="Đã thuộc">✓</button></div>
          <div class="tags">${it.star ? '<span class="tag star">⭐ 2-look</span>' : ''}${it.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          <div class="alg">${it.alg ? esc(it.alg) : it.impossible ? '🚫 không có công thức — sửa bằng tay' : '— không cần công thức —'}</div></article>`;
      };
      if (!items.length) {
        grid.innerHTML = '<p class="lead">Không tìm thấy trường hợp phù hợp.</p>';
      } else {
        // khi không lọc: chia thành từng mục có tiêu đề theo nhóm; dựng HTML 1 lần để tránh tạo hàng trăm DOM rời rạc
        const sectioned = !q && !st.star && st.g === 'Tất cả';
        if (sectioned) {
          const byG = new Map();
          for (const g of groups) byG.set(g, []);
          for (const it of items) byG.get(it.group).push(it);
          const parts = [];
          for (const g of groups) {
            const arr = byG.get(g); if (!arr.length) continue;
            const desc = g === SPECIAL_G ? SPECIAL_DESC[kind] : GROUP_DESC[g];
            parts.push(`<section class="gsec"><div class="gsec-h" style="--gc:${arr[0].gc}"><h3>${esc(g)} <span>${arr.length}</span></h3>${desc ? `<p>${esc(desc)}</p>` : ''}</div><div class="grid">${arr.map(cardHTML).join('')}</div></section>`);
          }
          grid.innerHTML = parts.join('');
        } else {
          grid.innerHTML = `<div class="grid">${items.map(cardHTML).join('')}</div>`;
        }
        // chỉ vẽ canvas 3D khi thẻ sắp vào vùng nhìn (giảm giật rõ rệt cho F2L / WV / 4×4 / 5×5)
        const cvCards = grid.querySelectorAll('.card[data-cv]');
        if (cvCards.length) {
          if (typeof IntersectionObserver !== 'undefined') {
            thumbObserver = new IntersectionObserver(entries => {
              for (let i = 0; i < entries.length; i++) {
                if (!entries[i].isIntersecting) continue;
                const card = entries[i].target;
                thumbObserver.unobserve(card);
                const found = ITEM_MAP.get(card.dataset.k);
                if (found) fillThumb(card, found.it);
              }
            }, { rootMargin: '250px 0px' });
            cvCards.forEach(c => thumbObserver.observe(c));
          } else {
            cvCards.forEach(c => { const found = ITEM_MAP.get(c.dataset.k); if (found) fillThumb(c, found.it); });
          }
        }
      }
      $('#chips').querySelectorAll('.chip').forEach(b => b.classList.toggle('on', st.star ? b.dataset.g === '⭐ 2-look' : b.dataset.g === st.g));
      const p = progress(kind); $('#prog').textContent = `Đã thuộc ${p.n}/${p.total}`;
      draw.items = items;
    };
    const syncCards = () => {
      const grid = $('#grid'); if (!grid) return;
      grid.querySelectorAll('.card').forEach(card => {
        const k = card.dataset.k, done = learned.has(k), pinned = !!pinOf(k);
        card.classList.toggle('done', done);
        const tk = card.querySelector('.tick'); if (tk) tk.classList.toggle('on', done);
        const b = card.querySelector('.t b'), mark = b && b.querySelector('.pinmark');
        if (pinned && !mark && b) b.insertAdjacentHTML('afterbegin', '<span class="pinmark" title="Đã ghim ra màn hình chính">📌</span>');
        else if (!pinned && mark) mark.remove();
      });
      const p = progress(kind); const pr = $('#prog'); if (pr) pr.textContent = `Đã thuộc ${p.n}/${p.total}`;
    };
    let searchTimer = 0;
    $('#q').addEventListener('input', e => {
      const v = e.target.value.trim().toLowerCase();
      if (v === st.q) return;
      st.q = v;
      clearTimeout(searchTimer);
      if (!v) draw(); else searchTimer = setTimeout(draw, 100);
    });
    $('#chips').addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      st.star = b.dataset.g === '⭐ 2-look'; st.g = st.star ? 'Tất cả' : b.dataset.g; draw();
    });
    $('#grid').addEventListener('click', e => {
      const card = e.target.closest('.card'); if (!card) return;
      const found = ITEM_MAP.get(card.dataset.k); if (!found) return;
      const it = found.it;
      if (e.target.closest('.tick')) {
        toggleLearned(it.key);
        card.classList.toggle('done', learned.has(it.key));
        e.target.closest('.tick').classList.toggle('on', learned.has(it.key));
        const p = progress(kind); $('#prog').textContent = `Đã thuộc ${p.n}/${p.total}`;
        return;
      }
      openDetail(it, draw.items, syncCards);
    });
    draw();
  }

  /* ---------- Chi tiết (modal) ---------- */
  let player = null, modalCtx = null;
  const modal = $('#modal'), sheet = $('#sheet');
  function closeModal() {
    if (modal.classList.contains('hidden')) return;
    modalCtx?.trainer?.destroy();
    modalCtx?.gyro?.destroy();
    modal.classList.add('hidden'); if (player) { player.destroy(); player = null; }
    const cb = modalCtx && modalCtx.onClose; modalCtx = null; cb && cb();
  }
  modal.addEventListener('mousedown', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => {
    if (modal.classList.contains('hidden') || !player) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (e.target.closest('.case-trainer')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if ([' ','ArrowRight','ArrowLeft'].includes(e.key)) modalCtx?.trainer?.stop();
    if (e.key === 'Escape') closeModal();
    else if (e.key === ' ') { e.preventDefault(); player.toggle(); }
    else if (e.key === 'ArrowRight') player.next();
    else if (e.key === 'ArrowLeft') player.prev();
  });

  function describe(it) {
    if (it.big) {
      const L = [`<li>${it.demo ? '<b>Ký hiệu:</b> ' + it.desc : (/^Tình huống:/.test(it.desc) ? esc(it.desc).replace(/^Tình huống:/, '<b>Tình huống:</b>').replace(' Cách làm:', '</li><li><b>Cách làm:</b>') : '<b>Tác dụng:</b> ' + esc(it.desc))}</li>`];
      if (it.parity) L.push(`<li><b>Sau công thức:</b> ${esc(it.after)} — làm tiếp như 3×3 bình thường.${it.alg.includes('x ') ? ' Công thức có nước <code>x</code> (xoay cả khối) ở giữa — nhớ giữ nguyên.' : ''}</li>`);
      if (!it.demo) L.push('<li><b>Cách đọc hình:</b> ' + (it.hl === 'centers' ? 'chỉ các ô tâm có màu đầy đủ; cạnh và góc làm nhạt vì ở bước làm tâm chưa cần quan tâm.' : it.hl === 'edges' ? 'chỉ các mảnh của những cạnh đang ghép có màu đầy đủ; mọi thứ khác làm nhạt.' : 'chỉ các mảnh bị công thức tác động có màu đầy đủ; mọi mảnh khác giữ đúng màu nhưng làm nhạt.') + '</li>');
      L.push(`<li><b>Quy ước:</b> ${it.N === 4 ? '<code>2R</code> = lớp thứ 2 từ phải, <code>Rw</code> = 2 lớp ngoài.' : '<code>2R</code> = lớp thứ 2, <code>3R</code> = lớp giữa, <code>Rw</code> = 2 lớp ngoài, <code>3Rw</code> = 3 lớp ngoài.'}</li>`);
      return L.join('');
    }
    if (it.kind === 'basic') return `<li>${esc(it.desc)}</li>`;    if (it.special && it.impossible) return `<li><b>Dấu hiệu:</b> ${esc(it.desc)}</li><li><b>Cách sửa (bằng tay):</b> ${esc(it.fixText)}</li><li><b>Trước khi tháo:</b> kiểm tra kỹ 4 rãnh F2L — nếu có mảnh sai màu thì xem các thẻ "F2L sai ngầm" bên cạnh, vì khi đó vẫn giải được bằng công thức.</li>`;
    if (it.special && it.after) return `<li><b>Dấu hiệu:</b> ${esc(it.desc)}</li><li><b>Sau khi sửa:</b> F2L hoàn chỉnh, tầng trên là một trường hợp bình thường (${esc(it.after)}) — giải tiếp như thường lệ. Mặt trên trên khối thật của bạn có thể khác hình.</li><li><b>Cách dễ nhớ hơn:</b> lấy cặp bị sai ra tầng trên (vd <code>R U R'</code>) rồi giải lại như một trường hợp F2L.</li>`;
    if (it.special) return `<li><b>Trường hợp đặc biệt:</b> ${esc(it.desc)}</li>` + (it.kind === 'f2l' ? `<li><b>Cách đọc hình:</b> chỉ cặp của rãnh ${esc(it.slot || 'FR')} có màu đầy đủ; mọi mảnh khác giữ màu thật nhưng được làm nhạt.</li>` : '');
    if (it.kind === 'oll') {
      return [`<li><b>Hình dạng:</b> ${SHAPE_VN[it.info.shape]} — ${it.info.edges}/4 cạnh và ${it.info.corners}/4 góc đã vàng</li>`,
        `<li><b>Nhận dạng:</b> xoay U để mẫu vàng trên mặt trên giống sơ đồ (các vạch bên viền cho biết sticker vàng nằm ở cạnh bên), rồi chạy công thức.</li>`,
        it.star ? `<li><b>⭐ 2-look:</b> ${esc(it.star)}</li>` : ''].join('');
    }
    if (it.kind === 'pll') {
      const i = it.info;
      return [`<li><b>Hoán vị:</b> ${esc(i.corners)}; ${esc(i.edges)}</li>`,
        `<li><b>Nhận dạng:</b> ${i.lights ? `có ${i.lights} mặt có đèn pha (2 góc cùng màu)` : 'không có đèn pha'}${i.bars ? `, ${i.bars} mặt có thanh 3 ô cùng màu` : ''}. Xoay U để khớp sơ đồ.</li>`,
        it.star ? `<li><b>⭐ 2-look:</b> ${esc(it.star)}</li>` : '',
        `<li><b>Sau công thức:</b> có thể cần xoay U (AUF) để các mặt bên khớp màu tâm.</li>`].join('');
    }
    if (it.kind === 'zbll' || it.kind === 'coll') {
      const col = ZB_COLL[it.shape + it.set], sh = ZB_SHAPE[it.shape];
      return [`<li><b>Hình góc:</b> ${sh} — 4 góc có mẫu vàng giống OLL ${ZB_OLL[it.shape]} (${sh}); 4 cạnh đã vàng (chữ thập).</li>`,
        `<li><b>Nhóm góc ${it.set}:</b> cùng cách xếp màu các góc. Nhận dạng nhóm bằng màu 2 bên của các góc (đèn pha, màu đối nhau), rồi nhận dạng ca bằng các cạnh.</li>`,
        it.kind === 'coll' ? `<li><b>COLL:</b> công thức giữ nguyên thứ tự các cạnh. Nếu cạnh chưa đúng, sau công thức chỉ còn 1 PLL cạnh (Ua/Ub/H/Z). Đây cũng chính là <b>ZBLL ${esc(it.zbll)}</b>.</li>`
          : it.coll ? '<li><b>Đây là ca COLL của nhóm</b> — các cạnh đã đúng chỗ so với nhau. Học ca này trước.</li>'
          : `<li><b>Chưa thuộc? Giải 2 bước:</b> ${it.fbPre ? `xoay <code>${esc(it.fbPre)}</code>, ` : ''}làm COLL của nhóm <code>${esc(col.alg)}</code> → còn lại <b>PLL ${esc(it.fb)}</b>.</li>`,
        `<li><b>Mẹo nhận dạng:</b> xoay U để hình góc giống sơ đồ, rồi so màu các sticker bên cạnh với sơ đồ (nhìn 2 mặt trước và phải là đủ).</li>`].join('');
    }
    if (it.kind === 'wv') {
      return [`<li><b>Tình huống:</b> cặp góc–cạnh của rãnh trước-phải đã ghép sẵn ở tầng trên, sẵn sàng chèn bằng <code>R U R'</code>; tầng trên đã có chữ thập vàng.</li>`,
        it.wvAfter === 'skip' ? '<li><b>Ca dễ nhất:</b> chèn bình thường là mặt trên vàng hết.</li>' : `<li><b>Nếu chèn bình thường</b> bằng <code>R U R'</code> thì mặt trên thành <b>${ZB_SHAPE[it.wvAfter] || '?'}</b> (OLL ${ZB_OLL[it.wvAfter] || '?'}) và cần thêm 1 công thức nữa. WV gộp 2 bước làm 1.</li>`,
        `<li><b>Nhận dạng:</b> nhìn 3 góc tầng trên (không tính góc của cặp): mặt vàng của mỗi góc hướng lên, sang phải hay sang trái.</li>`].join('');
    }
    return [`<li><b>Nhóm:</b> ${esc(it.group)} — ${esc(GROUP_DESC[it.group] || '')}</li>`,
      `<li><b>Cách đọc hình:</b> chỉ <b>cặp cần giải</b> (1 góc + 1 cạnh) có màu đầy đủ; mọi mảnh khác giữ màu thật nhưng được làm nhạt. Rãnh đích là góc <b>dưới-trước-phải</b>.</li>`,
      `<li><b>Cách dùng:</b> xoay U để cặp nằm đúng như hình rồi chạy công thức. Với rãnh khác, xoay cả khối (y) cho rãnh đó về trước-phải.</li>`].join('');
  }

  function openDetail(it, list, onClose) {
    modalCtx?.trainer?.destroy();
    modalCtx?.gyro?.destroy();
    const base = it.base || it, idx = list.indexOf(base);
    const vars = base.N ? [] : base.variants || [], vi = it.vi || 0;
    modalCtx = { onClose };
    const hasGray = it.kind === 'f2l' || it.kind === 'wv' || it.big || (it.kind==='basic' && it.slot);
    const grayFn = it.big ? it.colorFn : it.kind === 'wv' ? R.wvColor : R.f2lColorFor(it.slot, it.N);
    const yawOf = () => it.big ? -35 : R.SLOT_YAW[it.slot || 'FR'];
    sheet.innerHTML = `
      <button class="x" aria-label="Đóng">✕</button>
      <div class="detail">
        <div class="stage">
          <canvas id="pcv"></canvas>
          <div class="ctrls">
            <button class="btn" data-a="reset" title="Về đầu">⏮</button>
            <button class="btn" data-a="prev" title="Lùi (←)">◀</button>
            <button class="btn pri" data-a="play" id="bplay" style="min-width:84px" ${it.play ? '' : 'disabled'}>▶ Chạy</button>
            <button class="btn" data-a="next" title="Tiến (→)">▶|</button>
            <select class="btn" id="spd"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2.5">2.5×</option></select>
          </div>
          <div class="ctrls"><button class="btn" data-v="front">Nhìn trước</button><button class="btn" data-v="back">Nhìn sau</button><button class="btn" data-v="top">Nhìn từ trên</button>
            ${hasGray ? `<label class="chip" style="cursor:pointer"><input type="checkbox" id="gray" checked> ${it.kind === 'wv' ? 'chỉ hiện vàng / xám' : it.big ? 'làm nổi các mảnh liên quan' : 'làm nổi cặp cần giải'}</label>` : ''}</div>
          <div class="legend" id="stepinfo"></div>
          ${!it.N && !it.big && !it.impossible && it.play && window.SmartCube && window.CaseTrainer ? '<div class="case-trainer"></div>' : ''}
        </div>
        <div>
          <div class="tags" style="margin-bottom:6px">${it.star ? '<span class="tag star">⭐ 2-look</span>' : ''}${it.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          <div class="sec-h"><h1 style="margin:0">${esc(it.title)}</h1>
            <div class="ctrls"><button class="btn" data-n="-1" ${idx <= 0 ? 'disabled' : ''}>‹ Trước</button><button class="btn" data-n="1" ${idx >= list.length - 1 ? 'disabled' : ''}>Sau ›</button></div></div>
          ${it.key && !it.impossible ? '<div class="pinrow"><button class="btn" id="bpin"></button><div class="pinbox" id="pinbox"></div></div>' : ''}
          ${it.impossible ? `<div class="nofix"><b>🚫 Không có công thức nào giải được</b>Trạng thái này không thể xảy ra nếu chỉ xoay các mặt — khối đã bị bung mảnh hoặc vặn góc. Phải sửa bằng tay (xem bên dưới).</div>` : `
          <h2 style="margin-top:14px">${it.after && !it.big ? 'Công thức sửa F2L' : 'Công thức'} <small style="color:var(--muted);font-weight:400">(${C.tokens(it.play).length} bước — bấm một bước để nhảy tới)</small></h2>
          <div class="algbox" id="algbox">${C.tokens(it.play).map((t, i) => `<button class="mv" data-i="${i}">${esc(t)}</button>`).join('')}</div>`}
          ${vars.length ? `<div class="altsel" id="altsel"><span>Chọn công thức:</span><button class="chip ${vi === 0 ? 'on' : ''}" data-vi="0">Chính</button>${vars.map((v, i) => `<button class="chip ${vi === i + 1 ? 'on' : ''}" data-vi="${i + 1}" title="${esc(v.alg)}">Cách ${i + 2}</button>`).join('')}</div>` : ''}
          ${it.pre ? `<div class="hint-aufs">Bước "${esc(it.pre)}" đầu tiên chỉ là xoay U để căn mặt trên cho giống sơ đồ (AUF)${it.post ? `, bước "${esc(it.post)}" cuối cùng cũng là AUF` : ''}; công thức chính là phần còn lại.</div>` : it.post ? `<div class="hint-aufs">Bước "${esc(it.post)}" cuối cùng chỉ là xoay U để khớp màu các mặt bên (AUF).</div>` : ''}
          ${vars.length ? `<details class="altall"><summary>Tất cả ${vars.length + 1} công thức cho ${esc(base.title)}</summary><ol>${[{ alg: base.alg }, ...vars].map((v, i) => `<li${i === vi ? ' class="on"' : ''}><button class="linkbtn" data-vi="${i}"><code>${esc(v.alg)}</code></button> <small>${C.tokens(v.alg).filter(t => !/^[xyz]/.test(t)).length} nước</small></li>`).join('')}</ol></details>` : ''}
          <h2 style="margin:14px 0 6px;font-size:16px${it.impossible ? ';display:none' : ''}">Từng bước bằng hình</h2>
          <div class="film" id="film"${it.impossible ? ' hidden' : ''}></div>
          <ul class="kv">${describe(it)}${it.N && !it.big ? `<li><b>Trên khối ${it.N}×${it.N}:</b> chỉ dùng sau khi đã thu gọn (tâm + ghép cạnh xong). Công thức đã dịch từ 3×3: <code>r</code> → <code>${it.N - 1}Rw</code>, <code>M</code> → <code>2-${it.N - 1}L</code>; các nước mặt ngoài giữ nguyên.</li>` : ''}</ul>
          <div class="side side-info">
            ${it.kind === 'basic' || it.big ? '' : `<div>${R.topViewSVG(it.state, viewMode(it), { arrows: it.kind === 'pll', slot: it.slot, N: it.N, state3: it.state3 })}<div class="legend">Nhìn từ trên xuống${it.kind === 'pll' ? '<br>mũi tên: mảnh cần di chuyển tới' : it.kind === 'f2l' ? '<br>chỉ tô màu cặp cần giải' : ''}</div></div>`}
            ${it.impossible ? `<div class="legend"><b style="color:var(--text)">Tạo lại tình huống này:</b><br>không làm được bằng cách xoay — chỉ có thể tháo mảnh ra lắp lại (hoặc vặn góc).</div>` : `<div class="legend">
              <b style="color:var(--text)">Tạo lại tình huống này trên khối thật:</b><br>từ khối đã giải, thực hiện công thức đảo ngược<br>
              <code style="color:var(--accent)">${it.setup === '' ? '(không cần — bắt đầu từ khối đã giải)' : esc(it.setup ?? C.invertAlg(it.play))}</code>
            </div>`}
          </div>
          <p style="margin-top:16px" class="ctrls detail-acts"><button class="btn ${learned.has(it.key) ? 'ok' : ''}" id="blearn">${learned.has(it.key) ? '✓ Đã thuộc' : 'Đánh dấu đã thuộc'}</button></p>
        </div>
      </div>`;
    modal.classList.remove('hidden');
    const canvas = $('#pcv');
    const bplay = $('#bplay');
    const mvs = [...sheet.querySelectorAll('.mv')];
    const frames = [];
    const upd = () => {
      if (!player) return;
      mvs.forEach((m, i) => { m.classList.toggle('done', i < player.index - 1); m.classList.toggle('cur', i === player.index - 1); });
      frames.forEach((f, i) => { f.classList.toggle('cur', i === player.index); f.classList.toggle('past', i < player.index); });
      bplay.textContent = player.playing ? '⏸ Dừng' : (player.index >= player.total ? '↻ Lại' : '▶ Chạy');
      if (!player.total) { $('#stepinfo').textContent = it.impossible ? 'Kéo để xoay xem khối từ mọi phía' : ''; bplay.textContent = '▶ Chạy'; return; }
      $('#stepinfo').textContent = `Bước ${player.index}/${player.total}` + (player.index === 0 ? ' — trạng thái ban đầu của tình huống' : player.index === player.total ? ' — hoàn thành!' : '');
    };
    player = new R.Player(canvas, { size: it.N ? 380 : 340, yaw: hasGray ? yawOf() : it.yaw, colorFn: hasGray ? grayFn : undefined, onChange: upd, engine: it.N ? BCUBE.make(it.N) : undefined, N: it.N });
    player.load(it.state, it.play);
    const P = player;
    const trainerBox = sheet.querySelector('.case-trainer');
    if (trainerBox) modalCtx.trainer = window.CaseTrainer.mount(trainerBox,it,P,sheet);
    if (trainerBox) modalCtx.gyro=gyroControls(trainerBox,P,()=>'cfop');
    const film = $('#film'), toks = C.tokens(it.play);
    P.states.forEach((s, i) => {
      const f = el(`<button class="fr" title="${i ? 'Sau bước ' + i : 'Trạng thái ban đầu'}"><canvas></canvas><span>${i ? esc(toks[i - 1]) : 'Đầu'}</span></button>`);
      film.appendChild(f); frames.push(f);
      R.renderCubeThumb(f.querySelector('canvas'), s, 70, 70, hasGray ? grayFn : undefined, hasGray ? yawOf() : (it.yaw ?? -35), it.N);
      f.onclick = () => P.seek(i);
    });
    sheet.querySelector('.x').onclick = closeModal;
    sheet.querySelector('.stage').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'reset') P.seek(0);
      if (b.dataset.a === 'prev') P.prev();
      if (b.dataset.a === 'next') P.next();
      if (b.dataset.a === 'play') P.toggle();
      if (b.dataset.v) P.setView({ front: -35, back: 145, top: -35 }[b.dataset.v], b.dataset.v === 'top' ? 80 : 30);
    });
    $('#spd').onchange = e => { P.speed = +e.target.value; };
    if (hasGray) $('#gray').onchange = e => { P.colorFn = e.target.checked ? grayFn : undefined; P.draw(); };
    if ($('#algbox')) $('#algbox').addEventListener('click', e => { const b = e.target.closest('.mv'); if (b) P.seek(+b.dataset.i + 1); });
    sheet.querySelectorAll('[data-vi]').forEach(b => b.onclick = () => {
      const k = +b.dataset.vi; if (k === vi) return;
      const v = k ? Object.assign({}, base, vars[k - 1], { base, vi: k }) : base;
      const cb = modalCtx.onClose; if (player) { player.destroy(); player = null; } openDetail(v, list, cb);
    });
    sheet.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      const nxt = list[idx + +b.dataset.n]; if (!nxt) return;
      const cb = modalCtx.onClose; if (player) { player.destroy(); player = null; } openDetail(nxt, list, cb);
    });
    if (hasGray) $('#gray').addEventListener('change', e => frames.forEach((f, i) => R.renderCubeThumb(f.querySelector('canvas'), P.states[i], 70, 70, e.target.checked ? grayFn : undefined, yawOf(), it.N)));
    if ($('#bpin')) {
      const bpin = $('#bpin'), box = $('#pinbox');
      const drawPin = () => {
        const p = pinOf(it.key), same = p && (p.vi || 0) === vi;
        bpin.className = 'btn ' + (same ? 'pin-on' : '');
        bpin.textContent = !p ? '📌 Ghim ra màn hình chính' : same ? '📌 Đã ghim — bỏ ghim' : '📌 Ghim cách này (đang ghim ' + (p.vi ? 'cách ' + (p.vi + 1) : 'công thức chính') + ')';
        box.innerHTML = p ? '<label>Tên của bạn <small>(hiện ở màn hình chính, tự lưu)</small><input id="pinname" maxlength="60" placeholder="' + esc(base.title) + '" value="' + esc(p.name || '') + '"></label>' +
          '<label>Ghi chú<textarea id="pinnote" rows="2" maxlength="300" placeholder="vd: dùng khi thấy đèn pha bên trái, cầm ngón cái ở F...">' + esc(p.note || '') + '</textarea></label>' : '';
        const ta = $('#pinnote'); if (ta) ta.oninput = () => { p.note = ta.value; savePins(); };
        const nm = $('#pinname'); if (nm) nm.oninput = () => { p.name = nm.value.trim(); savePins(); };
      };
      bpin.onclick = () => {
        const p = pinOf(it.key);
        if (p && (p.vi || 0) === vi) pins.splice(pins.indexOf(p), 1);
        else if (p) p.vi = vi;
        else pins.push({ key: it.key, vi, note: '' });
        savePins(); drawPin();
      };
      drawPin();
    }
    $('#blearn').onclick = e => { toggleLearned(it.key); e.target.className = 'btn ' + (learned.has(it.key) ? 'ok' : ''); e.target.textContent = learned.has(it.key) ? '✓ Đã thuộc' : 'Đánh dấu đã thuộc'; };
    upd();
  }

  /* ---------- Luyện tập ---------- */
  /* ---------- Công cụ giải: nhập màu -> hướng dẫn từng bước ---------- */
  const SV_KEY = 'rubik-solver-input';
  const FACE_VN = { U: 'Trên', L: 'Trái', F: 'Trước', R: 'Phải', B: 'Sau', D: 'Dưới' };
  const STAGE_IC = { cross: '✚', f2l: '🧩', oll: '🟨', pll: '🔄' };
  function renderSolve() {
    const SVR = window.Solver, COLS = C.FACE_COLORS;
    let fl = null;
    try { fl = JSON.parse(localStorage.getItem(SV_KEY) || 'null'); } catch (e) { fl = null; }
    if (!fl) fl = SVR.toFacelets(C.solved());
    let pick = 'U', steps = null, P = null, stopAt = null, painting = false;
    const save = () => { try { localStorage.setItem(SV_KEY, JSON.stringify(fl)); } catch (e) { /* bỏ qua */ } };
    const POS = { U: [1, 4], L: [4, 1], F: [4, 4], R: [4, 7], B: [4, 10], D: [7, 4] };
    view.innerHTML = `
      <h1>Giải khối của bạn</h1>
      <p class="lead">Kết nối Smart Cube hoặc tô màu thủ công để xem lời giải CFOP từng bước.</p>
      <div class="box">
        <div class="sc-conn-row">
          <button class="btn pri" id="svconnect">📡 Kết nối Smart Cube</button>
          <button class="btn" id="svgan">Kết nối GAN i4</button>
          <button class="btn" id="svlive">Tạm dừng</button>
          <button class="btn" id="svseed">Đồng bộ từ bảng màu</button>
          <span id="svstatus" role="status"></span>
        </div>
        <p>Ứng dụng ghi lại các nước xoay từ lúc kết nối. Hãy kết nối khi khối đã giải, rồi xáo và bấm <b>Kiểm tra &amp; giải</b> để giữ nguyên lời giải khi bạn xoay theo.</p>
        <small>Nếu khối đã xáo trước khi kết nối, hãy tạm dừng, tô đúng màu hoặc nhập công thức xáo rồi chọn <b>Đồng bộ từ bảng màu</b>. Thao tác này đặt lại lịch sử xoay.</small>
      </div>
      <div class="box sv-hold"><b>Cầm khối đúng hướng trước khi tô:</b> tâm <b style="color:${COLS.U}">vàng</b> hướng lên trên, tâm <b style="color:${COLS.F}">xanh lá</b> hướng về phía bạn (khi đó tâm đỏ ở trái, cam ở phải, xanh dương ở sau, trắng ở dưới). Giữ nguyên cách cầm này suốt lúc tô và lúc giải.
        <br>Mặt <b>Trên</b>: nghiêng khối nhìn từ trên xuống — hàng dưới cùng của ô vẽ là hàng giáp mặt Trước. Mặt <b>Dưới</b>: lật khối nhìn từ dưới lên — hàng trên cùng giáp mặt Trước. Các mặt bên: nhìn thẳng vào từng mặt.</div>
      <div class="sv">
        <div>
          <div class="sv-pal" id="svpal"></div>
          <div class="sv-net" id="svnet"></div>
          <div class="toolbar" style="margin-top:12px">
            <button class="btn" id="svsolved">Khối đã giải</button>
            <button class="btn" id="svclear">Xoá màu</button>
            <button class="btn" id="svrand">🎲 Xáo ngẫu nhiên</button>
          </div>
          <div class="toolbar"><input id="svscr" placeholder="Hoặc nhập công thức xáo trộn, vd: R U2 F' L D2 B" style="flex:1"><button class="btn" id="svapply">Áp dụng</button></div>
        </div>
        <div class="sv-prev"><canvas id="svcv"></canvas><div class="legend">Xem trước 3D — kéo để xoay</div>
          <button class="btn pri sv-go" id="svgo">🧠 Kiểm tra &amp; giải</button>
          <div id="sverr"></div></div>
      </div>
      <div id="svres"></div>`;
    const net = $('#svnet');
    for (const f of SVR.FACE_ORDER) for (let i = 0; i < 9; i++) {
      const r = POS[f][0] + Math.floor(i / 3), c = POS[f][1] + (i % 3);
      const b = document.createElement('button');
      b.className = 'sv-c' + (i === 4 ? ' ctr' : ''); b.dataset.k = f + i; b.style.gridRow = r; b.style.gridColumn = c;
      b.title = `Mặt ${FACE_VN[f]}${i === 4 ? ' (tâm — cố định)' : ''}`;
      if (i === 4) b.textContent = FACE_VN[f];
      net.appendChild(b);
    }
    const prev = regPlayer(new R.Player($('#svcv'), { size: 260, colorFn: s => (s.c ? COLS[s.c] : '#3a3f4b') }));
    const prevState = () => { const st = C.solved(); for (const f of SVR.FACE_ORDER) for (let i = 0; i < 9; i++) { const p = SVR.cellPos(f, Math.floor(i / 3), i % 3); st.find(s => C.eq(s.p, p) && C.eq(s.n, C.FACES[f])).c = fl[f + i] || null; } return st; };
    function paint(bad = [],turn) {
      net.querySelectorAll('.sv-c').forEach(b => {
        const c = fl[b.dataset.k]; b.style.background = c ? COLS[c] : ''; b.classList.toggle('empty', !c); b.classList.toggle('bad', bad.includes(b.dataset.k));
      });
      if(turn){prev.liveMove(turn.move,turn.state);return;}
      const cnt = {}; Object.values(fl).forEach(c => { if (c) cnt[c] = (cnt[c] || 0) + 1; });
      $('#svpal').innerHTML = Object.keys(SVR.COLOR_NAME).map(c => `<button class="sv-sw ${pick === c ? 'on' : ''}" data-c="${c}" style="--c:${COLS[c]}"><i></i>${SVR.COLOR_NAME[c]}<small class="${(cnt[c] || 0) === 9 ? 'ok' : (cnt[c] || 0) > 9 ? 'over' : ''}">${cnt[c] || 0}/9</small></button>`).join('');
      prev.load(prevState(), '');
    }
    const sc = window.SmartCube, status = sc.status;
    const gyro=gyroControls($('#svcv').parentElement,prev,()=>'cfop');
    let live = false, connected = false, revision = 0;
    function updateConnection() {
      $('#svconnect').disabled = $('#svgan').disabled = status.connecting;
      $('#svconnect').textContent = status.connected ? 'Ngắt kết nối' : '📡 Kết nối Smart Cube';
      $('#svgan').style.display = status.connected ? 'none' : '';
      $('#svlive').style.display = status.connected ? '' : 'none';
      $('#svseed').style.display = status.connected && !live ? '' : 'none';
      $('#svlive').textContent = live ? 'Tạm dừng' : 'Nhận nước xoay trực tiếp';
      $('#svstatus').textContent = status.error || status.syncWarning || (status.connecting ? 'Đang kết nối…' : status.connected
        ? status.name + ' · ' + (live ? 'Trực tiếp' : 'Đã tạm dừng') + ' · ' + status.moveCount + ' nước'
        : 'Chưa kết nối');
    }
    function pauseLive() {
      if (live) { live = false; updateConnection(); }
    }
    function changed(fromCube = false,turn) {
      revision++;
      if (!fromCube) { pauseLive(); save(); }
      if (P) { P.destroy(); activePlayers = activePlayers.filter(p => p !== P); P = null; }
      paint([],turn); $('#sverr').innerHTML = ''; $('#svres').innerHTML = ''; steps = null;
    }
    // WCA và CFOP khác nhau một phép xoay z2. Phép đổi này dùng được cả hai chiều.
    function convertOrientation(state) {
      if (status.orient !== 'wca') return state;
      const flip = ([x,y,z]) => [-x,-y,z];
      return state.map(s => ({p:flip(s.p), n:flip(s.n), home:flip(s.home), c:sc.remapMove(s.c,'cfop')}));
    }
    function syncCube(type,rec) {
      const fresh = status.connected && !connected;
      connected = status.connected;
      if (!connected) live = false;
      if (fresh) live = true;
      if (live && (fresh || type === 'move' || type === 'reset')) {
        const state=convertOrientation(sc.state);
        fl = SVR.toFacelets(state);
        changed(true,type==='move'&&!fresh?{state,move:status.orient==='wca'?sc.remapMove(rec.raw,'cfop'):rec.move}:null);
      }
      updateConnection();
    }
    $('#svconnect').onclick = () => status.connected ? sc.disconnect() : sc.connect();
    $('#svgan').onclick = () => sc.connect({ganOnly:true});
    $('#svlive').onclick = () => { live = !live; syncCube('reset'); };
    $('#svseed').onclick = () => {
      const r = SVR.fromFacelets(fl);
      if (r.errors) {
        paint(r.errors.flatMap(e => e.cells));
        $('#sverr').textContent = r.errors.map(e => e.msg).join(' ');
        return;
      }
      live = true;
      sc.resetState(convertOrientation(r.state));
    };
    const setCell = k => { if (k[1] === '4' || fl[k] === pick) return; fl[k] = pick; changed(); };
    $('#svpal').addEventListener('click', e => { const b = e.target.closest('.sv-sw'); if (b) { pick = b.dataset.c; paint(); } });
    net.addEventListener('pointerdown', e => { const b = e.target.closest('.sv-c'); if (!b) return; painting = true; setCell(b.dataset.k); e.preventDefault(); });
    net.addEventListener('pointerover', e => { if (!painting) return; const b = e.target.closest('.sv-c'); if (b) setCell(b.dataset.k); });
    net.addEventListener('pointermove', e => { // cảm ứng: ngón tay kéo qua các ô
      if (!painting || e.pointerType === 'mouse') return;
      const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest('.sv-c');
      if (b && net.contains(b)) setCell(b.dataset.k);
    });
    const stopPaint = () => { painting = false; };
    document.addEventListener('pointerup', stopPaint);
    net.addEventListener('contextmenu', e => { const b = e.target.closest('.sv-c'); if (!b || b.dataset.k[1] === '4') return; e.preventDefault(); delete fl[b.dataset.k]; changed(); });
    $('#svsolved').onclick = () => { fl = SVR.toFacelets(C.solved()); changed(); };
    $('#svclear').onclick = () => { fl = {}; for (const f of SVR.FACE_ORDER) fl[f + 4] = f; changed(); };
    $('#svrand').onclick = () => {
      const M = ['U', 'D', 'R', 'L', 'F', 'B']; let s = [], last = '';
      while (s.length < 22) { const f = M[Math.floor(Math.random() * 6)]; if (f === last) continue; last = f; s.push(f + ['', "'", '2'][Math.floor(Math.random() * 3)]); }
      $('#svscr').value = s.join(' '); fl = SVR.toFacelets(C.applyAlg(C.solved(), s.join(' '))); changed();
    };
    const applyScr = () => {
      try { fl = SVR.toFacelets(C.applyAlg(C.solved(), $('#svscr').value)); changed(); }
      catch (e) { $('#sverr').innerHTML = `<div class="sv-msg bad">Công thức không hợp lệ: ${esc(e.message)}</div>`; }
    };
    $('#svapply').onclick = applyScr;
    $('#svscr').addEventListener('keydown', e => { if (e.key === 'Enter') applyScr(); });
    $('#svgo').onclick = () => {
      pauseLive();
      const request = ++revision;
      const r = SVR.fromFacelets(fl);
      if (r.errors) {
        paint(r.errors.flatMap(e => e.cells));
        $('#sverr').innerHTML = `<div class="sv-msg bad"><b>Chưa giải được — kiểm tra lại:</b><ul>${r.errors.map(e => `<li>${esc(e.msg)}</li>`).join('')}</ul></div>`;
        $('#svres').innerHTML = ''; return;
      }
      $('#sverr').innerHTML = '<div class="sv-msg">⏳ Đang tìm lời giải…</div>';
      setTimeout(() => {
        if (request !== revision) return;
        try { steps = SVR.solve(r.state); } catch (e) { $('#sverr').innerHTML = `<div class="sv-msg bad">${esc(e.message)}</div>`; return; }
        $('#sverr').innerHTML = '<div class="sv-msg ok">✓ Khối hợp lệ — lời giải ở bên dưới.</div>';
        showSteps(r.state);
        $('#svres').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
    };

    function refItem(s) {
      const key = s.stage === 'f2l' ? 'f2l-' + s.f2lId : s.stage === 'oll' && s.ollId ? 'oll-' + s.ollId : s.stage === 'pll' && s.pllName ? 'pll-' + s.pllName : null;
      if (!key) return null;
      const kind = s.stage; return SETS[kind].find(i => i.key === key);
    }
    function showSteps(start) {
      const all = steps.map(s => s.alg).filter(Boolean).join(' ');
      const starts = []; let n = 0; steps.forEach(s => { starts.push(n); n += C.tokens(s.alg).length; });
      const total = n;
      $('#svres').innerHTML = `
        <div class="sec-h" style="margin-top:26px"><h2 style="margin:0">Lời giải: ${total} nước, ${steps.length} bước</h2></div>
        <div class="detail sv-out">
          <div class="stage" style="position:sticky;top:12px;align-self:start">
            <canvas id="svp"></canvas>
            <div class="ctrls">
              <button class="btn" data-a="reset" title="Về đầu">⏮</button>
              <button class="btn" data-a="prev" title="Lùi">◀</button>
              <button class="btn pri" data-a="play" id="svplay" style="min-width:110px">▶ Chạy bước</button>
              <button class="btn" data-a="next" title="Tiến">▶|</button>
              <select class="btn" id="svspd"><option value="0.6">0.6×</option><option value="1" selected>1×</option><option value="1.6">1.6×</option><option value="2.5">2.5×</option></select>
            </div>
            <div class="legend" id="svinfo"></div>
          </div>
          <ol class="sv-steps" id="svsteps">${steps.map((s, k) => {
            const it = refItem(s);
            return `<li class="sv-step" data-k="${k}">
              <div class="sv-sh"><span class="sv-ic">${STAGE_IC[s.stage]}</span><b>Bước ${k + 1}. ${esc(s.title)}</b><canvas class="sv-th"></canvas></div>
              <p>${s.desc}</p>
              ${s.alg ? `<div class="algbox">${C.tokens(s.alg).map((t, i) => `<button class="mv" data-i="${starts[k] + i}">${esc(t)}</button>`).join('')}</div>` : ''}
              ${it ? `<button class="btn sv-ref" data-ref="${it.key}">Xem thẻ ${esc(it.title)} ›</button>` : ''}
            </li>`;
          }).join('')}</ol>
        </div>`;
      steps.forEach((s, k) => {
        const cv = $('#svsteps').querySelectorAll('.sv-th')[k];
        if (s.stage === 'f2l') R.renderCubeThumb(cv, s.before, 56, 56, R.f2lColorFor(s.slot), R.SLOT_YAW[s.slot]);
        else R.renderCubeThumb(cv, s.before, 56, 56);
      });
      const stepAt = i => { let k = 0; starts.forEach((st, j) => { if (i >= st && C.tokens(steps[j].alg).length) k = j; }); return k; };
      const mvs = [...$('#svsteps').querySelectorAll('.mv')], lis = [...$('#svsteps').querySelectorAll('.sv-step')];
      const upd = () => {
        if (!P) return;
        if (stopAt !== null && P.playing && P.index >= stopAt) { stopAt = null; P.pause(); return; }
        const cur = Math.min(stepAt(P.index), steps.length - 1);
        const k = P.index >= total ? steps.length - 1 : stepAt(P.index);
        mvs.forEach((m, i) => { m.classList.toggle('done', i < P.index - 1); m.classList.toggle('cur', i === P.index - 1); });
        lis.forEach((l, j) => { l.classList.toggle('on', j === k); l.classList.toggle('past', starts[j] + C.tokens(steps[j].alg).length <= P.index && j !== k); });
        $('#svplay').textContent = P.playing ? '⏸ Dừng' : P.index >= total ? '↻ Xem lại' : '▶ Chạy bước';
        $('#svinfo').textContent = P.index >= total ? 'Hoàn thành — khối đã được giải! 🎉' : `Nước ${P.index}/${total} · đang ở bước ${cur + 1}: ${steps[cur].title}`;
      };
      if (P) P.destroy();
      P = regPlayer(new R.Player($('#svp'), { size: 330, onChange: upd }));
      P.load(start, all);
      const playStep = () => {
        if (P.playing) { P.pause(); return; }
        if (P.index >= total) { P.seek(0); }
        const k = stepAt(P.index); stopAt = starts[k] + C.tokens(steps[k].alg).length;
        if (stopAt <= P.index) stopAt = null;
        P.play();
      };
      $('#svspd').onchange = e => { P.speed = +e.target.value; };
      document.querySelector('.sv-out .stage').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.a === 'reset') P.seek(0);
        if (b.dataset.a === 'prev') P.prev();
        if (b.dataset.a === 'next') P.next();
        if (b.dataset.a === 'play') playStep();
      });
      $('#svsteps').addEventListener('click', e => {
        const ref = e.target.closest('.sv-ref');
        if (ref) { const it = [...SETS.f2l, ...SETS.oll, ...SETS.pll].find(i => i.key === ref.dataset.ref); openDetail(it, SETS[it.kind], () => {}); return; }
        const mv = e.target.closest('.mv'); if (mv) { stopAt = null; P.seek(+mv.dataset.i + 1); return; }
        const li = e.target.closest('.sv-step'); if (li) { stopAt = null; P.seek(starts[+li.dataset.k]); }
      });
      upd();
    }
    paint();
    const off = sc.on(syncCube);
    syncCube('status');
    stopHero = () => { revision++; gyro.destroy(); off(); document.removeEventListener('pointerup', stopPaint); };
  }

  function renderPractice() {
    const st = { kinds: { f2l: true, oll: true, pll: true }, onlyNew: false, quiz: false, cur: null, shown: false };
    view.innerHTML = `
      <h1>Luyện tập</h1>
      <p class="lead">Nhìn hình, thử nhớ công thức rồi bấm "Xem đáp án". Chế độ trắc nghiệm (OLL/PLL) giúp luyện nhận dạng tên trường hợp.</p>
      <div class="toolbar" id="ptools"></div>
      <div class="drill"><div class="big" id="pbig"></div><div id="pside"></div></div>`;
    const tools = $('#ptools');
    const renderTools = () => {
      tools.innerHTML = ['f2l', 'oll', 'pll'].map(k => `<button class="chip ${st.kinds[k] ? 'on' : ''}" data-k="${k}">${META[k].name}</button>`).join('') +
        `<button class="chip ${st.onlyNew ? 'on' : ''}" data-o="new">Chỉ phần chưa thuộc</button><button class="chip ${st.quiz ? 'on' : ''}" data-o="quiz">Trắc nghiệm tên (OLL/PLL)</button>`;
    };
    tools.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      if (b.dataset.k) st.kinds[b.dataset.k] = !st.kinds[b.dataset.k];
      if (b.dataset.o === 'new') st.onlyNew = !st.onlyNew;
      if (b.dataset.o === 'quiz') st.quiz = !st.quiz;
      renderTools(); next();
    });
    function pool() {
      let l = []; for (const k in st.kinds) if (st.kinds[k]) l = l.concat(SETS[k]);
      if (st.onlyNew) l = l.filter(i => !learned.has(i.key));
      if (st.quiz) l = l.filter(i => i.kind !== 'f2l');
      return l;
    }
    function next() {
      const l = pool(), big = $('#pbig'), side = $('#pside');
      st.shown = false;
      if (!l.length) { big.innerHTML = ''; side.innerHTML = '<div class="box">Không còn trường hợp nào trong bộ lọc này 🎉 — hãy bỏ bớt bộ lọc.</div>'; return; }
      let it; do { it = l[Math.floor(Math.random() * l.length)]; } while (l.length > 1 && it === st.cur);
      st.cur = it;
      if (it.kind === 'f2l') {
        big.innerHTML = '<canvas></canvas>';
        const cv = big.querySelector('canvas'); R.renderF2LThumb(cv, it.state, 300, 170);
      } else big.innerHTML = R.topViewSVG(it.state, it.kind);
      if (st.quiz) {
        const others = SETS[it.kind].filter(x => x !== it).sort(() => Math.random() - .5).slice(0, 3);
        const opts = [it, ...others].sort(() => Math.random() - .5);
        side.innerHTML = `<h2 style="margin-top:0">Đây là trường hợp nào?</h2><div class="opts">${opts.map(o => `<button class="btn" data-k="${o.key}">${esc(o.title)}</button>`).join('')}</div><div id="pres"></div>`;
        side.querySelector('.opts').onclick = e => {
          const b = e.target.closest('button'); if (!b || st.shown) return; st.shown = true;
          const good = b.dataset.k === it.key;
          side.querySelectorAll('.opts button').forEach(x => { if (x.dataset.k === it.key) x.classList.add('ok'); else if (x === b) x.classList.add('bad'); });
          reveal(good);
        };
      } else {
        side.innerHTML = `<h2 style="margin-top:0">${it.kind === 'f2l' ? 'Hãy nhớ công thức cho tình huống này' : 'Đây là ' + esc(it.title) + '?'}</h2>
          <p class="lead">${it.kind === 'f2l' ? 'Cặp góc-cạnh đang ở thế như hình.' : 'Thử nhớ tên và công thức.'}</p><button class="btn pri" id="pshow">Xem đáp án</button><div id="pres"></div>`;
        $('#pshow').onclick = () => { st.shown = true; $('#pshow').classList.add('hidden'); reveal(); };
      }
    }
    function reveal(good) {
      const it = st.cur, res = $('#pres');
      if (it.kind === 'pll') $('#pbig').innerHTML = R.topViewSVG(it.state, 'pll', { arrows: true });
      res.innerHTML = `${good === undefined ? '' : `<p style="font-weight:700;color:${good ? 'var(--ok)' : 'var(--bad)'}">${good ? 'Chính xác!' : 'Chưa đúng — đáp án là ' + esc(it.title)}</p>`}
        <div class="box"><b>${esc(it.title)}</b>${it.tags.length ? ' · <span style="color:var(--muted)">' + esc(it.tags.join(', ')) + '</span>' : ''}
        <div class="algbox">${C.tokens(it.alg).map(t => `<span class="mv">${esc(t)}</span>`).join('')}</div>
        <button class="btn" id="pdemo">▶ Xem hoạt hình 3D</button></div>
        <div class="ctrls" style="justify-content:flex-start;margin-top:12px"><button class="btn ok" id="pyes">Đã nhớ ✓</button><button class="btn bad" id="pno">Chưa nhớ</button><button class="btn" id="pskip">Câu khác →</button></div>`;
      $('#pdemo').onclick = () => openDetail(it, [it]);
      $('#pyes').onclick = () => { learned.add(it.key); saveLearned(); next(); };
      $('#pno').onclick = () => { learned.delete(it.key); saveLearned(); next(); };
      $('#pskip').onclick = next;
    }
    renderTools(); next();
  }

  applyAppearance();
  route();
})();
