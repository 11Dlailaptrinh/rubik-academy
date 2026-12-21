/* Trang "In / Xuất PDF": chọn bộ công thức, tuỳ chỉnh tên được in, xem trước khổ A4 và in màu / lưu PDF.
   - App desktop (Electron): nút "Lưu PDF" lưu thẳng ra file (window.rubikDesktop.savePDF, xem preload.js).
   - Trình duyệt / iPhone: dùng hộp thoại in của hệ thống → chọn "Lưu dưới dạng PDF".
   Mọi hình đều là SVG (vector) nên in ra sắc nét; màu được giữ khi in (print-color-adjust: exact). */
(function (root) {
  'use strict';
  const C = root.Cube, R = root.Render;
  const KEY = 'rubik-print-v1';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const DEF = {
    title: 'Công thức Rubik', owner: '', sets: ['f2l', 'oll', 'pll'], filter: 'all',
    special: true, onlyDiff: true, intro: false, desc: true, alts: true, notes: true, legend: true, pageEach: false, ink: false,
    nameMode: 'nick', tpl: '{ten} — {bietdanh}', size: 'm', orient: 'land', layout: 'page', v: 2, names: {}, heads: {}
  };
  const loadS = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (!o.v) { delete o.layout; o.v = 2; } return Object.assign({}, DEF, o); } catch (e) { return Object.assign({}, DEF); } };
  let S = loadS(), exportMode = false;
  const saveS = () => { if (exportMode) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* bỏ qua */ } };

  /* ---------- danh sách mục có thể in ---------- */
  const PRINTABLE_3 = ['f2l', 'oll', 'pll', 'coll', 'zbll', 'wv'];
  function sections(RA) {
    const out = [];
    for (const pz of RA.PUZZLES) for (const [sec, t, ic] of pz.sections) {
      const k = RA.setKeyOf(pz, sec);
      if (pz.id === '3x3' && !PRINTABLE_3.includes(sec)) continue;
      if (!RA.SETS[k] && !RA.SPECIAL[k]) continue;
      out.push({ k, pz, sec, label: t, ic, cfopCopy: pz.id !== '3x3' && ['f2l', 'oll', 'pll'].includes(sec) });
    }
    return out;
  }
  const PRESETS = {
    all: { label: 'Tất cả', fn: all => ({ sets: all.map(x => x.k), filter: 'all' }) },
    cfop: { label: 'CFOP 3×3', fn: () => ({ sets: ['f2l', 'oll', 'pll'], filter: 'all' }) },
    twolook: { label: '2-look (người mới)', fn: () => ({ sets: ['f2l', 'oll', 'pll'], filter: 'star' }) },
    mine: { label: 'Công thức đã ghim', fn: all => ({ sets: all.map(x => x.k), filter: 'pinned' }) },
    big: { label: '4×4 & 5×5', fn: all => ({ sets: all.filter(x => x.pz.id !== '3x3').map(x => x.k), filter: 'all' }) }
  };
  const FILTERS = [['all', 'Tất cả trường hợp'], ['todo', 'Chỉ phần chưa thuộc'], ['learned', 'Chỉ phần đã thuộc'], ['pinned', 'Chỉ công thức đã ghim'], ['star', 'OLL/PLL: chỉ 2-look']];
  const NAME_MODES = [['std', 'Tên chuẩn', 'OLL 27'], ['nick', 'Tên chuẩn + biệt danh', 'OLL 27 · Sune'], ['mine', 'Tên riêng của tôi (nếu đã đặt khi ghim)', 'Sune tay phải'], ['tpl', 'Tự đặt mẫu tên', '']];

  let pinMap = new Map();
  const refreshPinMap = RA => { pinMap = new Map(); for (let i = 0; i < RA.pins.length; i++) pinMap.set(RA.pins[i].key, RA.pins[i]); };
  function itemsOf(RA, sc) {
    let list = (RA.SETS[sc.k] || []).slice();
    if (S.special) list = list.concat(RA.SPECIAL[sc.k] || []);
    // chỉ công thức khác 3×3 (có nước lớp rộng / lớp trong như 3Rw, 2-3L) + parity
    if (sc.cfopCopy && S.onlyDiff) list = list.filter(it => it.big || C.tokens(it.alg || '').some(t => /^\d|w/.test(t)));
    if (S.filter === 'learned') list = list.filter(it => RA.learned.has(it.key));
    if (S.filter === 'todo') list = list.filter(it => !RA.learned.has(it.key));
    if (S.filter === 'pinned') list = list.filter(it => pinMap.has(it.key));
    if (S.filter === 'star' && ['oll', 'pll'].includes(sc.sec)) list = list.filter(it => it.star);
    return list;
  }

  /* ---------- tên được in ---------- */
  function nameOf(RA, it, idx) {
    if (S.names[it.key]) return S.names[it.key];
    const pin = pinMap.get(it.key);
    const tok = {
      ten: it.title || '', so: String(it.num || it.name || (it.title || '').split(' ').pop()), bietdanh: it.nick || '',
      nhom: it.special ? 'Đặc biệt' : it.group || '', rieng: (pin && pin.name) || '', stt: String(idx + 1), khoi: it.N ? it.N + '×' + it.N : '3×3'
    };
    // dọn dấu thừa khi một ô trống: "8.  (OLL 28)" → "8. OLL 28", "OLL 28 · " → "OLL 28"
    const clean = t => t.replace(/\(\s*\)|\[\s*\]/g, '').replace(/^\s*\((.+)\)\s*$/, '$1').replace(/([.·—–\-|:])\s+\((.+?)\)\s*$/, '$1 $2').replace(/(\s*[·—–\-|,:]\s*)+$/g, '').replace(/^(\s*[·—–\-|,:]\s*)+/g, '').replace(/(\s+[·—–\-|,:])(\s*[·—–\-|,:])+/g, '$1').replace(/\s{2,}/g, ' ').trim();
    const tpl = S.nameMode === 'std' ? '{ten}' : S.nameMode === 'nick' ? '{ten} · {bietdanh}' : S.nameMode === 'mine' ? (tok.rieng ? '{rieng}' : '{ten} · {bietdanh}') : S.tpl || '{ten}';
    return clean(tpl.replace(/\{(\w+)\}/g, (m, k) => (k in tok ? tok[k] : m))) || it.title;
  }
  const headOf = (RA, sc) => S.heads[sc.k] || `${sc.pz.name} · ${RA.META[sc.k] ? RA.META[sc.k].name : sc.label}`;

  /* ---------- hình (lưu đệm SVG theo mã công thức + chế độ mực để đổi tuỳ chọn tức thì) ---------- */
  const tvKinds = ['oll', 'pll', 'coll', 'zbll'];
  const figCache = new Map();
  function figOf(it) {
    if (it.kind === 'basic') return '';
    const ck = it.key + '|' + (S.ink ? 1 : 0);
    const hit = figCache.get(ck);
    if (hit !== undefined) return hit;
    const body = S.ink ? '#a9aeb7' : '#1c1f25', o = { print: true, body, N: it.N };
    let svg;
    if (it.big) svg = R.cubeSVG(it.state, Object.assign(o, { colorFn: it.colorFn }));
    else if (it.view3d) svg = R.cubeSVG(it.state, o);
    else if (it.kind === 'f2l') svg = R.cubeSVG(it.state, Object.assign(o, { colorFn: R.f2lColorFor(it.slot, it.N), yaw: R.SLOT_YAW[it.slot || 'FR'] }));
    else if (it.kind === 'wv') svg = R.cubeSVG(it.state, Object.assign(o, { colorFn: R.wvColor }));
    else if (it.kind === 'oll') svg = R.topViewSVG(it.state, 'oll', { N: it.N, print: true });
    else if (it.kind === 'pll') svg = R.topViewSVG(it.state, 'pll', { arrows: true, N: it.N, state3: it.state3 });
    else svg = R.topViewSVG(it.state, 'pll', { N: it.N });
    figCache.set(ck, svg);
    return svg;
  }
  const algHTML = v => (v.pre ? `<span class="pr-auf">${esc(v.pre)}</span> ` : '') + esc(v.alg || '') + (v.post ? ` <span class="pr-auf">${esc(v.post)}</span>` : '');

  // mô tả trên bản in: chỉ phần tình huống, dài thì lấy câu đầu (đầy đủ xem trong app)
  const shortDesc = t => {
    t = t.split(' Cách làm:')[0].replace(/^Tình huống:\s*/, '');
    if (t.length > 150) { const k = t.indexOf('. '); t = k > 0 && k < 220 ? t.slice(0, k + 1) : t.slice(0, 150) + '…'; }
    return t;
  };
  function cardHTML(RA, it, idx) {
    const pin = pinMap.get(it.key);
    // khối lớn: cách giải phụ (viết cho 3×3) phải dịch sang ký hiệu N×N giống công thức chính (r → 3Rw, M → 2-3L…)
    const tr = it.N ? root.BigCube.make(it.N).from3x3 : null;
    const vars = (it.variants || []).map(v => tr ? Object.assign({}, v, { alg: tr(v.alg) }) : v);
    let main = it, others = vars;
    if (pin && pin.vi && vars[pin.vi - 1]) { main = vars[pin.vi - 1]; others = [it, ...vars.filter((_, i) => i !== pin.vi - 1)]; } // cách giải bạn đã chọn khi ghim
    const fig = figOf(it), tv = tvKinds.includes(it.kind) && !it.big && !it.view3d, compact = S.layout !== 'roomy';
    const maxAlts = compact ? 1 : 2; // kiểu Gọn: 1 cách phụ để thẻ thấp, còn lại ghi "+n"
    const txt = `<div class="pr-name" contenteditable="true" spellcheck="false" data-key="${esc(it.key)}" title="Bấm để sửa tên in ra">${esc(nameOf(RA, it, idx))}${compact && it.star ? ' <span class="pr-star">⭐</span>' : ''}</div>
      ${!compact && it.star ? '<div class="pr-star">⭐ 2-look</div>' : ''}
      <div class="pr-alg">${it.impossible ? '<i>Không có công thức — sửa bằng tay</i>' : main.alg ? algHTML(main) : '<i>Không cần công thức</i>'}</div>
      ${S.alts && others.length ? others.slice(0, maxAlts).map((v, i) => `<div class="pr-alt"><b>${pin && pin.vi ? (i ? 'Cách ' + (i + 1) : 'Gốc') : 'Cách ' + (i + 2)}:</b> ${algHTML(v)}</div>`).join('') : ''}
      ${S.desc && it.big && it.desc ? `<div class="pr-desc">${it.demo ? it.desc : esc(shortDesc(it.desc))}</div>` : ''}
      ${S.notes && pin && pin.note ? `<div class="pr-note">📝 ${esc(pin.note)}</div>` : ''}`;
    // Gọn: hình bên trái, chữ bên phải (như bảng tra cứu). Thoáng: hình phía trên.
    return `<article class="pr-card${it.special ? ' sp' : ''}${it.big ? ' bigc' : ''}${fig ? '' : ' nofig'}" style="--gc:${esc(it.gc || '#888')}">
      ${fig ? `<div class="pr-fig ${tv ? 'tv' : 'd3'}">${fig}</div>` : ''}${compact ? `<div class="pr-txt">${txt}</div>` : txt}
    </article>`;
  }

  /* ---------- bản in ---------- */
  const legendHTML = () => `<div class="pr-legend"><b>Ký hiệu:</b> <code>R</code> xoay mặt phải theo chiều kim đồng hồ (nhìn thẳng vào mặt đó) · <code>R'</code> ngược chiều · <code>R2</code> 180° · <code>U D L F B</code> trên, dưới, trái, trước, sau ·
      <code>r</code> = <code>Rw</code> 2 lớp phải · <code>M</code> lớp giữa (theo chiều L) · <code>x y z</code> xoay cả khối · Khối lớn: <code>2R</code> chỉ lớp thứ 2, <code>3Rw</code> 3 lớp ngoài, <code>2-3L</code> lớp 2 và 3 ·
      Chữ nhỏ màu xám trước/sau công thức (vd <span class="pr-auf">U'</span>) là xoay U để căn mặt trên. Cầm khối: <b style="color:#c9a400">vàng</b> trên, <b style="color:#13a24f">xanh lá</b> trước.</div>`;

  /* ---------- Kiểu "Theo trang": mỗi bộ chiếm trọn các trang riêng, nội dung căn giữa trang.
     F2L / OLL / PLL (3×3) mỗi bộ đúng 2 trang; bộ khác ~40 ô mỗi trang. Cỡ thẻ tự co giãn cho vừa khít (fitPages). */
  const FOP = ['f2l', 'oll', 'pll'];
  function pagedHTML(RA) {
    const land = S.orient === 'land', PER = 40, SMALL = 14;
    const secs = sections(RA).filter(sc => S.sets.includes(sc.k));
    // 1) mỗi bộ → các ô (tiêu đề nhóm + thẻ) → chia thành các "khúc", mỗi khúc 1 trang
    const units = [];
    for (const sc of secs) {
      const list = itemsOf(RA, sc); if (!list.length) continue; // bộ trống (vd F2L 4×4 giống 3×3) thì bỏ qua
      const is3d = sc.sec === 'f2l' || sc.sec === 'wv' || sc.pz.id !== '3x3' && !['oll', 'pll'].includes(sc.sec);
      const meta = RA.META[sc.k] || {}, cells = []; let idx = 0;
      for (const g of [...new Set(list.map(i => i.group))]) {
        const its = list.filter(i => i.group === g), d = g === RA.SPECIAL_G ? RA.SPECIAL_DESC[sc.k] : RA.GROUP_DESC[g];
        cells.push({ head: true, html: `<div class="pr-ghead" style="--gc:${esc(its[0].gc || '#888')}"><b>${esc(g)}</b> <span>${its.length}</span>${S.desc && d ? `<div class="pr-gdesc">${d}</div>` : ''}</div>` });
        for (const it of its) cells.push({ html: cardHTML(RA, it, idx++) });
      }
      const n = sc.pz.id === '3x3' && FOP.includes(sc.sec) ? 2 : Math.max(1, Math.ceil(cells.length / PER));
      const per = Math.ceil(cells.length / n), chunks = []; let cur = [];
      for (const c of cells) { // chia đều; không để tiêu đề nhóm nằm cuối trang
        cur.push(c);
        if (chunks.length < n - 1 && cur.length >= per) { const carry = []; while (cur.length && cur[cur.length - 1].head) carry.unshift(cur.pop()); chunks.push(cur); cur = carry; }
      }
      if (cur.length) chunks.push(cur);
      // bộ ít thẻ: ít cột hơn để thẻ rộng, dễ đọc
      // thẻ rộng để công thức nằm trên 1 dòng: trang ít thẻ thì ít cột hơn
      const most = Math.max(...chunks.map(c => c.length));
      const maxCols = land ? (most <= 24 ? 3 : 4) : (most <= 16 ? 2 : 3);
      const cols = Math.min(maxCols, Math.max(2, Math.ceil(most / 2)));
      units.push({ sc, meta, is3d, count: list.length, chunks, cols, small: chunks.length === 1 && cells.length <= SMALL });
    }
    // 2) xếp trang: bộ lớn mỗi khúc 1 trang; các bộ nhỏ liền nhau của cùng một khối ghép chung 1 trang (tối đa 3 bộ / 28 ô)
    const pages = [];
    for (const u of units) {
      const last = pages[pages.length - 1];
      // bộ nhỏ ghép vào trang trước nếu cùng khối, trang đó không thuộc bộ nhiều trang và còn chỗ
      if (u.small && last && last.single && last.pz === u.sc.pz && last.blocks.length < 3 && last.cells + u.chunks[0].length <= (last.small ? 28 : 36)) {
        last.blocks.push({ u, ch: u.chunks[0], pi: 0 }); last.cells += u.chunks[0].length; continue;
      }
      u.chunks.forEach((ch, pi) => pages.push({ small: u.small, single: u.chunks.length === 1, pz: u.sc.pz, cells: ch.length, blocks: [{ u, ch, pi }] }));
    }
    const toc = units.map(u => { const ps = pages.map((p, i) => p.blocks.some(b => b.u === u) ? i + 2 : 0).filter(Boolean); return { name: headOf(RA, u.sc), full: u.meta.full || '', count: u.count, from: ps[0], to: ps[ps.length - 1] }; });
    const title = u => `<span contenteditable="true" spellcheck="false" data-head="${esc(u.sc.k)}" title="Bấm để sửa tiêu đề">${esc(headOf(RA, u.sc))}</span>`;
    const grid = (u, ch) => `<div class="pr-pgrid${u.is3d ? "" : " tv"}" style="--c:${u.cols}">${ch.map(c => c.html).join('')}</div>`;
    const html = pages.map((p, i) => {
      const one = p.blocks.length === 1, b0 = p.blocks[0], n = b0.u.chunks.length;
      const head = one
        ? `<h2>${title(b0.u)} <small>${esc(b0.u.meta.full || '')} · ${b0.u.count} công thức</small></h2>${n > 1 ? `<span class="pr-pn">${b0.pi + 1}/${n}</span>` : ''}`
        : `<h2>${esc(p.pz.name)} <small>${p.blocks.map(b => esc(RA.META[b.u.sc.k] ? RA.META[b.u.sc.k].name : b.u.sc.label)).join(' · ')}</small></h2>`;
      const body = one ? grid(b0.u, b0.ch) : p.blocks.map(b => `<div class="pr-blk"><h3 class="pr-blkh">${title(b.u)} <small>${b.u.count} công thức</small></h3>${grid(b.u, b.ch)}</div>`).join('');
      return `<section class="pr-page" data-set="${one ? esc(b0.u.sc.k) : 'p' + i}"><div class="pr-phead">${head}</div><div class="pr-pbody"><div class="pr-pwrap">${body}</div></div></section>`;
    });
    const d = new Date(), date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const total = units.reduce((a, u) => a + u.count, 0);
    const cover = `<section class="pr-page pr-cov"><div class="pr-pbody"><div class="pr-covin">
      <div class="pr-logo big"><i></i><i></i><i></i><i></i></div>
      <h1>${esc(S.title || 'Công thức Rubik')}</h1>
      <p class="pr-covsub">${S.owner ? 'Của <b>' + esc(S.owner) + '</b> · ' : ''}In ngày ${date} · ${total} công thức · Rubik Academy</p>
      ${toc.length ? `<table class="pr-toc">${toc.map(t => `<tr><td>${esc(t.name)} <small>${esc(t.full)}</small></td><td>${t.count} công thức</td><td>trang ${t.from}${t.to > t.from ? '–' + t.to : ''}</td></tr>`).join('')}</table>` : '<p>Chưa chọn mục nào để in.</p>'}
      ${S.legend ? legendHTML() : ''}</div></div></section>`;
    return `<div class="pr-doc paged compact${S.ink ? ' ink' : ''}${land ? ' land' : ''} sz-${S.size}">${cover}${html.join('')}</div>`;
  }
  // co giãn cỡ thẻ (--k) cho nội dung vừa khít trang; gom pha đọc/ghi DOM để tránh layout thrashing
  function fitPages(doc0) {
    const base = { s: 0.85, m: 1, l: 1.15 }[S.size] || 1;
    const bySet = {};
    doc0.querySelectorAll('.pr-page[data-set]').forEach(p => {
      const k = p.dataset.set;
      (bySet[k] = bySet[k] || []).push({ p, body: p.querySelector('.pr-pbody'), els: p.querySelectorAll('.pr-alg,.pr-alt') });
    });
    // công thức giữ trên 1 dòng: dài quá thì thu nhỏ chữ dòng đó (tới 80%), dài nữa mới cho xuống dòng
    const fitLines = els => {
      const n = els.length;
      for (let i = 0; i < n; i++) { els[i].style.removeProperty('--fs'); els[i].classList.remove('wrap'); }
      const ratios = new Float64Array(n);
      for (let i = 0; i < n; i++) { const sw = els[i].scrollWidth; ratios[i] = sw ? els[i].clientWidth / sw : 1; }
      let wrapped = false;
      for (let i = 0; i < n; i++) {
        const r = ratios[i];
        if (r >= 1) continue;
        if (r >= 0.8) els[i].style.setProperty('--fs', (r * 0.98).toFixed(3));
        else { els[i].classList.add('wrap'); els[i].style.setProperty('--fs', '0.85'); wrapped = true; }
      }
      return wrapped;
    };
    const fits = (entry, k) => {
      entry.p.style.setProperty('--k', k);
      const wrapped = fitLines(entry.els);
      const b = entry.body;
      return b.firstElementChild.offsetHeight <= b.clientHeight - 2 && (k <= 0.85 || !wrapped);
    };
    for (const ps of Object.values(bySet)) {
      let best = Infinity;
      for (const entry of ps) { // tìm cỡ lớn nhất còn vừa (chia đôi), tối đa 1.2 × cỡ đã chọn
        let lo = 0.45, hi = 1.2 * base;
        if (fits(entry, hi)) lo = hi; else for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (fits(entry, mid)) lo = mid; else hi = mid; }
        best = Math.min(best, lo);
      }
      ps.forEach(entry => { entry.p.style.setProperty('--k', best.toFixed(3)); fitLines(entry.els); });
    }
  }

  function docHTML(RA) {
    refreshPinMap(RA);
    if (S.layout === 'page') return pagedHTML(RA);
    const secs = sections(RA).filter(sc => S.sets.includes(sc.k));
    // [cột cho sơ đồ nhìn từ trên, cột cho hình 3D] theo khổ giấy + kiểu thẻ.
    // Gọn (hình trái – chữ phải): khổ ngang cỡ vừa 5 cột × ~8 hàng ≈ 40 công thức/trang.
    const COLS = S.layout === 'compact'
      ? (S.orient === 'land' ? { s: [6, 5], m: [5, 4], l: [4, 3] } : { s: [4, 3], m: [3, 3], l: [3, 2] })
      : (S.orient === 'land' ? { s: [8, 6], m: [6, 5], l: [5, 4] } : { s: [6, 5], m: [5, 4], l: [4, 3] });
    const sizeCols = COLS[S.size] || COLS.m;
    let total = 0, body = '';
    secs.forEach((sc, si) => {
      const list = itemsOf(RA, sc);
      const is3d = sc.sec === 'f2l' || sc.sec === 'wv' || sc.pz.id !== '3x3' && !['oll', 'pll'].includes(sc.sec);
      const cols = is3d ? sizeCols[1] : sizeCols[0];
      const meta = RA.META[sc.k] || {};
      let inner = '';
      if (!list.length) inner = `<p class="pr-empty">${sc.cfopCopy && S.onlyDiff ? 'Mọi công thức ở mục này giống hệt 3×3 (chỉ dùng nước mặt ngoài) — xem phần 3×3.' : 'Không có trường hợp nào khớp bộ lọc.'}</p>`;
      const groups = [...new Set(list.map(i => i.group))];
      let idx = 0;
      if (S.layout === 'compact' && list.length) {
        // Gọn: tiêu đề nhóm là 1 ô màu ngay trong lưới, các thẻ chảy liền nhau — nhóm nhỏ không bỏ trống cả hàng
        inner += `<div class="pr-grid" style="--c:${cols}">` + groups.map(g => {
          const its = list.filter(i => i.group === g), d = g === RA.SPECIAL_G ? RA.SPECIAL_DESC[sc.k] : RA.GROUP_DESC[g];
          return `<div class="pr-ghead" style="--gc:${esc(its[0].gc || '#888')}"><b>${esc(g)}</b> <span>${its.length}</span>${S.desc && d ? `<div class="pr-gdesc">${d}</div>` : ''}</div>` +
            its.map(it => cardHTML(RA, it, idx++)).join('');
        }).join('') + '</div>';
      } else for (const g of groups) {
        const its = list.filter(i => i.group === g), d = g === RA.SPECIAL_G ? RA.SPECIAL_DESC[sc.k] : RA.GROUP_DESC[g];
        inner += `<div class="pr-grp"><h3 style="--gc:${esc(its[0].gc || '#888')}">${esc(g)} <span>${its.length}</span></h3>${S.desc && d ? `<p class="pr-gdesc">${d}</p>` : ''}
          <div class="pr-grid" style="--c:${cols}">${its.map(it => cardHTML(RA, it, idx++)).join('')}</div></div>`;
      }
      total += list.length;
      // sang trang mới khi đổi loại khối hoặc khi bộ đủ lớn; các mục nhỏ (4×4/5×5: ký hiệu, tâm, cạnh…) in nối tiếp nhau
      // mặc định: các bộ in nối tiếp (không để trang lửng), chỉ sang trang mới khi đổi loại khối
      const prev = secs[si - 1], np = si && (prev.pz !== sc.pz || (S.pageEach && list.length >= 20));
      body += `<section class="pr-sec${np ? ' np' : ''}">
        <h2><span contenteditable="true" spellcheck="false" data-head="${esc(sc.k)}" title="Bấm để sửa tiêu đề">${esc(headOf(RA, sc))}</span> <small>${esc(meta.full || '')} · ${list.length} công thức</small></h2>
        ${S.intro && meta.intro ? `<div class="pr-intro">${meta.intro}</div>` : ''}${inner}</section>`;
    });
    const d = new Date(), date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const legend = S.legend ? legendHTML() : '';
    return `<div class="pr-doc${S.ink ? ' ink' : ''}${S.orient === 'land' ? ' land' : ''}${S.layout === 'compact' ? ' compact' : ''} sz-${S.size}">
      <header class="pr-cover"><div class="pr-logo"><i></i><i></i><i></i><i></i></div><div>
        <h1>${esc(S.title || 'Công thức Rubik')}</h1>
        <p>${S.owner ? 'Của: <b>' + esc(S.owner) + '</b> · ' : ''}In ngày ${date} · ${total} công thức · Rubik Academy</p></div></header>
      ${legend}${body || '<p class="pr-empty">Chưa chọn mục nào để in.</p>'}</div>`;
  }

  /* ---------- trang cài đặt + xem trước ---------- */
  function pageStyle() {
    let st = document.getElementById('pr-page-style');
    if (!st) { st = document.createElement('style'); st.id = 'pr-page-style'; document.head.appendChild(st); }
    // khổ ngang: lề hẹp hơn để thêm chỗ (đáy chừa 9mm cho số trang)
    st.textContent = '@page{size:A4 ' + (S.orient === 'land' ? 'landscape;margin:8mm' : 'portrait;margin:10mm') + '}';
  }
  function render(view, query) {
    const RA = root.RA, q = new URLSearchParams(query || ''), all = sections(RA);
    exportMode = q.get('export') === '1';
    if (exportMode) S = Object.assign({}, DEF, { names: {}, heads: {} });
    if (q.get('preset') && PRESETS[q.get('preset')]) Object.assign(S, PRESETS[q.get('preset')].fn(all));
    if (q.get('sets')) S.sets = q.get('sets').split(',').filter(k => all.some(x => x.k === k));
    if (exportMode && (q.get('preset') || 'all') === 'all' && !q.get('sets')) S.title = 'Toàn bộ công thức Rubik — 3×3 · 4×4 · 5×5';
    if (q.get('orient')) S.orient = q.get('orient') === 'doc' ? 'port' : 'land';
    if (q.get('layout')) S.layout = { thoang: 'roomy', gon: 'compact' }[q.get('layout')] || 'page';
    const desktop = !!(root.rubikDesktop && root.rubikDesktop.savePDF);
    const byPz = RA.PUZZLES.map(pz => ({ pz, list: all.filter(x => x.pz === pz) })).filter(x => x.list.length);
    const cnt = sc => itemsOf(RA, sc).length;
    view.innerHTML = `
      <div class="pr-wrap${exportMode ? ' exporting' : ''}">
        <aside class="pr-panel no-print">
          <h1>🖨️ In / Xuất PDF</h1>
          <p class="lead" style="font-size:14px">Chọn công thức muốn in, đặt tên theo ý bạn rồi in màu hoặc lưu PDF (khổ A4). Bấm vào <b>tên</b> hay <b>tiêu đề</b> trong bản xem trước để sửa riêng từng cái.</p>
          <div class="pr-btns"><button class="btn pri" id="prpdf">📄 Lưu PDF</button><button class="btn" id="prprint">🖨️ In</button></div>
          <div id="prmsg" class="pr-msg"></div>
          <fieldset><legend>Chọn nhanh</legend><div class="pr-chips">${Object.entries(PRESETS).map(([k, p]) => `<button class="chip" data-preset="${k}">${p.label}</button>`).join('')}</div></fieldset>
          <fieldset><legend>Nội dung</legend>${byPz.map(({ pz, list }) => `<div class="pr-pz"><b>${pz.icon} ${pz.name}</b>${list.map(sc => `<label><input type="checkbox" data-set="${esc(sc.k)}" ${S.sets.includes(sc.k) ? 'checked' : ''}> ${sc.ic} ${esc(sc.label)} <small data-cnt="${esc(sc.k)}"></small></label>`).join('')}</div>`).join('')}
            <label class="pr-sel">Lọc <select id="prfilter">${FILTERS.map(([v, t]) => `<option value="${v}" ${S.filter === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label><input type="checkbox" data-opt="special" ${S.special ? 'checked' : ''}> Kèm trường hợp đặc biệt (parity, lắp sai…)</label>
            <label><input type="checkbox" data-opt="onlyDiff" ${S.onlyDiff ? 'checked' : ''}> 4×4 / 5×5: F2L, OLL, PLL chỉ in công thức khác 3×3</label></fieldset>
          <fieldset><legend>Tên in ra</legend>
            <label class="pr-sel">Tiêu đề <input id="prtitle" maxlength="80" value="${esc(S.title)}"></label>
            <label class="pr-sel">Của <input id="prowner" maxlength="60" placeholder="tên bạn (không bắt buộc)" value="${esc(S.owner)}"></label>
            ${NAME_MODES.map(([v, t, ex]) => `<label><input type="radio" name="prname" value="${v}" ${S.nameMode === v ? 'checked' : ''}> ${t}${ex ? ` <small>vd: ${esc(ex)}</small>` : ''}</label>`).join('')}
            <label class="pr-sel pr-tpl ${S.nameMode === 'tpl' ? '' : 'off'}">Mẫu <input id="prtpl" value="${esc(S.tpl)}"></label>
            <p class="pr-hint">Mẫu dùng các ô: <code>{ten}</code> OLL 27 · <code>{so}</code> 27 · <code>{bietdanh}</code> Sune · <code>{nhom}</code> Chữ thập (OCLL) · <code>{rieng}</code> tên bạn đặt khi ghim · <code>{stt}</code> số thứ tự · <code>{khoi}</code> 3×3</p>
            <button class="btn" id="prreset" style="margin-top:6px">↺ Xoá các tên / tiêu đề đã sửa tay <span id="prnedit"></span></button></fieldset>
          <fieldset><legend>Trình bày</legend>
            <div class="pr-orient"><span>Khổ giấy</span><label><input type="radio" name="prorient" value="land" ${S.orient === 'land' ? 'checked' : ''}> ▭ Ngang</label><label><input type="radio" name="prorient" value="port" ${S.orient !== 'land' ? 'checked' : ''}> ▯ Dọc</label></div>
            <div class="pr-lay"><span>Kiểu trình bày</span>${[['page', 'Theo trang', 'mỗi bộ trang riêng, căn giữa; F2L/OLL/PLL mỗi bộ 2 trang'], ['compact', 'Gọn', 'in nối tiếp, ít giấy nhất'], ['roomy', 'Thoáng', 'thẻ to, hình phía trên']].map(([v, t, d]) => `<label><input type="radio" name="prlayout" value="${v}" ${S.layout === v ? 'checked' : ''}> <b>${t}</b> <small>— ${d}</small></label>`).join('')}</div>
            <label class="pr-sel">Cỡ thẻ <select id="prsize"><option value="s" ${S.size === 's' ? 'selected' : ''}>Nhỏ (nhiều thẻ/trang)</option><option value="m" ${S.size === 'm' ? 'selected' : ''}>Vừa</option><option value="l" ${S.size === 'l' ? 'selected' : ''}>Lớn (dễ đọc)</option></select></label>
            ${[['desc', 'Mô tả nhận dạng (nhóm + tình huống 4×4/5×5)'], ['intro', 'Lời giới thiệu mỗi bộ'], ['alts', 'Các cách giải khác (tối đa 2)'], ['notes', 'Ghi chú của tôi (khi ghim)'], ['legend', 'Bảng ký hiệu ở trang đầu'], ['pageEach', 'Mỗi bộ lớn bắt đầu trang mới (dễ tách, nhưng có trang lửng)'], ['ink', 'Tiết kiệm mực (thân khối màu xám)']].map(([k, t]) => `<label><input type="checkbox" data-opt="${k}" ${S[k] ? 'checked' : ''}> ${t}</label>`).join('')}</fieldset>
          <p class="pr-hint">🎨 <b>In màu:</b> trong hộp thoại in, chọn <b>Màu</b> (không chọn Đen trắng) và bật <b>Đồ hoạ nền / Background graphics</b>. ${desktop ? 'Nút "Lưu PDF" lưu thẳng ra file đã giữ màu.' : 'Muốn ra file PDF: bấm In rồi chọn máy in "Lưu dưới dạng PDF". Nếu hộp thoại in không tự đổi hướng giấy (vd Safari trên iPhone), chọn tay <b>Hướng: Ngang / Dọc</b> cho khớp.'}</p>
        </aside>
        <div class="pr-preview" id="prdoc"></div>
      </div>`;
    const doc = $('#prdoc');
    const draw = () => {
      pageStyle();
      doc.innerHTML = docHTML(RA);
      if (S.layout === 'page') { const d0 = doc.firstElementChild; d0.style.zoom = ''; fitPages(d0); }
      view.querySelectorAll('[data-cnt]').forEach(el => { const sc = all.find(x => x.k === el.dataset.cnt); el.textContent = '(' + cnt(sc) + ')'; });
      const n = Object.keys(S.names).length + Object.keys(S.heads).length; $('#prnedit').textContent = n ? '(' + n + ')' : '';
      fit();
      root.__printReady = true;
    };
    // màn hình hẹp (điện thoại): thu nhỏ nguyên tờ A4 cho vừa thay vì bóp bố cục — khi in vẫn là cỡ thật
    const fit = () => { const d = doc.firstElementChild; if (!d || exportMode) return; d.style.zoom = ''; const w = doc.clientWidth - 16; d.style.zoom = d.offsetWidth > w ? (w / d.offsetWidth).toFixed(3) : ''; };
    if (!root.__prFit) {
      root.__prFit = true;
      let fitRaf = 0;
      root.addEventListener('resize', () => {
        if (fitRaf) return;
        fitRaf = requestAnimationFrame(() => {
          fitRaf = 0;
          const d = $('#prdoc');
          if (d) { const x = d.firstElementChild; if (x) { x.style.zoom = ''; const w = d.clientWidth - 16; x.style.zoom = x.offsetWidth > w ? (w / x.offsetWidth).toFixed(3) : ''; } }
        });
      });
    }
    let tm = 0; const redraw = () => { clearTimeout(tm); tm = setTimeout(() => { saveS(); draw(); }, 120); };
    // sửa tên / tiêu đề ngay trên bản xem trước
    doc.addEventListener('input', e => {
      const t = e.target, txt = t.textContent.trim();
      if (t.dataset.key) { if (txt) S.names[t.dataset.key] = txt; else delete S.names[t.dataset.key]; }
      if (t.dataset.head) { if (txt) S.heads[t.dataset.head] = txt; else delete S.heads[t.dataset.head]; }
      saveS(); const n = Object.keys(S.names).length + Object.keys(S.heads).length; $('#prnedit').textContent = n ? '(' + n + ')' : '';
    });
    doc.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.isContentEditable) { e.preventDefault(); e.target.blur(); } });
    doc.addEventListener('focusout', e => { if (e.target.isContentEditable && !e.target.textContent.trim()) redraw(); }); // xoá trắng → về tên mặc định
    const panel = view.querySelector('.pr-panel');
    panel.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.set) { S.sets = t.checked ? [...new Set([...S.sets, t.dataset.set])] : S.sets.filter(k => k !== t.dataset.set); S.sets = all.map(x => x.k).filter(k => S.sets.includes(k)); }
      if (t.dataset.opt) S[t.dataset.opt] = t.checked;
      if (t.id === 'prfilter') S.filter = t.value;
      if (t.id === 'prsize') S.size = t.value;
      if (t.name === 'prorient') S.orient = t.value;
      if (t.name === 'prlayout') S.layout = t.value;
      if (t.name === 'prname') { S.nameMode = t.value; panel.querySelector('.pr-tpl').classList.toggle('off', t.value !== 'tpl'); }
      redraw();
    });
    panel.addEventListener('input', e => {
      if (e.target.id === 'prtitle') S.title = e.target.value;
      if (e.target.id === 'prowner') S.owner = e.target.value;
      if (e.target.id === 'prtpl') S.tpl = e.target.value;
      if (['prtitle', 'prowner', 'prtpl'].includes(e.target.id)) redraw();
    });
    panel.addEventListener('click', e => {
      const p = e.target.closest('[data-preset]');
      if (p) { Object.assign(S, PRESETS[p.dataset.preset].fn(all)); saveS(); render(view, ''); return; }
      if (e.target.closest('#prreset')) { if (confirm('Xoá mọi tên và tiêu đề bạn đã sửa tay trong bản in?')) { S.names = {}; S.heads = {}; saveS(); draw(); } }
    });
    const msg = t => { $('#prmsg').innerHTML = t; };
    $('#prprint').onclick = () => window.print();
    $('#prpdf').onclick = async () => {
      if (!desktop) { msg('Trong hộp thoại in, chọn máy in <b>"Lưu dưới dạng PDF"</b> (Save as PDF) và bật <b>Đồ hoạ nền</b> để giữ màu.'); setTimeout(() => window.print(), 300); return; }
      msg('Đang tạo PDF…');
      const name = (S.title || 'Cong-thuc-Rubik').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'Cong-thuc-Rubik';
      try {
        const r = await root.rubikDesktop.savePDF({ name });
        msg(r && r.path ? '✅ Đã lưu: <code>' + esc(r.path) + '</code>' : 'Đã huỷ.');
      } catch (err) { msg('❌ Không lưu được PDF: ' + esc(err && err.message || err)); }
    };
    root.__printReady = false;
    draw();
  }

  root.PrintPage = { render };
})(window);
