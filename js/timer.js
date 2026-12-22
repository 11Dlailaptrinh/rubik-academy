/* Bộ bấm giờ kiểu speedcubing: giữ Space / chạm giữ → thả để chạy, bấm bất kỳ để dừng.
   Lưu mọi lượt giải (thời gian, phạt, xáo trộn, ngày giờ) trong localStorage của thiết bị. */
(function (root) {
  'use strict';
  const C = root.Cube, R = root.Render;
  const KEY = 'rubik-timer-v1', HOLD_MS = 300;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- dữ liệu ---------- */
  const db = (() => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return { solves: Array.isArray(o.solves) ? o.solves : [], insp: !!o.insp, pz: '3x3', sm: !!o.sm, smDev: o.smDev || '', scAuto: o.scAuto !== false }; } catch (e) { return { solves: [], insp: false, pz: '3x3', sm: false, smDev: '', scAuto: true }; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* bỏ qua */ } };

  /* ---------- xáo trộn (WCA notation, random-move) ---------- */
  const AX = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
  function scramble(pz) {
    const len=20;
    const bases = ['U', 'D', 'R', 'L', 'F', 'B'];
    const out = []; let run = []; // các nước liên tiếp cùng trục
    while (out.length < len) {
      const b = bases[Math.floor(Math.random() * bases.length)], ax = AX[b[0]];
      if (run.length && AX[run[0][0]] === ax) { if (run.includes(b)) continue; run.push(b); } else run = [b];
      out.push(b + ['', "'", '2'][Math.floor(Math.random() * 3)]);
    }
    return out.join(' ');
  }
  const stateOf = (_,scr) => C.applyAlg(C.solved(),scr);

  /* ---------- thống kê ---------- */
  const val = s => s.p === -1 ? Infinity : s.t + (s.p || 0);
  const fmt = ms => {
    if (ms === Infinity) return 'DNF';
    if (ms == null || isNaN(ms)) return '–';
    const cs = Math.floor(ms / 10), m = Math.floor(cs / 6000), sec = (cs % 6000) / 100;
    return m ? m + ':' + sec.toFixed(2).padStart(5, '0') : sec.toFixed(2);
  };
  const fmtSolve = s => s.p === -1 ? 'DNF' + ' (' + fmt(s.t) + ')' : fmt(val(s)) + (s.p ? '+' : '');
  // trung bình kiểu WCA: bỏ 5% tốt nhất và tệ nhất (ao5, ao12: mỗi đầu 1 lượt)
  function avgVals(vals, start, n) {
    if (!n) return null;
    const trim = n <= 3 ? 0 : Math.ceil(n * 0.05);
    const v = vals.slice(start, start + n).sort((a, b) => a - b);
    let sum = 0;
    for (let i = trim; i < n - trim; i++) {
      if (v[i] === Infinity) return Infinity;
      sum += v[i];
    }
    return sum / (n - 2 * trim);
  }
  function avg(list) { return avgVals(list.map(val), 0, list.length); }
  const aoAtVals = (vals, i, n) => i + 1 >= n ? avgVals(vals, i + 1 - n, n) : null;
  function bestAoVals(vals, n) { let b = null; for (let i = n - 1; i < vals.length; i++) { const a = aoAtVals(vals, i, n); if (a != null && (b == null || a < b)) b = a; } return b; }
  const two = n => String(n).padStart(2, '0');
  const fmtDate = d => { const x = new Date(d); return `${two(x.getDate())}/${two(x.getMonth() + 1)}/${x.getFullYear()} ${two(x.getHours())}:${two(x.getMinutes())}:${two(x.getSeconds())}`; };

  /* ---------- widget ---------- */
  let active = null; // chỉ một bộ bấm giờ hoạt động tại một thời điểm
  function mount(el, opts) {
    opts = opts || {};
    if (active) active.destroy();
    const full = !!opts.full;
    let scr = scramble(db.pz), phase = 'idle', t0 = 0, raf = 0, holdTimer = 0, inspT0 = 0, inspPen = 0, keyHeld = false, sel = null, histLimit = 100;
    const listWithIdx = () => {
      const out = [];
      for (let i = 0; i < db.solves.length; i++) { const s = db.solves[i]; if ((s.z || '3x3') === db.pz) out.push({ s, idx: i }); }
      return out;
    };
    const list = () => db.solves.filter(s => (s.z || '3x3') === db.pz);

    el.innerHTML = `<div class="tm ${full ? 'tm-full' : ''}">
      <div class="tm-head">
        <h2 class="tm-title">Bấm giờ</h2>
        <label class="tm-opt"><input type="checkbox" id="tminsp"> Quan sát 15s</label>
        <div class="tm-hw">
          ${root.Stackmat ? '<button class="btn sm tm-smbtn" id="tmsm" title="Dùng timer SpeedStacks (G5, G4, Pro…) cắm dây vào cổng micro / line-in">Speed Stack</button>' : ''}
          ${root.BtTimer ? '<button class="btn sm tm-btbtn" id="tmbt" title="Kết nối Bluetooth Timer (GAN Smart Timer, GAN Halo, QiYi Smart Timer)">BT Timer</button>' : ''}
          ${root.SmartCube ? '<button class="btn sm tm-scbtn" id="tmsc" title="Kết nối Smart Cube Bluetooth (GAN, Giiker, GoCube, QiYi, MoYu) — ghi trực tiếp nước đi">Smart Cube</button>' : ''}
        </div>
      </div>
      <div class="tm-smbar" id="tmsmbar" hidden><span class="tm-smst" id="tmsmst"></span>
        <label>Cổng vào <select id="tmsmdev"><option value="">Mặc định</option></select></label>
        <button class="btn sm" id="tmsmhelp">Cách nối dây</button></div>
      <div class="tm-smbar" id="tmbtbar" hidden><span class="tm-smst" id="tmbtst"></span>
        <button class="btn sm" id="tmbthelp">Hướng dẫn</button>
        <button class="btn sm" id="tmbtdc">Ngắt kết nối</button></div>
      <div class="tm-smbar" id="tmscbar" hidden><span class="tm-smst" id="tmscst"></span>
        <label><input type="checkbox" id="tmscauto"> Tự bấm giờ khi xoay</label>
        <button class="btn sm" id="tmscarm" title="Chờ nước xoay đầu tiên trên Smart Cube để tự động bắt đầu đếm giờ">Chờ xoay · CFOP</button>
        <button class="btn sm" id="tmscsync" title="Đặt trạng thái khối ảo về đã giải">↺ Đã giải</button>
        <a class="btn sm" href="#/3x3/smart" style="text-decoration:none">🧊 Mở Smart Cube</a>
        <button class="btn sm" id="tmscdc">Ngắt</button></div>
      <div class="tm-scr"><code id="tmscr"></code><span class="tm-scrbtns"><button class="btn sm" id="tmnext" title="Xáo trộn khác">↻ Mới</button></span></div>
      <div class="tm-sc-live" id="tmsclive" hidden></div>
      <div class="tm-main">
        <div class="tm-pad" id="tmpad" tabindex="0" aria-label="Vùng bấm giờ">
          <div class="tm-time" id="tmtime">0.00</div>
          <div class="tm-hint" id="tmhint"></div>
          <div class="tm-last" id="tmlast"></div>
        </div>
        <div class="tm-preview" id="tmprev" title="Khối sau khi xáo trộn (mặt trước và mặt sau)"><canvas id="tmcv1"></canvas><canvas id="tmcv2"></canvas></div>
      </div>
      <div id="cfop-report" aria-live="polite"></div>
      <div class="tm-stats" id="tmstats"></div>
      <div class="tm-hist" id="tmhist"></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const pad = $('#tmpad'), timeEl = $('#tmtime'), hint = $('#tmhint');
    $('#tminsp').checked = db.insp;
    $('#tminsp').onchange = e => { db.insp = e.target.checked; save(); setHint(); e.target.blur(); };
    const isTouch = matchMedia('(pointer: coarse)').matches;
    const SM = root.Stackmat, BT = root.BtTimer, SC = root.SmartCube;
    const smOn = () => !!(SM && db.sm);
    const btOn = () => !!(BT && BT.status.connected);
    const scOn = () => !!(SC && SC.status.connected);
    const setHint = () => {
      if (phase === 'scwait') { hint.textContent = '🧊 Đang chờ — xoay bất kỳ mặt nào trên Smart Cube để bắt đầu bấm giờ (tự dừng khi giải xong)'; return; }
      if (phase !== 'idle') { hint.textContent = ''; return; }
      if (btOn()) { hint.textContent = (db.insp ? 'Bấm Space (hoặc chạm vào đây) để quan sát 15s · ' : '') + 'Đặt 2 tay lên Bluetooth Timer, đèn xanh thì nhấc tay để chạy'; return; }
      if (smOn()) { hint.textContent = (db.insp ? 'Bấm Space (hoặc chạm vào đây) để bắt đầu 15 giây quan sát · ' : '') + 'Đặt 2 tay lên Speed Stack, đèn xanh thì nhấc tay để bắt đầu'; return; }
      hint.textContent = (isTouch ? 'Chạm giữ vùng này, thả tay để bắt đầu' : 'Giữ phím Space rồi thả để bắt đầu · bấm phím bất kỳ để dừng') + (db.insp ? ' (có 15 giây quan sát)' : '') + (scOn() && db.scAuto && db.pz === '3x3' ? ' · Smart Cube tự dừng khi giải xong' : '');
    };

    function drawScr() {
      $('#tmscr').textContent = scr;
      drawPreview();
    }
    function drawPreview() {
      const liveCube = scOn() && db.pz === '3x3';
      const prevEl = $('#tmprev');
      if (prevEl) prevEl.title = liveCube ? 'Smart Cube trực tiếp (mặt trước và mặt sau)' : 'Khối sau khi xáo trộn (mặt trước và mặt sau)';
      const st = liveCube ? SC.state : stateOf(db.pz, scr);
      const N = 3, D = Math.PI / 180;
      const colorFn = liveCube && SC.status.orient === 'wca' ? s => SC.WCA_COLORS[s.c] : undefined;
      [['#tmcv1', -38, 30], ['#tmcv2', 142, -30]].forEach(([id, yaw, pitch]) => {
        const cv = $(id); if (!cv) return;
        const ctx = R.setupCanvas(cv, 120, 110);
        R.drawCube(ctx, st, { cx: 60, cy: 56, scale: 110 * 0.2, persp: 9, yaw: yaw * D, pitch: pitch * D, N, colorFn });
      });
    }
    function newScr() { scr = scramble(db.pz); drawScr(); }
    $('#tmnext').onclick = () => { if (phase === 'idle') newScr(); };

    /* --- trạng thái bấm giờ --- */
    const setPhase = p => {
      if (p === phase && pad.dataset.ph === p) return;
      phase = p; pad.dataset.ph = p;
      if($('#tmscarm'))$('#tmscarm').textContent=p==='scwait'?'Hủy chờ':'Chờ xoay · CFOP';
      document.body.classList.toggle('timing', p === 'running' || p === 'inspect' || p === 'ihold' || p === 'iready');
      setHint();
    };
    function tick() {
      if (phase === 'running') timeEl.textContent = fmt(performance.now() - t0);
      else if (phase === 'inspect' || phase === 'ihold' || phase === 'iready') {
        const e = (performance.now() - inspT0) / 1000;
        timeEl.textContent = e < 15 ? String(Math.ceil(15 - e)) : e < 17 ? '+2' : 'DNF';
      } else return;
      raf = requestAnimationFrame(tick);
    }
    function press() { // bắt đầu giữ
      if (phase === 'running') return stop();
      if (phase === 'idle' || phase === 'inspect') {
        const insp = phase === 'inspect';
        if (!insp) timeEl.textContent = db.insp ? '15' : '0.00';
        setPhase(insp ? 'ihold' : 'hold');
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => { if (phase === 'hold') setPhase('ready'); else if (phase === 'ihold') setPhase('iready'); }, db.insp && !insp ? 0 : HOLD_MS);
      }
    }
    function release() { // thả tay
      clearTimeout(holdTimer);
      if (phase === 'ready') {
        if (db.insp) { inspT0 = performance.now(); setPhase('inspect'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); return; }
        start(0);
      } else if (phase === 'iready') {
        const e = (performance.now() - inspT0) / 1000; start(e >= 17 ? -1 : e >= 15 ? 2000 : 0);
      } else if (phase === 'hold') { setPhase('idle'); }
      else if (phase === 'ihold') setPhase('inspect');
    }
    let solveMoves = [], finishedMoves=[], firstTurnStart=false, interrupted=false;
    const stats=root.TurnStats;
    // Older solves have move strings and stage times but no timestamps per turn.
    // Rebuild counts without changing the original history or inventing pair times.
    const restored=new WeakMap();
    function analysis(s){
      if(!s?.m||s.pairs||!s.splits?.length||s.incomplete)return s;
      if(restored.has(s))return restored.get(s);
      const raw=s.m.trim().split(/ +/);
      if(!raw.every(m=>/^[URFDLB]['2]?$/.test(m)))return s;
      const records=raw.map((move,i)=>({move,ts:0,solved:i===raw.length-1}));
      const result=stats.analyze(records,0,0,false);
      if(!result)return s;
      const moves=stats.turns(records);
      const restoredSolve={...s,m:moves.map(r=>r.move).join(' '),turnCount:moves.length,
        splits:result.splits.map((x,i)=>({...x,ms:s.splits[i].ms})),
        pairs:result.pairs.map(x=>({...x,ms:x.count?null:0})),legacy:true};
      restored.set(s,restoredSolve);
      return restoredSolve;
    }
    function moveSummary(s){
      const n=s.turnCount??s.m.split(' ').length;
      const speed=stats.rate(n,s.before||s.after?s.span:s.t,false);
      return n+' nước'+(s.incomplete?' · thiếu dữ liệu':speed?' · '+speed.toFixed(2)+' TPS':'');
    }
    function start(pen,firstTurn=false,stamp=performance.now()) { interrupted=!!SC?.status.syncWarning; $('#cfop-report').replaceChildren(); solveMoves = []; firstTurnStart=firstTurn; inspPen = pen; t0 = stamp; setPhase('running'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    function stop(tm,autoSolved=false) { // tm: thời gian chính xác do Speed Stack / BT Timer gửi về
      const stopAt=performance.now();
      const measure=solveMoves.length?stats.measure(solveMoves,t0,firstTurnStart):null;
      const t=autoSolved?measure.end:typeof tm==='number'?tm:Math.round(stopAt-t0);
      cancelAnimationFrame(raf);
      if(autoSolved&&t<=0){
        cancel();
        $('#tmlast').textContent='Chưa đủ mốc thời gian để lưu lượt giải.';
        $('#cfop-report').replaceChildren();
        return;
      }
      const prevBest = Math.min(...list().map(val));
      const s = { t, p: inspPen, s: scr, d: Date.now(), z: db.pz };
      if (solveMoves.length && db.pz === '3x3') {
        const {counted,clock,estimated,span}=measure;
        s.clock=clock;
        s.estimated=estimated;
        s.span=span;
        s.at=counted.map(r=>r.at);
        s.doubles=counted.flatMap((r,i)=>r.first&&/^[URFDLB]2$/.test(r.move)?[[i,r.at-r.first.at]]:[]);
        s.raw=solveMoves.map(r=>r.move).join(' ');
        s.host=solveMoves.map(r=>Math.round(r.ts-solveMoves[0].ts));
        if(solveMoves.some(r=>Number.isFinite(r.cubeMs)))s.device=solveMoves.map(r=>r.cubeMs??null);
        s.ends=counted.map(r=>r.index);
        s.m=counted.map(r=>r.move).join(' ');
        s.turnCount=counted.length;
        s.firstTurn=firstTurnStart;
        s.incomplete=interrupted||!!SC.status.syncWarning;
        if(!s.incomplete){
          // Separate time outside the sensor interval from the four CFOP steps.
          const before=Math.max(0,measure.end-span);
          if(measure.end<=t&&span>0){
            s.before=before;s.after=t-measure.end;
            const relative={...measure,counted:counted.map(r=>({...r,at:r.at-before,
              first:r.first?{...r.first,at:r.first.at-before}:undefined}))};
            Object.assign(s,stats.analyze(solveMoves,span,0,true,relative));
          }else{
            s.estimated=true;
            Object.assign(s,stats.analyze(solveMoves,t,t0,firstTurnStart,measure));
          }
        }
      }
      if(measure)finishedMoves=measure.counted;
      solveMoves = [];
      db.solves.push(s); save();
      setPhase('idle'); timeEl.textContent = fmtSolve(s);
      const tps = s.m && t > 0 ? ` · <span>${moveSummary(s)}</span>` : '';
      $('#tmlast').innerHTML = (val(s) < prevBest && list().length > 1 ? '<span class="tm-pb">🎉 Kỷ lục mới!</span>' : '') + (tps ? `<span class="tm-scinfo">${tps}</span>` : '');
      sel = s; newScr(); drawStats(); updateScLive();
    }
    function cancel() { clearTimeout(holdTimer); cancelAnimationFrame(raf); smRun = false; btRun = false; solveMoves = []; setPhase('idle'); timeEl.textContent = '0.00'; }

    /* --- Speed Stack (Stackmat) qua dây cắm: thời gian lấy thẳng từ timer --- */
    let smRun = false, smPrev = '', smOff = null, smDevDone = false;
    const inInsp = () => phase === 'inspect' || phase === 'ihold' || phase === 'iready';
    function smPacket(p) {
      const st = p.status, prev = smPrev; smPrev = st;
      if (st === ' ') { // timer đang chạy
        if (phase !== 'running') {
          // chỉ bắt đầu lượt mới khi thấy timer vừa xuất phát (tránh bắt giữa chừng lúc mới cắm dây)
          if (!(prev && 'ACLRI'.includes(prev)) && p.time > 1000) return;
          let pen = 0; if (inInsp()) { const e = (performance.now() - inspT0) / 1000; pen = e >= 17 ? -1 : e >= 15 ? 2000 : 0; }
          smRun = true; start(pen);
        }
        t0 = performance.now() - p.time; // đồng bộ lại theo từng gói, hiển thị mượt giữa các gói
        return;
      }
      if (st === 'S') { if (phase === 'running' && smRun) { smRun = false; stop(p.time); } return; }
      if (phase === 'running') return;
      const insp = inInsp();
      if (st === 'A') { setPhase(insp ? 'iready' : 'ready'); if (!insp) timeEl.textContent = '0.00'; }
      else if (st === 'C' || st === 'L' || st === 'R') setPhase(insp ? 'ihold' : 'hold');
      else if (st === 'I') setPhase(insp ? 'inspect' : 'idle');
    }
    function smBar() {
      const btn = $('#tmsm'); if (!btn) return;
      const st = SM.status, bar = $('#tmsmbar'), el2 = $('#tmsmst');
      btn.classList.toggle('on', !!db.sm); bar.hidden = !db.sm; setHint();
      if (!db.sm) return;
      const [cls, txt] = st.error ? ['bad', st.error] : !st.on ? ['wait', 'Đang mở cổng âm thanh…'] : st.signal ? ['ok', 'Đã kết nối Speed Stack'] : ['wait', 'Đang chờ tín hiệu — bật timer và cắm dây vào cổng micro'];
      el2.className = 'tm-smst ' + cls; el2.textContent = txt;
      if (st.on && !smDevDone) { smDevDone = true; smDevices(); } // tên cổng chỉ đọc được sau khi đã cho phép micro
    }
    async function smDevices() {
      const ds = await SM.devices();
      if (active !== api) return;
      const sel = $('#tmsmdev'); if (!sel) return;
      sel.innerHTML = '<option value="">Mặc định</option>' + ds.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Cổng vào ' + (i + 1))}</option>`).join('');
      sel.value = ds.some(d => d.deviceId === db.smDev) ? db.smDev : '';
    }
    if (SM) {
      smOff = SM.on((type, p) => { if (type === 'packet') smPacket(p); else smBar(); });
      $('#tmsm').onclick = e => { e.currentTarget.blur(); if (phase === 'running') return; db.sm = !db.sm; save(); if (db.sm) { if (BT && BT.status.connected) BT.disconnect(); SM.start(db.smDev); } else { SM.stop(); cancel(); } smBar(); };
      $('#tmsmdev').onchange = e => { db.smDev = e.target.value; save(); SM.start(db.smDev); };
      $('#tmsmhelp').onclick = () => alert('Nối Speed Stack G5 với máy tính:\n\n' +
        '1. Dùng dây data 3.5 mm của SpeedStacks (hoặc dây âm thanh 3.5 mm đực–đực) cắm từ cổng data của timer vào cổng MICRO / LINE-IN của máy tính.\n' +
        '   • Laptop chỉ có 1 lỗ tai nghe (combo 4 khấc): cần thêm bộ chia tai nghe/micro, cắm vào nhánh MIC.\n' +
        '   • Máy không có lỗ mic: dùng card âm thanh USB có cổng mic.\n' +
        '2. Bật timer. Thanh trạng thái sẽ báo "Đã kết nối Speed Stack" khi nhận được tín hiệu.\n' +
        '3. Nếu vẫn "Đang chờ tín hiệu": chọn đúng "Cổng vào" ở bên cạnh, tắt các hiệu ứng micro (khử ồn) trong cài đặt âm thanh, tăng âm lượng micro, và kiểm tra Windows cho phép ứng dụng dùng micro (Cài đặt → Quyền riêng tư → Micro).\n\n' +
        'Cách dùng: đặt 2 tay lên timer, chờ đèn xanh rồi nhấc tay để chạy; đặt tay xuống để dừng — thời gian (đến 1/1000 giây) được ghi tự động. Bấm Reset trên timer trước lượt kế tiếp.');
      smBar(); if (db.sm) SM.start(db.smDev);
    }

    /* --- Bluetooth Timer (GAN Smart Timer / GAN Halo / QiYi Smart Timer) --- */
    let btRun = false, btOff = null;
    function btEvent(ev) {
      if (!ev) return;
      const st = ev.state;
      if (st === 'disconnect') { if (btRun) cancel(); btBar(); return; }
      if (st === 'running') {
        if (phase !== 'running') {
          let pen = 0; if (inInsp()) { const e = (performance.now() - inspT0) / 1000; pen = e >= 17 ? -1 : e >= 15 ? 2000 : 0; }
          btRun = true; start(pen);
        }
        return;
      }
      if (st === 'stopped') {
        if (phase === 'running' && btRun) { btRun = false; stop(typeof ev.time === 'number' && ev.time > 0 ? ev.time : undefined); }
        return;
      }
      if (phase === 'running') return;
      const insp = inInsp();
      if (st === 'ready') { setPhase(insp ? 'iready' : 'ready'); if (!insp) timeEl.textContent = '0.00'; }
      else if (st === 'hands') setPhase(insp ? 'ihold' : 'hold');
      else if (st === 'hands_off' || st === 'reset' || st === 'idle' || st === 'finished') setPhase(insp ? 'inspect' : 'idle');
      else if (st === 'inspect' && phase === 'idle') { inspT0 = performance.now(); setPhase('inspect'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    }
    function btBar() {
      const btn = $('#tmbt'); if (!btn || !BT) return;
      const st = BT.status, bar = $('#tmbtbar'), el2 = $('#tmbtst');
      const show = st.connecting || st.connected || !!st.error;
      btn.classList.toggle('on', st.connected || st.connecting);
      bar.hidden = !show;
      setHint();
      if (!show) return;
      const [cls, txt] = st.error ? ['bad', st.error] : st.connecting ? ['wait', 'Đang kết nối Bluetooth Timer…'] : ['ok', 'Đã kết nối ' + (st.name || 'Bluetooth Timer')];
      el2.className = 'tm-smst ' + cls; el2.textContent = txt;
      $('#tmbtdc').hidden = !st.connected;
    }
    if (BT) {
      btOff = BT.on((type, data) => { if (type === 'event') btEvent(data); else btBar(); });
      $('#tmbt').onclick = e => {
        e.currentTarget.blur();
        if (phase === 'running') return;
        if (BT.status.connected || BT.status.connecting) { BT.disconnect(); return; }
        if (db.sm && SM) { db.sm = false; save(); SM.stop(); smBar(); }
        BT.connect();
      };
      $('#tmbtdc').onclick = () => { BT.disconnect(); cancel(); };
      $('#tmbthelp').onclick = () => alert('Kết nối Bluetooth Timer (GAN Smart Timer, GAN Halo, QiYi Smart Timer):\n\n' +
        '1. Bật Bluetooth trên máy tính / điện thoại và bật nguồn timer.\n' +
        '2. Đóng các app khác đang giữ kết nối với timer (vd CubeStation, QiYi Smart Player).\n' +
        '3. Bấm nút "BT Timer" và chọn tên timer trong danh sách.\n' +
        '4. Đặt 2 tay lên timer, chờ đèn xanh rồi nhấc tay để chạy — thời gian chính xác tới 1/1000 giây được ghi tự động.\n\n' +
        'Lưu ý: Trình duyệt web hỗ trợ Chrome / Edge (Windows, macOS, Android) hoặc Bluefy (iPhone). App desktop hỗ trợ trực tiếp.');
      btBar();
    }

    /* --- Smart Cube Bluetooth (ghi trực tiếp chuyển động khối) --- */
    let scOff = null;
    function scBar() {
      const btn = $('#tmsc'); if (!btn || !SC) return;
      const st = SC.status, bar = $('#tmscbar'), el2 = $('#tmscst'), live = $('#tmsclive');
      const show = st.connecting || st.connected || !!st.error;
      btn.classList.toggle('on', st.connected || st.connecting);
      bar.hidden = !show;
      live.hidden = !(st.connected && db.pz === '3x3');
      setHint();
      if (show) {
        const bat = st.battery != null ? ` · 🔋${st.battery}%` : '';
        const [cls, txt] = st.error ? ['bad', st.error] : st.connecting ? ['wait', 'Đang kết nối Smart Cube…'] : ['ok', `Smart Cube: ${st.name} (${st.protocol})${bat}`];
        el2.className = 'tm-smst ' + (st.syncWarning ? 'bad' : cls); el2.textContent = st.syncWarning || txt;
        $('#tmscdc').hidden = !st.connected;
        $('#tmscauto').checked = db.scAuto;
        $('#tmscarm').hidden = !(st.connected && db.pz === '3x3' && !smOn() && !btOn());
      }
      if (st.connected && db.pz === '3x3') updateScLive();
      drawPreview();
    }
    function updateScLive() {
      const live = $('#tmsclive'); if (!live || !scOn() || db.pz !== '3x3') return;
      const turns=phase==='running'&&solveMoves.length?stats.measure(solveMoves,t0,firstTurnStart).counted:
        phase==='idle'?finishedMoves:[];
      const recent=turns.slice(-20).map(r=>r.move);
      const badge = SC.status.solved ? '<span class="sc-badge ok">Đã giải ✓</span>' : '<span class="sc-badge">Đang xoay</span>';
      live.innerHTML = `${badge} <b>${turns.length} nước</b> <code>${esc(recent.join(' ') || 'Chưa có nước trong lượt giải')}</code>`;
    }
    let previewFrame=0;
    function onScMove(rec) {
      // Keep rendering out of the Bluetooth callback, especially during bursts.
      if(!previewFrame)previewFrame=requestAnimationFrame(()=>{
        previewFrame=0;drawPreview();updateScLive();
      });
      if(phase!=='running'){
        finishedMoves=[];
        if(smOn()||btOn())return;
        if(phase==='scwait')start(0,true,rec.ts);
        else if(db.scAuto&&inInsp()){
          const e=(rec.ts-inspT0)/1000;
          start(e>=17?-1:e>=15?2000:0,true,rec.ts);
        }else return;
      }
      solveMoves.push(rec);
      if((db.scAuto||firstTurnStart)&&!smOn()&&!btOn()&&rec.solved)stop(undefined,true);
    }
    if (SC) {
      scOff = SC.on((type, data) => {
        if(phase==='running'&&(type==='reset'||!SC.status.connected||SC.status.syncWarning))interrupted=true;
        if (type === 'move') onScMove(data);
        else if (type === 'reset') {finishedMoves=[];scBar();}
        else scBar();
      });
      $('#tmsc').onclick = e => {
        e.currentTarget.blur();
        if (SC.status.connected || SC.status.connecting) { SC.disconnect(); return; }
        SC.connect();
      };
      $('#tmscauto').onchange = e => { db.scAuto = e.target.checked; if(phase==='scwait')setPhase('idle'); save(); scBar(); e.target.blur(); };
      $('#tmscarm').onclick = e => {
        e.currentTarget.blur();
        if (phase === 'running') return;
        if (phase === 'scwait') { setPhase('idle'); drawStats(); return; }
        timeEl.textContent = '0.00';
        $('#cfop-report').replaceChildren();
        $('#tmlast').replaceChildren();
        setPhase('scwait');updateScLive();
      };
      $('#tmscsync').onclick = e => { e.currentTarget.blur(); SC.resetState(); };
      $('#tmscdc').onclick = () => SC.disconnect();
      scBar();
    }

    // bàn phím
    const hwTimerOn = () => smOn() || btOn();
    const blocked = e => { const m = document.getElementById('modal'); return (m && !m.classList.contains('hidden')) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName); };
    // dùng Speed Stack / BT Timer: timer vật lý quyết định bắt đầu/dừng; Space/chạm chỉ để mở 15s quan sát, Esc để huỷ
    const smInsp = () => { if (db.insp && phase === 'idle') { inspT0 = performance.now(); setPhase('inspect'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } };
    const onDown = e => {
      if (hwTimerOn()) {
        if (blocked(e)) return;
        if (e.key === 'Escape' && phase !== 'idle') { cancel(); return; }
        if (e.key === ' ') { e.preventDefault(); if (!e.repeat) smInsp(); }
        return;
      }
      if (phase === 'running') { if (/^(Shift|Control|Alt|Meta)$/.test(e.key)) return; e.preventDefault(); keyHeld = true; stop(); return; }
      if (blocked(e)) return;
      if (e.key === 'Escape' && phase !== 'idle') { cancel(); return; }
      if (e.key !== ' ') return;
      e.preventDefault(); if (e.repeat || keyHeld) return;
      keyHeld = true; press();
    };
    const onUp = e => { if (!keyHeld || hwTimerOn()) { keyHeld = false; return; } keyHeld = false; if (e.key === ' ') e.preventDefault(); release(); };
    // chạm / chuột: giữ trên vùng bấm giờ; khi đang chạy, chạm bất kỳ đâu để dừng
    const onPadDown = e => { if (e.button > 0) return; e.preventDefault(); if (hwTimerOn()) return smInsp(); if (phase === 'running') return stop(); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ } press(); };
    const onPadUp = e => { e.preventDefault(); if (!hwTimerOn()) release(); };
    const onDocDown = e => { if (phase === 'running' && !hwTimerOn() && !pad.contains(e.target)) { e.preventDefault(); stop(); } };
    document.addEventListener('keydown', onDown); document.addEventListener('keyup', onUp);
    pad.addEventListener('pointerdown', onPadDown); pad.addEventListener('pointerup', onPadUp); pad.addEventListener('pointercancel', onPadUp);
    document.addEventListener('pointerdown', onDocDown, true);
    pad.addEventListener('contextmenu', e => e.preventDefault());

    /* --- thống kê + lịch sử --- */
    function drawStats() {
      const items = listWithIdx(), n = items.length, last = n ? items[n - 1].s : null;
      const vals = items.map(x => val(x.s));
      const row = (name, cur, best) => `<tr><th>${name}</th><td>${fmt(cur)}</td><td>${fmt(best)}</td></tr>`;
      let validCnt = 0, validSum = 0, bestSingle = Infinity;
      for (let i = 0; i < n; i++) {
        const v = vals[i];
        if (v < bestSingle) bestSingle = v;
        if (v !== Infinity) { validCnt++; validSum += v; }
      }
      $('#tmstats').innerHTML = `<table><thead><tr><th></th><th>Hiện tại</th><th>Tốt nhất</th></tr></thead><tbody>
        ${row('Đơn', last ? val(last) : null, n ? bestSingle : null)}
        ${row('ao5', aoAtVals(vals, n - 1, 5), bestAoVals(vals, 5))}
        ${row('ao12', aoAtVals(vals, n - 1, 12), bestAoVals(vals, 12))}
        ${full ? row('ao50', aoAtVals(vals, n - 1, 50), bestAoVals(vals, 50)) + row('ao100', aoAtVals(vals, n - 1, 100), bestAoVals(vals, 100)) : ''}
        </tbody></table>
        <div class="tm-sum"><span>Số lượt: <b>${n}</b>${n - validCnt ? ` (${n - validCnt} DNF)` : ''}</span><span>Trung bình: <b>${fmt(validCnt ? validSum / validCnt : null)}</b></span></div>`;
      drawHist(items, vals);
    }
    function report(source){
      const s=analysis(source);
      const box=$('#cfop-report');
      box.replaceChildren();
      if(!s)return;
      if(!Array.isArray(s.splits)||s.splits.length!==4){
        if(s.m)box.textContent='Không đủ dữ liệu xoay và thời gian để chia chặng CFOP.';
        return;
      }
      const names=['Cross','F2L','OLL','PLL'];
      let cumulative=0;
      const times=s.splits.map(({ms})=>{
        const previous=Math.floor(cumulative/10);
        cumulative+=Number(ms);
        return ((Math.floor(cumulative/10)-previous)/100).toFixed(2);
      });
      const tokens=s.m.split(' ');
      const shared=new Map(s.shared||[]);
      const overhead=s.before||s.after?`<p class="timing-note">Đồng hồ ${(s.t/1000).toFixed(3)} s · Chờ nước đầu ${(s.before/1000).toFixed(3)} s · Sau nước cuối ${(s.after/1000).toFixed(3)} s</p>`:'';
      const duration=overhead?s.span:s.t;
      let offset=0;
      const sequence=count=>{
        const text=tokens.slice(offset,offset+count).map((m,i)=>m+(shared.has(offset+i)?'*':'')).join(' ');
        offset+=count;
        return esc(text);
      };
      const phaseMoves=s.splits.map(p=>sequence(p.count));
      offset=s.splits[0].count;
      const positions={FR:'Trước phải',FL:'Trước trái',BR:'Sau phải',BL:'Sau trái'};
      let pairTime=s.splits[0].ms;
      const pairRows=(s.pairs||[]).map(({slot,count,ms},i)=>{
        const moves=sequence(count);
        const note=offset===s.splits[0].count?'Đã xong khi hoàn thành Cross':'Xong cùng cặp trước';
        const before=Math.floor(pairTime/10);
        pairTime+=Number(ms);
        const seconds=ms==null?'—':((Math.floor(pairTime/10)-before)/100).toFixed(2)+' s';
        return `<div class="pair-row"><b>Cặp ${i+1} <span>${esc(slot)} · ${positions[slot]}</span></b><strong>${Number(count)} nước</strong><span>${seconds}</span>
          ${count?`<code>${moves}</code>`:`<small>${note}</small>`}</div>`;
      }).join('');
      const doubles=new Map(s.doubles||[]);
      const raw=s.raw?.split(' ')||[];
      const audit=s.at?.length===tokens.length?`<details class="phase-moves"><summary>Mốc thời gian · ${s.clock==='cube'?'đồng hồ khối':'đồng hồ máy'}${s.estimated?' · có mốc ước tính':''}</summary>
        <small>Từ tín hiệu đầu đến cuối ${(s.span/1000).toFixed(3)} s. ${s.firstTurn?'Tính từ tín hiệu xoay đầu tiên.':'Lượt giải tính từ khi bật đồng hồ.'}</small>
        <p>Hai lần xoay cùng mặt, cùng chiều cách nhau tối đa ${stats.doubleMs} ms tính là một nước kép. Số ms cạnh nước kép là khoảng cách giữa hai tín hiệu.</p>
        ${raw.length?`<details class="raw-sensor"><summary>${raw.length} tín hiệu gốc · ${tokens.length} nước</summary><code>${esc(s.raw)}</code><button class="btn sm" id="download-signals">Tải dữ liệu lượt này</button></details>`:''}
        <table class="turn-audit"><thead><tr><th>STT</th><th>Nước</th><th>Mốc (s)</th><th>Khoảng (s)</th></tr></thead><tbody>${tokens.map((m,i)=>`<tr><td>${i+1}</td><td>${esc(m)}${doubles.has(i)?`<small> · ${Number(doubles.get(i))} ms</small>`:''}</td><td>${(s.at[i]/1000).toFixed(3)}</td><td>${((s.at[i]-(s.at[i-1]||0))/1000).toFixed(3)}</td></tr>`).join('')}</tbody></table></details>`:'';
      box.innerHTML=`<div class="split-title"><b>Phân tích CFOP</b><span>${(Math.floor(duration/10)/100).toFixed(2)} s · ${Number(s.turnCount)} nước · ${stats.rate(s.turnCount,duration,false).toFixed(2)} TPS</span></div>
        ${overhead}
        ${s.estimated?'<small>Có mốc thời gian ước tính do dữ liệu cảm biến thiếu hoặc đến cùng lúc.</small>':''}
        <div class="split-bar">${s.splits.map(({ms})=>`<i style="flex:${Number(ms)}"></i>`).join('')}</div>
        <div class="split-grid">${s.splits.map(({count,ms},i)=>`<div><b>${names[i]}</b><strong>${times[i]} s</strong><small>${Number(count)} nước</small></div>`).join('')}</div>
        <div class="pair-list"><div class="split-title"><b>4 cặp F2L</b><span>${Number(s.splits[1].count)} nước</span></div>${pairRows}</div>
        ${shared.size?`<p class="timing-note">* Nước kép nối hai phần, tính một nước ở phần trước. Chia thời gian tại nửa đầu · ${Array.from(shared,([i,t])=>esc(tokens[i])+' ở '+(t/1000).toFixed(3)+' s').join(' · ')}</p>`:''}
        <details class="phase-moves"><summary>Xem nước xoay từng chặng</summary>${phaseMoves.map((moves,i)=>`<div><b>${names[i]}</b><code>${moves||'—'}</code></div>`).join('')}</details>
        ${audit}
        <small>Cross trắng · U2 tính 1 nước · Thời gian chưa cộng phạt${s.legacy?' · Lượt cũ chỉ lưu thời gian từng chặng.':''}</small>`;
      const download=box.querySelector('#download-signals');
      if(download)download.onclick=()=>{
        const {raw,host,device,ends,at,clock,estimated,span,m,t,turnCount,splits,pairs,shared,firstTurn,before,after}=s;
        const url=URL.createObjectURL(new Blob([JSON.stringify({raw,host,device,ends,at,clock,estimated,span,m,t,turnCount,splits,pairs,shared,firstTurn,before,after},null,2)],{type:'application/json'}));
        const link=document.createElement('a');
        link.href=url;link.download='rubik-cfop-'+s.d+'.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      };
    }
    function drawHist(items, vals) {
      if (!items) { items = listWithIdx(); vals = items.map(x => val(x.s)); }
      if(phase==='idle')report(sel||items.at(-1)?.s);
      const n = items.length, show = full ? Math.min(n, histLimit) : Math.min(n, 5);
      if (!n) { $('#tmhist').innerHTML = '<p class="tm-empty">Chưa có lượt giải nào cho khối ' + db.pz.replace('x', '×') + '. Kết quả sẽ được lưu kèm ngày giờ trên thiết bị này.</p>'; return; }
      const rows = [];
      for (let i = n - 1; i >= n - show; i--) {
        const { s, idx } = items[i], a5 = aoAtVals(vals, i, 5), on = s === sel;
        rows.push(`<tr class="${on ? 'on' : ''}" data-i="${idx}"><td class="n">${i + 1}</td><td class="v ${s.p === -1 ? 'dnf' : ''}">${fmtSolve(s)}</td><td>${fmt(a5)}</td><td class="d">${fmtDate(s.d)}</td></tr>` +
          (on ? `<tr class="tm-det"><td colspan="4"><div><code>${esc(s.s)}</code></div>${s.m ? `<div class="tm-screc"><b>Smart Cube (${moveSummary(analysis(s))}):</b> <code>${esc(analysis(s).m)}</code></div>` : ''}<div class="tm-acts">
            <button class="btn sm ${!s.p ? 'on' : ''}" data-pen="0">OK</button><button class="btn sm ${s.p === 2000 ? 'on' : ''}" data-pen="2000">+2</button><button class="btn sm ${s.p === -1 ? 'on' : ''}" data-pen="-1">DNF</button>
            <button class="btn sm" data-del>🗑 Xoá</button></div></td></tr>` : ''));
      }
      $('#tmhist').innerHTML = `<div class="tm-hhead"><b>Lịch sử ${db.pz.replace('x', '×')}</b>${full ? `<span><button class="btn sm" id="tmcsv">⬇ Xuất CSV</button> <button class="btn sm" id="tmclear">Xoá hết</button></span>` : n > show ? `<a href="#/timer">Xem tất cả ${n} lượt →</a>` : ''}</div>
        <table class="tm-tbl"><thead><tr><th>#</th><th>Thời gian</th><th>ao5</th><th>Ngày giờ</th></tr></thead><tbody>${rows.join('')}</tbody></table>${full && n > show ? `<div style="text-align:center;margin-top:8px"><button class="btn sm" id="tmmore">Xem thêm (${n - show} lượt nữa)</button></div>` : ''}`;
      $('#tmhist').onclick = e => {
        if (e.target.id === 'tmmore') { histLimit += 100; drawHist(); return; }
        const pen = e.target.closest('[data-pen]'), del = e.target.closest('[data-del]'), tr = e.target.closest('tr[data-i]');
        if (pen && sel) { sel.p = +pen.dataset.pen; save(); const L = list(); if (sel === L[L.length - 1]) timeEl.textContent = fmtSolve(sel); drawStats(); return; }
        if (del && sel) { if (confirm('Xoá lượt ' + fmtSolve(sel) + ' (' + fmtDate(sel.d) + ')?')) { db.solves.splice(db.solves.indexOf(sel), 1); save(); sel = null; drawStats(); } return; }
        if (e.target.id === 'tmclear') { if (confirm('Xoá toàn bộ ' + list().length + ' lượt giải ' + db.pz + '? Không thể hoàn tác.')) { db.solves = db.solves.filter(s => (s.z || '3x3') !== db.pz); save(); sel = null; drawStats(); } return; }
        if (e.target.id === 'tmcsv') return exportCSV();
        if (tr) { const s = db.solves[+tr.dataset.i]; sel = sel === s ? null : s; drawHist(); }
      };
    }
    function exportCSV() {
      const L = list(), lines = ['STT,Thời gian (giây),Phạt,Kết quả,Ngày giờ,Xáo trộn,Cross (s),Cross (nước),F2L (s),F2L (nước),OLL (s),OLL (nước),PLL (s),PLL (nước)'+[1,2,3,4].map(i=>`,Cặp ${i},Cặp ${i} (nước),Cặp ${i} (s)`).join('')];
      L.map(analysis).forEach((s, i) => lines.push([i + 1, (s.t / 1000).toFixed(2), s.p === -1 ? 'DNF' : s.p ? '+2' : '', fmtSolve(s), fmtDate(s.d), '"' + s.s + '"',...(s.splits?s.splits.flatMap(x=>[(x.ms/1000).toFixed(3),x.count]):Array(8).fill('')),...(s.pairs?s.pairs.flatMap(p=>[p.slot,p.count,p.ms==null?'':(p.ms/1000).toFixed(3)]):Array(12).fill(''))].join(',')));
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
      a.href = url; a.download = 'rubik-thanh-tich-' + db.pz + '.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    setPhase('idle'); drawScr(); drawStats();
    const L0 = list(); if (L0.length) timeEl.textContent = fmtSolve(L0[L0.length - 1]);
    const api = {
      destroy() {
        cancelAnimationFrame(previewFrame);cancel(); document.body.classList.remove('timing');
        if (smOff) { smOff(); SM.stop(); } // nhả micro khi rời trang bấm giờ
        if (btOff) btOff();
        if (scOff) scOff();
        document.removeEventListener('keydown', onDown); document.removeEventListener('keyup', onUp);
        document.removeEventListener('pointerdown', onDocDown, true);
        if (active === api) active = null;
      }
    };
    active = api;
    return api;
  }

  root.Timer = { mount, scramble, avg, fmt, _db: db };
})(window);
