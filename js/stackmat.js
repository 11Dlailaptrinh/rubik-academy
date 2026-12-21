/* Kết nối SpeedStacks / Stackmat timer (G5, G4, Pro…) qua dây cắm vào cổng micro / line-in.
   Timer gửi liên tục các gói dữ liệu nối tiếp 1200 baud (8N1) dưới dạng tín hiệu âm thanh:
     [trạng thái] [chữ số ×5 hoặc ×6] [tổng kiểm tra = 64 + tổng chữ số] '\n' '\r'
   trạng thái: 'I' vừa reset · ' ' đang chạy · 'S' đã dừng · 'L'/'R' một tay · 'C' hai tay (chưa xanh) · 'A' đèn xanh, sẵn sàng
   chữ số: phút, chục giây, giây, 1/10, 1/100 (+ 1/1000 với G4/G5).
   Giải mã thuần JS (Web Audio), không cần driver. */
(function (root) {
  'use strict';
  const BAUD = 1200;

  // bộ giải mã: nhận mẫu âm thanh (Float32), gọi onPacket({ status, time }) với mỗi gói hợp lệ
  function createDecoder(sampleRate, onPacket) {
    const spb = sampleRate / BAUD; // số mẫu mỗi bit
    const decay = Math.exp(-1 / (sampleRate * 0.05)); // bao biên độ giảm dần trong ~50 ms
    // cổng micro có tụ chặn DC → mức tín hiệu trôi dần, nên không so với ngưỡng cố định mà bắt CẠNH:
    // so mẫu hiện tại với mẫu cách w mẫu trước; bước nhảy lớn lên/xuống = chuyển bit 1/0
    const w = Math.max(2, Math.round(spb / 4)), hist = new Float32Array(w);
    let env = 0, level = 1, hi = 0;
    // đọc cả 2 cực tính (tuỳ card âm thanh, tín hiệu có thể bị đảo)
    const uarts = [uart(false), uart(true)];
    function uart(inv) {
      let prev = 1, busy = false, pos = 0, bit = 0, byte = 0;
      const buf = [];
      return function (b) {
        if (inv) b ^= 1;
        if (!busy) {
          if (prev === 1 && b === 0) { busy = true; pos = 0; bit = -1; byte = 0; } // cạnh xuống = bit start
          prev = b; return;
        }
        pos++; prev = b;
        const at = (bit + 1.5) * spb; // giữa bit kế tiếp (bit -1 = start)
        if (pos < at) return;
        if (bit === -1) { if (b !== 0) busy = false; bit = 0; return; } // nhiễu, không phải bit start
        if (bit < 8) { byte |= b << bit; bit++; return; }
        busy = false; // bit stop
        if (b !== 1) { buf.length = 0; return; } // lỗi khung → bỏ
        buf.push(byte); if (buf.length > 24) buf.shift();
        const n = buf.length;
        if (n >= 2 && buf[n - 2] === 10 && buf[n - 1] === 13) { const p = parse(buf.slice(-10)) || parse(buf.slice(-9)); buf.length = 0; if (p) onPacket(p); }
      };
    }
    return function push(samples) {
      for (let i = 0; i < samples.length; i++) {
        const x = samples[i], d = x - hist[hi]; hist[hi] = x; hi = (hi + 1) % w;
        const a = Math.abs(d);
        env = a > env ? a : env * decay;
        const th = Math.max(env * 0.4, 0.01);
        if (d > th) level = 1; else if (d < -th) level = 0;
        uarts[0](level); uarts[1](level);
      }
    };
  }

  function parse(p) {
    const n = p.length; if (n !== 9 && n !== 10) return null;
    const st = String.fromCharCode(p[0]);
    if (!'IA SLRC'.includes(st)) return null;
    let sum = 64; const d = [];
    for (let i = 1; i < n - 3; i++) { const v = p[i] - 48; if (v < 0 || v > 9) return null; sum += v; d.push(v); }
    if (sum !== p[n - 3]) return null;
    let time = d[0] * 60000 + (d[1] * 10 + d[2]) * 1000 + d[3] * 100 + d[4] * 10 + (d.length > 5 ? d[5] : 0);
    return { status: st, time, digits: d.length };
  }

  // phát lại tín hiệu giả (dùng để kiểm thử): trả về Float32Array các mẫu cho một gói
  function encodePacket(status, time, sampleRate, opts) {
    opts = opts || {};
    const six = opts.digits !== 5, m = Math.floor(time / 60000), r = time % 60000;
    const ds = [m, Math.floor(r / 10000), Math.floor(r / 1000) % 10, Math.floor(r / 100) % 10, Math.floor(r / 10) % 10].concat(six ? [r % 10] : []);
    const bytes = [status.charCodeAt(0), ...ds.map(v => v + 48), 64 + ds.reduce((a, b) => a + b, 0), 10, 13];
    const bits = []; for (let i = 0; i < 12; i++) bits.push(1); // nghỉ
    for (const b of bytes) { bits.push(0); for (let i = 0; i < 8; i++) bits.push((b >> i) & 1); bits.push(1); }
    for (let i = 0; i < 6; i++) bits.push(1);
    const spb = sampleRate / BAUD, out = new Float32Array(Math.ceil(bits.length * spb)), amp = opts.amp || 0.4;
    for (let i = 0; i < out.length; i++) out[i] = (bits[Math.min(bits.length - 1, Math.floor(i / spb))] ? amp : -amp) * (opts.invert ? -1 : 1) + (opts.noise ? (Math.random() - 0.5) * opts.noise : 0);
    return out;
  }

  /* ---------- kết nối thật qua micro ---------- */
  let ctx = null, stream = null, node = null, src = null, watchdog = 0;
  const listeners = new Set();
  const status = { on: false, signal: false, error: '', last: null, device: '' };
  const emit = (type, data) => listeners.forEach(f => { try { f(type, data, status); } catch (e) { console.error(e); } });

  async function start(deviceId) {
    stop();
    status.on = true; status.error = ''; status.signal = false; status.device = deviceId || '';
    emit('status');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Trình duyệt không hỗ trợ thu âm thanh');
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
      if (deviceId) audio.deviceId = { exact: deviceId };
      stream = await navigator.mediaDevices.getUserMedia({ audio });
      if (!status.on) { stream.getTracks().forEach(t => t.stop()); stream = null; return; } // đã tắt trong lúc chờ
      const AC = root.AudioContext || root.webkitAudioContext;
      ctx = new AC();
      src = ctx.createMediaStreamSource(stream);
      const push = createDecoder(ctx.sampleRate, p => {
        status.last = p; status.lastAt = performance.now();
        if (!status.signal) { status.signal = true; emit('status'); }
        emit('packet', p);
      });
      node = ctx.createScriptProcessor(2048, 1, 1);
      node.onaudioprocess = e => push(e.inputBuffer.getChannelData(0));
      src.connect(node); node.connect(ctx.destination); // đầu ra luôn im lặng
      if (ctx.state === 'suspended') await ctx.resume();
      watchdog = setInterval(() => { // mất gói > 1 giây = timer tắt / rút dây
        if (status.signal && performance.now() - status.lastAt > 1000) { status.signal = false; emit('status'); }
      }, 300);
      emit('status');
    } catch (e) {
      status.error = e && e.name === 'NotAllowedError' ? 'Chưa cho phép dùng micro' : e && e.name === 'NotFoundError' ? 'Không tìm thấy cổng âm thanh vào' : (e && e.message) || String(e);
      stop(true); emit('status');
    }
  }
  function stop(keepError) {
    clearInterval(watchdog);
    try { if (node) { node.onaudioprocess = null; node.disconnect(); } if (src) src.disconnect(); } catch (e) { /* bỏ qua */ }
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (ctx) ctx.close().catch(() => {});
    ctx = stream = node = src = null;
    const was = status.on; status.on = false; status.signal = false; if (!keepError) status.error = '';
    if (was && !keepError) emit('status');
  }
  async function devices() {
    try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch (e) { return []; }
  }

  root.Stackmat = {
    start, stop, devices, status,
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    createDecoder, parse, encodePacket
  };
})(typeof window !== 'undefined' ? window : globalThis);
