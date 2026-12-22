/* Kết nối Bluetooth Low Energy (Web Bluetooth) cho:
   1. Bluetooth Timer: GAN Smart Timer / GAN Halo, QiYi Smart Timer / QiYi Adapter.
   2. Smart Cube: GAN (Gen 1/2/3/4, Monster Go, AiCube), Giiker / Xiaomi Mi / HeyKube,
      GoCube / Rubik's Connected, QiYi Smart Cube / X-Man Tornado V4 AI, MoYu AI (WCU_MY32 / MHC).
   Chạy 100% offline, không cần thư viện ngoài (AES-128 + CRC16 viết thuần JS). */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const C = isNode ? require('./cube.js') : root.Cube;

  /* ==================== Tiện ích mã hoá & kiểm lỗi (AES-128 + CRC16) ==================== */
  const SBOX = new Uint8Array([
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
  ]);
  const INV_SBOX = new Uint8Array(256);
  for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;
  const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
  const xtime = a => ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
  const gmul = (a, b) => { let p = 0; for (let i = 0; i < 8; i++) { if (b & 1) p ^= a; a = xtime(a); b >>= 1; } return p; };

  function createAes128(keyBytes) {
    const rk = new Uint8Array(176);
    for (let i = 0; i < 16; i++) rk[i] = keyBytes[i] & 0xff;
    for (let i = 16; i < 176; i += 4) {
      let t0 = rk[i - 4], t1 = rk[i - 3], t2 = rk[i - 2], t3 = rk[i - 1];
      if ((i & 15) === 0) {
        const tmp = SBOX[t0];
        t0 = SBOX[t1] ^ RCON[(i >> 4) - 1]; t1 = SBOX[t2]; t2 = SBOX[t3]; t3 = tmp;
      }
      rk[i] = rk[i - 16] ^ t0; rk[i + 1] = rk[i - 15] ^ t1;
      rk[i + 2] = rk[i - 14] ^ t2; rk[i + 3] = rk[i - 13] ^ t3;
    }
    const addRK = (s, r) => { const off = r << 4; for (let i = 0; i < 16; i++) s[i] ^= rk[off + i]; };
    function encrypt(s) {
      addRK(s, 0);
      for (let r = 1; r <= 10; r++) {
        for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
        // ShiftRows
        let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
        t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
        t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
        if (r < 10) {
          for (let c = 0; c < 16; c += 4) {
            const a0 = s[c], a1 = s[c + 1], a2 = s[c + 2], a3 = s[c + 3], x = a0 ^ a1 ^ a2 ^ a3;
            s[c] = a0 ^ x ^ xtime(a0 ^ a1); s[c + 1] = a1 ^ x ^ xtime(a1 ^ a2);
            s[c + 2] = a2 ^ x ^ xtime(a2 ^ a3); s[c + 3] = a3 ^ x ^ xtime(a3 ^ a0);
          }
        }
        addRK(s, r);
      }
      return s;
    }
    function decrypt(s) {
      addRK(s, 10);
      for (let r = 9; r >= 0; r--) {
        // InvShiftRows
        let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
        t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
        t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
        for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]];
        addRK(s, r);
        if (r > 0) {
          for (let c = 0; c < 16; c += 4) {
            const a0 = s[c], a1 = s[c + 1], a2 = s[c + 2], a3 = s[c + 3];
            s[c] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
            s[c + 1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
            s[c + 2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2, 14) ^ gmul(a3, 11);
            s[c + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9) ^ gmul(a3, 14);
          }
        }
      }
      return s;
    }
    return { encrypt, decrypt };
  }

  // bộ giải mã AES-128 CBC kiểu GAN / MoYu (hỗ trợ gói 16 hoặc 20 byte chồng block)
  function createAesCbcCodec(key, iv) {
    const aes = createAes128(key);
    const v = iv || [];
    return {
      decode(raw) {
        const ret = Array.from(raw);
        if (ret.length > 16) {
          const off = ret.length - 16, blk = aes.decrypt(ret.slice(off));
          for (let i = 0; i < 16; i++) ret[i + off] = blk[i] ^ (v[i] || 0);
        }
        aes.decrypt(ret);
        for (let i = 0; i < 16; i++) ret[i] ^= (v[i] || 0);
        return ret;
      },
      encode(raw) {
        const ret = Array.from(raw);
        for (let i = 0; i < 16; i++) ret[i] ^= (v[i] || 0);
        aes.encrypt(ret);
        if (ret.length > 16) {
          const off = ret.length - 16, blk = ret.slice(off);
          for (let i = 0; i < 16; i++) blk[i] ^= (v[i] || 0);
          aes.encrypt(blk);
          for (let i = 0; i < 16; i++) ret[i + off] = blk[i];
        }
        return ret;
      }
    };
  }

  function crc16(data, poly, init, reflect) {
    let crc = init;
    for (let i = 0; i < data.length; i++) {
      if (reflect) {
        crc ^= data[i];
        for (let j = 0; j < 8; j++) crc = (crc & 1) ? (crc >>> 1) ^ poly : crc >>> 1;
      } else {
        crc ^= data[i] << 8;
        for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ poly) & 0xffff : (crc << 1) & 0xffff;
      }
    }
    return crc & 0xffff;
  }
  const crc16modbus = data => crc16(data, 0xa001, 0xffff, true);
  const crc16ccit = data => crc16(data, 0x1021, 0xffff, false);

  const dvToBytes = dv => {
    if (dv instanceof Uint8Array || Array.isArray(dv)) return Array.from(dv);
    const out = new Array(dv.byteLength);
    for (let i = 0; i < dv.byteLength; i++) out[i] = dv.getUint8(i);
    return out;
  };
  const bytesToBits = arr => {
    let s = '';
    for (let i = 0; i < arr.length; i++) s += (arr[i] + 256).toString(2).slice(1);
    return s;
  };
  const toUuid128 = u => (/^[0-9a-f]{4}$/i.test(u) ? '0000' + u + '-0000-1000-8000-00805f9b34fb' : u).toLowerCase();
  const findUUID = (list, uuid) => { const w = toUuid128(uuid); return list.find(x => toUuid128(x.uuid) === w) || null; };

  /* ==================== Lưu địa chỉ MAC & hộp chọn Bluetooth cho Electron ==================== */
  const MAC_KEY = 'rubik-bt-macs';
  const loadMacs = () => { try { return JSON.parse(localStorage.getItem(MAC_KEY) || '{}'); } catch (e) { return {}; } };
  const saveMac = (name, mac) => {
    if (!name || !mac) return;
    try { const m = loadMacs(); m[name] = mac; localStorage.setItem(MAC_KEY, JSON.stringify(m)); } catch (e) { /* bỏ qua */ }
  };
  const normalizeMac = s => {
    if (!s) return null;
    const hex = String(s).trim().replace(/[^0-9a-f]/gi, '').toUpperCase();
    if (hex.length !== 12) return null;
    return hex.match(/../g).join(':');
  };
  function resolveMac(deviceName, detectedMac, defaultMac) {
    const saved = loadMacs()[deviceName];
    const auto = normalizeMac(detectedMac) || normalizeMac(saved) || normalizeMac(defaultMac);
    if (auto) { saveMac(deviceName, auto); return auto; }
    if (typeof prompt !== 'function') return null;
    const inp = prompt(
      `Thiết bị "${deviceName}" cần địa chỉ MAC Bluetooth để giải mã tín hiệu.\n\n` +
      'Nhập MAC dạng AA:BB:CC:DD:EE:FF (có thể xem tại chrome://bluetooth-internals/#devices hoặc trong app hãng):',
      defaultMac || ''
    );
    const clean = normalizeMac(inp);
    if (clean) saveMac(deviceName, clean);
    return clean;
  }

  function waitForAdvs(device, timeoutMs = 4500) {
    if (!device || typeof device.watchAdvertisements !== 'function') return Promise.reject('no-adv');
    const plat = navigator.userAgentData && navigator.userAgentData.platform;
    if (plat === 'Linux' || plat === 'Chrome OS') return Promise.reject('unsupported-os');
    const ac = new AbortController();
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = (ok, val) => {
        if (done) return; done = true;
        clearTimeout(tm);
        device.removeEventListener('advertisementreceived', onAdv);
        try { ac.abort(); } catch (e) { /* bỏ qua */ }
        ok ? resolve(val) : reject(val);
      };
      const onAdv = e => {
        if (!e.manufacturerData || (e.manufacturerData.size !== undefined && e.manufacturerData.size === 0)) return;
        finish(true, e.manufacturerData);
      };
      const tm = setTimeout(() => finish(false, 'timeout'), timeoutMs);
      device.addEventListener('advertisementreceived', onAdv);
      Promise.resolve(device.watchAdvertisements({ signal: ac.signal })).catch(err => finish(false, err));
    });
  }
  function pickMfData(mfData, cics, sliceLen) {
    if (!mfData) return null;
    if (mfData instanceof DataView) return new DataView(mfData.buffer, mfData.byteOffset + 2, sliceLen ? Math.min(sliceLen, mfData.byteLength - 2) : mfData.byteLength - 2);
    for (let i = 0; i < cics.length; i++) {
      if (mfData.has(cics[i])) {
        const dv = mfData.get(cics[i]);
        return sliceLen && dv.byteLength > sliceLen ? new DataView(dv.buffer, dv.byteOffset, sliceLen) : dv;
      }
    }
    return null;
  }
  function macFromMf(dv, fromEnd) {
    if (!dv || dv.byteLength < 6) return null;
    const out = [];
    for (let i = 0; i < 6; i++) {
      const idx = fromEnd ? dv.byteLength - 1 - i : 5 - i;
      out.push(dv.getUint8(idx).toString(16).padStart(2, '0').toUpperCase());
    }
    return out.join(':');
  }

  // Hộp chọn thiết bị Bluetooth trong Electron (vì Electron không có popup chọn Bluetooth mặc định như Chrome)
  let btPickerEl = null, btPickerOff = null;
  function openElectronPicker(title) {
    const desk = root.rubikDesktop;
    if (!desk || !desk.onBtDevices || !desk.selectBtDevice) return () => {};
    closeElectronPicker(false);
    const wrap = document.createElement('div');
    wrap.className = 'modal btpick-modal';
    wrap.innerHTML = `<div class="sheet btpick-sheet">
      <button class="x" aria-label="Đóng">✕</button>
      <h2 style="margin:0 0 6px">${title}</h2>
      <p class="lead" style="margin:0 0 12px;font-size:13.5px">Đang quét thiết bị Bluetooth xung quanh… Hãy bật timer / xoay nhẹ smart cube để thiết bị hiện lên.</p>
      <div class="btpick-list"><div class="btpick-wait">⏳ Đang tìm thiết bị Bluetooth…</div></div>
      <div class="ctrls" style="justify-content:flex-end;margin-top:14px"><button class="btn" id="btpick-cancel">Huỷ</button></div>
    </div>`;
    document.body.appendChild(wrap);
    btPickerEl = wrap;
    const listEl = wrap.querySelector('.btpick-list');
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const render = devices => {
      if (!devices || !devices.length) {
        listEl.innerHTML = '<div class="btpick-wait">⏳ Đang tìm thiết bị Bluetooth…</div>';
        return;
      }
      listEl.innerHTML = devices.map(d => `<button class="btpick-item" data-id="${esc(d.id)}"><b>📶 ${esc(d.name)}</b><small>${esc(d.id)}</small></button>`).join('');
    };
    btPickerOff = desk.onBtDevices(render);
    const cancel = () => { closeElectronPicker(true); };
    wrap.querySelector('.x').onclick = cancel;
    wrap.querySelector('#btpick-cancel').onclick = cancel;
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) cancel(); });
    listEl.addEventListener('click', e => {
      const b = e.target.closest('.btpick-item'); if (!b) return;
      const id = b.dataset.id;
      closeElectronPicker(false);
      desk.selectBtDevice(id);
    });
    return () => closeElectronPicker(false);
  }
  function closeElectronPicker(sendCancel) {
    if (btPickerOff) { btPickerOff(); btPickerOff = null; }
    if (btPickerEl) { btPickerEl.remove(); btPickerEl = null; }
    if (sendCancel && root.rubikDesktop && root.rubikDesktop.selectBtDevice) root.rubikDesktop.selectBtDevice('');
  }

  async function requestBleDevice(opts, pickerTitle) {
    if (typeof navigator === 'undefined' || !navigator.bluetooth) {
      throw new Error('Trình duyệt không hỗ trợ Web Bluetooth (hãy dùng app desktop, Chrome, Edge hoặc Bluefy trên iPhone).');
    }
    const close = openElectronPicker(pickerTitle);
    try {
      return await navigator.bluetooth.requestDevice(opts);
    } finally {
      close();
    }
  }

  /* ==================== 1. BLUETOOTH TIMER (GAN Timer + QiYi Timer) ==================== */
  const GAN_TIMER_SVC = '0000fff0-0000-1000-8000-00805f9b34fb';
  const GAN_TIMER_CHR = '0000fff5-0000-1000-8000-00805f9b34fb';
  const QIYI_TIMER_SVC = '0000fd50-0000-1000-8000-00805f9b34fb';
  const QIYI_TIMER_WR = '00000001-0000-1001-8001-00805f9b07d0';
  const QIYI_TIMER_RD = '00000002-0000-1001-8001-00805f9b07d0';
  const QIYI_CIC = [0x0504];

  const GAN_TIMER_STATES = ['disconnect', 'ready', 'hands_off', 'running', 'stopped', 'reset', 'hands', 'finished'];
  function parseGanTimerPacket(dv) {
    const b = dvToBytes(dv);
    if (b.length < 6 || b[0] !== 0xfe) return null;
    const pktCrc = b[b.length - 2] | (b[b.length - 1] << 8);
    if (crc16ccit(b.slice(2, b.length - 2)) !== pktCrc) return null;
    const state = GAN_TIMER_STATES[b[3]] || 'idle';
    const evt = { state };
    if ((state === 'stopped' || state === 'reset') && b.length >= 10) {
      evt.time = b[4] * 60000 + b[5] * 1000 + (b[6] | (b[7] << 8));
    }
    return evt;
  }

  const QIYI_TIMER_STATES = ['idle', 'inspect', 'ready', 'running', 'finished', 'stopped', 'disconnect'];
  function createQiyiTimerParser(onEvent, sendAck) {
    const aes = createAes128(new Uint8Array(16).fill(0x77));
    let waitPkg = 0, payloadLen = 0, payloadData = [];
    return function feed(dv) {
      let msg = dvToBytes(dv);
      if (!msg.length) return;
      if (msg[0] !== waitPkg) {
        waitPkg = 0; payloadData = [];
        if (msg[0] !== 0) return;
      }
      if (msg[0] === 0) { payloadLen = msg[1] - 2; msg = msg.slice(4); }
      else msg = msg.slice(1);
      for (let i = 0; i < msg.length; i += 16) {
        const blk = msg.slice(i, i + 16);
        if (blk.length < 16) { waitPkg = 0; payloadData = []; return; }
        aes.decrypt(blk);
        for (let j = 0; j < 16; j++) payloadData.push(blk[j]);
      }
      if (payloadData.length < payloadLen) { waitPkg++; return; }
      const data = payloadData.slice(0, payloadLen);
      waitPkg = 0; payloadData = [];
      if (data.length < 14) return;
      const len = (data[10] << 8) | data[11];
      if (len + 14 > data.length) return;
      if (crc16modbus(data.slice(0, len + 12).concat([data[len + 13], data[len + 12]])) !== 0) return;
      const sendSN = ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]) >>> 0;
      const ackSN = ((data[4] << 24) | (data[5] << 16) | (data[6] << 8) | data[7]) >>> 0;
      const cmd = (data[8] << 8) | data[9];
      if (cmd !== 0x1003) return;
      const body = data.slice(12, len + 12);
      const dpId = body[0], dpType = body[1];
      if (dpId === 1 && dpType === 1 && body.length >= 16) {
        const solveTime = ((body[8] << 24) | (body[9] << 16) | (body[10] << 8) | body[11]) >>> 0;
        const inspectTime = ((body[12] << 24) | (body[13] << 16) | (body[14] << 8) | body[15]) >>> 0;
        onEvent({ state: 'stopped', time: solveTime, inspectTime });
        if (sendAck) sendAck(ackSN + 1, sendSN, 0x1003);
      } else if (dpId === 4 && dpType === 4 && body.length >= 9) {
        const state = QIYI_TIMER_STATES[body[4]] || 'idle';
        const solveTime = ((body[5] << 24) | (body[6] << 16) | (body[7] << 8) | body[8]) >>> 0;
        onEvent({ state, time: solveTime });
      }
    };
  }

  const btTimerListeners = new Set();
  const btTimerStatus = { on: false, connected: false, connecting: false, name: '', error: '' };
  const btTimerEmit = (type, data) => btTimerListeners.forEach(f => { try { f(type, data, btTimerStatus); } catch (e) { console.error(e); } });
  let btTimerDev = null, btTimerCleanup = null;

  async function btTimerDisconnect(keepError) {
    if (btTimerCleanup) { try { await btTimerCleanup(); } catch (e) { /* bỏ qua */ } btTimerCleanup = null; }
    if (btTimerDev) {
      btTimerDev.removeEventListener('gattserverdisconnected', onBtTimerDisc);
      try { if (btTimerDev.gatt && btTimerDev.gatt.connected) btTimerDev.gatt.disconnect(); } catch (e) { /* bỏ qua */ }
      btTimerDev = null;
    }
    const was = btTimerStatus.on || btTimerStatus.connected || btTimerStatus.connecting;
    btTimerStatus.on = false; btTimerStatus.connected = false; btTimerStatus.connecting = false; btTimerStatus.name = '';
    if (!keepError) btTimerStatus.error = '';
    if (was && !keepError) btTimerEmit('status');
  }
  function onBtTimerDisc() {
    btTimerEmit('event', { state: 'disconnect' });
    btTimerDisconnect(false);
  }

  async function btTimerConnect() {
    await btTimerDisconnect(false);
    btTimerStatus.connecting = true; btTimerStatus.error = '';
    btTimerEmit('status');
    try {
      const filters = [
        { namePrefix: 'GAN' }, { namePrefix: 'Gan' }, { namePrefix: 'gan' },
        { namePrefix: 'QY-Timer' }, { namePrefix: 'QY-Adapter' }
      ];
      if (!/Bluefy/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '')) {
        filters.push({ services: [GAN_TIMER_SVC] }, { services: [QIYI_TIMER_SVC] });
      }
      const dev = await requestBleDevice({
        filters,
        optionalServices: [GAN_TIMER_SVC, QIYI_TIMER_SVC],
        optionalManufacturerData: QIYI_CIC
      }, '📶 Chọn Bluetooth Timer (GAN / QiYi)');
      btTimerDev = dev;
      dev.addEventListener('gattserverdisconnected', onBtTimerDisc);
      const name = (dev.name || 'Bluetooth Timer').trim();
      const isQiyi = /^QY-(?:Timer|Adapter)/i.test(name);
      let detectedMac = null;
      if (isQiyi) {
        try { const mf = await waitForAdvs(dev, 3500); detectedMac = macFromMf(pickMfData(mf, QIYI_CIC), false); } catch (e) { /* fallback */ }
      }
      const gatt = await dev.gatt.connect();
      let svc = null, mode = isQiyi ? 'qiyi' : 'gan';
      try { svc = await gatt.getPrimaryService(isQiyi ? QIYI_TIMER_SVC : GAN_TIMER_SVC); }
      catch (e) {
        mode = isQiyi ? 'gan' : 'qiyi';
        svc = await gatt.getPrimaryService(mode === 'qiyi' ? QIYI_TIMER_SVC : GAN_TIMER_SVC);
      }
      if (mode === 'gan') {
        const chr = await svc.getCharacteristic(GAN_TIMER_CHR);
        const onVal = e => { const ev = parseGanTimerPacket(e.target.value); if (ev) btTimerEmit('event', ev); };
        chr.addEventListener('characteristicvaluechanged', onVal);
        await chr.startNotifications();
        btTimerCleanup = () => { chr.removeEventListener('characteristicvaluechanged', onVal); return chr.stopNotifications().catch(() => {}); };
      } else {
        const chrs = await svc.getCharacteristics();
        const wr = findUUID(chrs, QIYI_TIMER_WR), rd = findUUID(chrs, QIYI_TIMER_RD);
        if (!wr || !rd) throw new Error('Không tìm thấy đặc tính Bluetooth của QiYi Timer');
        const aes = createAes128(new Uint8Array(16).fill(0x77));
        const sendMsg = (sendSN, ackSN, cmd, data) => {
          const msg = [
            (sendSN >>> 24) & 0xff, (sendSN >>> 16) & 0xff, (sendSN >>> 8) & 0xff, sendSN & 0xff,
            (ackSN >>> 24) & 0xff, (ackSN >>> 16) & 0xff, (ackSN >>> 8) & 0xff, ackSN & 0xff,
            (cmd >>> 8) & 0xff, cmd & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff, ...data
          ];
          const c = crc16modbus(msg); msg.push(c >> 8, c & 0xff);
          let chain = Promise.resolve();
          for (let i = 0; i < msg.length; i += 16) {
            const blk = msg.slice(i, i + 16);
            while (blk.length < 16) blk.push(1);
            aes.encrypt(blk);
            const pkt = i === 0 ? [0x00, msg.length + 2, 0x40, 0x00, ...blk] : [i >> 4, ...blk];
            chain = chain.then(() => wr.writeValue(new Uint8Array(pkt).buffer).catch(() => {}));
          }
          return chain;
        };
        const feed = createQiyiTimerParser(ev => btTimerEmit('event', ev), (s, a, c) => sendMsg(s, a, c, [0x00]));
        const onVal = e => feed(e.target.value);
        rd.addEventListener('characteristicvaluechanged', onVal);
        await rd.startNotifications();
        btTimerCleanup = () => { rd.removeEventListener('characteristicvaluechanged', onVal); return rd.stopNotifications().catch(() => {}); };
        const m = /^QY-(?:Timer|Adapter).*-([0-9A-F]{4})$/i.exec(name);
        const defMac = m ? (name.startsWith('QY-Adapter') ? 'CC:A8' : 'CC:A1') + ':00:00:' + m[1].slice(0, 2) + ':' + m[1].slice(2, 4) : null;
        const mac = resolveMac(name, detectedMac, defMac);
        if (!mac) throw new Error('Cần địa chỉ MAC để kết nối QiYi Timer');
        const content = /^QY-Timer-V2-/i.test(name) ? [0, 0, 0, 0, 0, 36, 5, 0, 4, 77, 20] : [0, 0, 0, 0, 0, 33, 8, 0, 1, 5, 90];
        for (let i = 5; i >= 0; i--) content.push(parseInt(mac.slice(i * 3, i * 3 + 2), 16));
        await sendMsg(1, 0, 1, content);
      }
      btTimerStatus.on = true; btTimerStatus.connected = true; btTimerStatus.connecting = false; btTimerStatus.name = name;
      btTimerEmit('status');
    } catch (err) {
      const msg = err && err.name === 'NotFoundError' ? '' : (err && err.message) || String(err);
      btTimerStatus.error = msg;
      await btTimerDisconnect(!!msg);
      btTimerEmit('status');
    }
  }

  /* ==================== 2. SMART CUBE (GAN / Giiker / GoCube / QiYi / MoYu) ==================== */
  const GAN_KEYS = [
    [198, 202, 21, 223, 79, 110, 19, 182, 119, 13, 230, 89, 58, 175, 186, 162],
    [67, 226, 91, 214, 125, 220, 120, 216, 7, 96, 163, 218, 130, 60, 1, 241],
    [1, 2, 66, 40, 49, 145, 22, 7, 32, 5, 24, 84, 66, 17, 18, 83],
    [17, 3, 50, 40, 33, 1, 118, 39, 32, 149, 120, 20, 50, 18, 2, 67],
    [5, 18, 2, 69, 2, 1, 41, 86, 18, 120, 18, 118, 129, 1, 8, 3],
    [1, 68, 40, 6, 134, 33, 34, 40, 81, 5, 8, 49, 130, 2, 33, 6],
    [88, 152, 97, 252, 31, 236, 215, 96, 159, 133, 211, 98, 190, 55, 23, 44],
    [127, 97, 208, 82, 117, 193, 57, 82, 8, 46, 84, 29, 138, 120, 99, 77]
  ];
  const QIYI_CUBE_KEY = [87, 177, 249, 171, 205, 90, 232, 167, 156, 185, 140, 231, 87, 140, 81, 8];
  const MOYU32_KEY = [21, 119, 58, 92, 103, 14, 45, 31, 23, 103, 42, 19, 155, 103, 82, 87];
  const MOYU32_IV = [17, 35, 38, 37, 134, 42, 44, 59, 85, 6, 127, 49, 126, 103, 33, 87];
  const GIIKER_XOR = [176, 81, 104, 224, 86, 137, 237, 119, 38, 26, 193, 161, 210, 126, 150, 81, 93, 13, 236, 249, 89, 235, 88, 24, 113, 81, 214, 131, 130, 199, 2, 169, 39, 165, 171, 41];

  const SVC = {
    GIIKER_DATA: '0000aadb-0000-1000-8000-00805f9b34fb',
    GIIKER_CHR: '0000aadc-0000-1000-8000-00805f9b34fb',
    GIIKER_RW: '0000aaaa-0000-1000-8000-00805f9b34fb',
    GIIKER_RD: '0000aaab-0000-1000-8000-00805f9b34fb',
    GIIKER_WR: '0000aaac-0000-1000-8000-00805f9b34fb',
    GOCUBE: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    GOCUBE_WR: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
    GOCUBE_RD: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
    GAN_META: '0000180a-0000-1000-8000-00805f9b34fb',
    GAN_V1: '0000fff0-0000-1000-8000-00805f9b34fb',
    GAN_V2: '6e400001-b5a3-f393-e0a9-e50e24dc4179',
    GAN_V2_RD: '28be4cb6-cd67-11e9-a32f-2a2ae2dbcce4',
    GAN_V2_WR: '28be4a4a-cd67-11e9-a32f-2a2ae2dbcce4',
    GAN_V3: '8653000a-43e6-47b7-9cb0-5fc21d4ae340',
    GAN_V3_RD: '8653000b-43e6-47b7-9cb0-5fc21d4ae340',
    GAN_V3_WR: '8653000c-43e6-47b7-9cb0-5fc21d4ae340',
    GAN_V4: '00000010-0000-fff7-fff6-fff5fff4fff0',
    GAN_V4_RD: '0000fff6-0000-1000-8000-00805f9b34fb',
    GAN_V4_WR: '0000fff5-0000-1000-8000-00805f9b34fb',
    QIYI_CUBE: '0000fff0-0000-1000-8000-00805f9b34fb',
    QIYI_CHR: '0000fff6-0000-1000-8000-00805f9b34fb',
    MOYU32: '0783b03e-7735-b5a0-1760-a305d2795cb0',
    MOYU32_RD: '0783b03e-7735-b5a0-1760-a305d2795cb1',
    MOYU32_WR: '0783b03e-7735-b5a0-1760-a305d2795cb2',
    MOYU_OLD: '00001000-0000-1000-8000-00805f9b34fb',
    MOYU_OLD_TURN: '00001003-0000-1000-8000-00805f9b34fb'
  };

  function ganKeyIv(mac, ver) {
    const macB = [];
    for (let i = 0; i < 6; i++) macB.push(parseInt(mac.slice(i * 3, i * 3 + 2), 16));
    const key = GAN_KEYS[2 + ver * 2].slice(), iv = GAN_KEYS[3 + ver * 2].slice();
    for (let i = 0; i < 6; i++) {
      key[i] = (key[i] + macB[5 - i]) % 255;
      iv[i] = (iv[i] + macB[5 - i]) % 255;
    }
    return [key, iv];
  }
  function moyuKeyIv(mac) {
    const macB = [];
    for (let i = 0; i < 6; i++) macB.push(parseInt(mac.slice(i * 3, i * 3 + 2), 16));
    const key = MOYU32_KEY.slice(), iv = MOYU32_IV.slice();
    for (let i = 0; i < 6; i++) {
      key[i] = (key[i] + macB[5 - i]) % 255;
      iv[i] = (iv[i] + macB[5 - i]) % 255;
    }
    return [key, iv];
  }

  /* ---- Bộ giải mã gói thuần (dễ kiểm thử đơn vị độc lập) ---- */
  function decodeGiikerMove(dv) {
    let raw = dvToBytes(dv);
    if (raw.length < 18) return null;
    if (raw.length >= 20 && raw[18] === 0xa7) {
      const k1 = (raw[19] >> 4) & 0xf, k2 = raw[19] & 0xf;
      for (let i = 0; i < 18; i++) raw[i] = (raw[i] + GIIKER_XOR[i + k1] + GIIKER_XOR[i + k2]) & 0xff;
      raw = raw.slice(0, 18);
    }
    const faceIdx = (raw[16] >> 4) & 0xf, modIdx = raw[16] & 0xf;
    if (faceIdx < 1 || faceIdx > 6 || modIdx < 1) return null;
    const face = 'BDLURF'.charAt(faceIdx - 1);
    const mod = " 2'".charAt((modIdx - 1) % 7).trim();
    return face + mod;
  }

  const GOCUBE_AXIS = [5, 2, 0, 3, 1, 4];
  function decodeGoCubePacket(dv) {
    const b = dvToBytes(dv);
    if (b.length < 6 || b[0] !== 0x2a || b[b.length - 2] !== 0x0d || b[b.length - 1] !== 0x0a) return null;
    const type = b[2];
    if (type === 1) {
      const moves = [];
      for (let i = 0; i < b.length - 6; i += 2) {
        const v = b[3 + i], axis = GOCUBE_AXIS[v >> 1];
        if (axis === undefined) continue;
        moves.push('URFDLB'.charAt(axis) + ((v & 1) ? "'" : ''));
      }
      return { type: 'moves', moves };
    }
    if (type === 5) return { type: 'battery', battery: b[3] };
    return { type: 'other' };
  }

  const gyroListeners=new Set();
  function emitGyro(q){ for(const f of gyroListeners) f(q); }
  function readGyro(bits,offset,callback){
    if(!callback || bits.length<offset+64)return;
    const q=[0,16,32,48].map(i=>{
      const n=parseInt(bits.slice(offset+i,offset+i+16),2);
      return (n&32767)*(n&32768?-1:1)/32767;
    });
    const size=Math.hypot(...q);
    if(size>.8 && size<1.2)callback(q.map(v=>v/size));
  }
  function createGanV2Parser(codec, onMove, onBattery, onLoss, onGyro) {
    let prevCnt = -1;
    return function feed(dv) {
      const bits = bytesToBits(codec.decode(dvToBytes(dv)));
      const mode = parseInt(bits.slice(0, 4), 2);
      if(mode===1)return readGyro(bits,4,onGyro);
      if (mode === 4) {
        if (prevCnt === -1) prevCnt = parseInt(bits.slice(4, 12), 2);
      } else if (mode === 9) {
        if (onBattery) onBattery(parseInt(bits.slice(8, 16), 2));
      } else if (mode === 2) {
        const cnt = parseInt(bits.slice(4, 12), 2);
        if (prevCnt === -1) prevCnt = (cnt - 1) & 0xff;
        const diff = (cnt - prevCnt) & 0xff;
        if (!diff || diff >= 128) return;
        const n = Math.min(diff, 7), list = [];
        for (let i = 0; i < n; i++) {
          const m = parseInt(bits.slice(12 + i * 5, 17 + i * 5), 2);
          if (m >= 12) return; // sai khoá MAC
          list.push('URFDLB'.charAt(m >> 1) + ((m & 1) ? "'" : ''));
        }
        prevCnt = cnt;
        if (diff > 7) onLoss?.();
        for (let i = list.length - 1; i >= 0; i--) onMove(list[i]);
      }
    };
  }

  const GAN_V34_AXIS = [2, 32, 8, 1, 16, 4];
  // Số thứ tự GAN quay vòng sau 255. Chỉ phát nước liền kề tới UI và bộ luyện.
  function ganStream(onMove, request, onLoss) {
    let last = -1, timer = null, attempts = 0;
    const pending = new Map();
    const delta = n => (n-last)&255;
    function cancel() { clearTimeout(timer); timer=null; attempts=0; }
    function drain() {
      while (pending.has((last+1)&255)) {
        cancel();
        last=(last+1)&255;
        const move=pending.get(last);
        pending.delete(last);
        onMove(move.token,move.cubeMs);
      }
      if (!pending.size || timer!==null) return;
      const nearest=Math.min(...Array.from(pending.keys(),delta));
      if (!request || attempts>=2 || nearest>32) {
        onLoss?.();
        last=(last+nearest-1)&255;
        drain();
        return;
      }
      // GAN trả về từng cặp, bắt đầu từ số lẻ, theo thứ tự giảm dần.
      const start=Math.min(255,((last+1)&255)+Math.min(18,nearest-2))|1;
      const count=Math.min(start+1, (delta(start)+1)&~1, 20);
      attempts++;
      timer=setTimeout(()=>{timer=null;drain();},180);
      request(start,count);
    }
    return {
      init(n){ if(last<0)last=n; },
      push(n,move,cubeMs){
        if(last<0)last=(n-1)&255;
        if(!delta(n)||delta(n)>=128||pending.has(n))return;
        pending.set(n,{token:move,cubeMs});
        drain();
      },
      history(bits,offset,len){
        if(!pending.size || len<2 || offset+len*8>bits.length)return;
        const start=parseInt(bits.slice(offset,offset+8),2);
        const limit=Math.max(...Array.from(pending.keys(),delta));
        for(let i=0;i<(len-1)*2 && i<=start;i++){
          const pos=offset+8+4*i, code=parseInt(bits.slice(pos,pos+4),2), n=start-i;
          if(code>=12 || !delta(n) || delta(n)>=limit || pending.has(n))continue;
          pending.set(n,{token:'DUBFLR'[code>>1]+(code&1?"'":'')});
        }
        drain();
      },
      clear(){
        cancel();
        if(pending.size)last=(last+Math.max(...Array.from(pending.keys(),delta)))&255;
        pending.clear();
      }
    };
  }
  function ganTime(bits,offset){
    let ms=0;
    for(let i=0;i<4;i++) ms+=parseInt(bits.slice(offset+i*8,offset+i*8+8),2)*256**i;
    return ms;
  }
  function createGanV3Parser(codec, onMove, onBattery, reqHistory, onLoss) {
    const stream=ganStream(onMove,reqHistory,onLoss);
    function feed(dv) {
      const bits = bytesToBits(codec.decode(dvToBytes(dv)));
      const magic = parseInt(bits.slice(0, 8), 2);
      const mode = parseInt(bits.slice(8, 16), 2);
      const len = parseInt(bits.slice(16, 24), 2);
      if (magic !== 0x55 || len <= 0) return;
      if (mode === 2) {
        const cnt = parseInt(bits.slice(32, 40) + bits.slice(24, 32), 2) & 0xff;
        stream.init(cnt);
      } else if (mode === 6) {
        stream.history(bits,24,len);
      } else if (mode === 16) {
        if (onBattery) onBattery(parseInt(bits.slice(24, 32), 2));
      } else if (mode === 1) {
        const cnt = parseInt(bits.slice(64, 72) + bits.slice(56, 64), 2) & 0xff;
        const pow = parseInt(bits.slice(72, 74), 2);
        const axis = GAN_V34_AXIS.indexOf(parseInt(bits.slice(74, 80), 2));
        if (axis === -1 || pow>2) return;
        stream.push(cnt,'URFDLB'.charAt(axis) + (pow===2?'2':pow === 1 ? "'" : ''),ganTime(bits,24));
      }
    }
    feed.clear=stream.clear;
    return feed;
  }

  function createGanV4Parser(codec, onMove, onBattery, reqHistory, onLoss, onGyro) {
    const stream=ganStream(onMove,reqHistory,onLoss);
    function feed(dv) {
      const bits = bytesToBits(codec.decode(dvToBytes(dv)));
      const mode = parseInt(bits.slice(0, 8), 2);
      if(mode===0xec)return readGyro(bits,16,onGyro);
      const len = parseInt(bits.slice(8, 16), 2);
      if (mode === 0xed) {
        const cnt = parseInt(bits.slice(24, 32) + bits.slice(16, 24), 2) & 0xff;
        stream.init(cnt);
      } else if (mode === 0xd1) {
        stream.history(bits,16,len);
      } else if (mode === 0xef) {
        if (onBattery) onBattery(parseInt(bits.slice(8 + len * 8, 16 + len * 8), 2));
      } else if (mode === 0x01) {
        for (let off = 0; off + 72 <= bits.length && parseInt(bits.slice(off, off + 8), 2) === 0x01; off += 72) {
          const cnt = parseInt(bits.slice(off + 56, off + 64) + bits.slice(off + 48, off + 56), 2) & 0xff;
          const pow = parseInt(bits.slice(off + 64, off + 66), 2);
          const axis = GAN_V34_AXIS.indexOf(parseInt(bits.slice(off + 66, off + 72), 2));
          if (axis === -1 || pow > 2) break;
          stream.push(cnt,'URFDLB'.charAt(axis) + (pow === 2 ? '2' : pow === 1 ? "'" : ''),ganTime(bits,off+16));
        }
      }
    }
    feed.clear=stream.clear;
    return feed;
  }

  const QIYI_AXIS = [4, 1, 3, 0, 2, 5];
  function createQiyiCubeParser(onMove, onBattery, sendAck) {
    const aes = createAes128(QIYI_CUBE_KEY);
    let lastTs = 0;
    return function feed(dv) {
      const enc = dvToBytes(dv);
      if (enc.length < 16) return;
      const msg = [];
      for (let i = 0; i < enc.length; i += 16) {
        const blk = enc.slice(i, i + 16);
        if (blk.length < 16) break;
        aes.decrypt(blk);
        for (let j = 0; j < 16; j++) msg.push(blk[j]);
      }
      const len = msg[1];
      if (!len || len > msg.length || msg[0] !== 0xfe) return;
      const pkt = msg.slice(0, len);
      if (pkt.length < 7 || crc16modbus(pkt) !== 0) return;
      const op = pkt[2];
      const ts = ((pkt[3] << 24) | (pkt[4] << 16) | (pkt[5] << 8) | pkt[6]) >>> 0;
      if (op === 0x02) {
        if (onBattery && pkt.length > 35) onBattery(pkt[35]);
        if (sendAck) sendAck(pkt.slice(2, 7));
        lastTs = ts;
      } else if (op === 0x03) {
        if (sendAck) sendAck(pkt.slice(2, 7));
        const todo = [[pkt[34], ts]];
        while (todo.length < 10) {
          const off = 91 - 5 * todo.length;
          if (off < 36 || off + 4 >= pkt.length) break;
          const hts = ((pkt[off] << 24) | (pkt[off + 1] << 16) | (pkt[off + 2] << 8) | pkt[off + 3]) >>> 0;
          if (hts <= lastTs) break;
          todo.push([pkt[off + 4], hts]);
        }
        for (let i = todo.length - 1; i >= 0; i--) {
          const mv = todo[i][0], axis = QIYI_AXIS[(mv - 1) >> 1];
          if (axis === undefined) continue;
          onMove('URFDLB'.charAt(axis) + ((mv & 1) ? "'" : ''));
        }
        if (onBattery && pkt.length > 35) onBattery(pkt[35]);
        lastTs = ts;
      }
    };
  }

  function createMoyu32Parser(codec, onMove, onBattery) {
    let prevCnt = -1;
    return function feed(dv) {
      const bits = bytesToBits(codec.decode(dvToBytes(dv)));
      const msgType = parseInt(bits.slice(0, 8), 2);
      if (msgType === 163) {
        if (prevCnt === -1) prevCnt = parseInt(bits.slice(152, 160), 2);
      } else if (msgType === 164) {
        if (onBattery) onBattery(parseInt(bits.slice(8, 16), 2));
      } else if (msgType === 165) {
        const cnt = parseInt(bits.slice(88, 96), 2);
        if (prevCnt === -1) prevCnt = (cnt - 1) & 0xff;
        const diff = (cnt - prevCnt) & 0xff;
        if (!diff) return;
        const n = Math.min(diff, 5), list = [];
        for (let i = 0; i < n; i++) {
          const m = parseInt(bits.slice(96 + i * 5, 101 + i * 5), 2);
          if (m >= 12) return;
          list.push('FBUDLR'.charAt(m >> 1) + ((m & 1) ? "'" : ''));
        }
        prevCnt = cnt;
        for (let i = list.length - 1; i >= 0; i--) onMove(list[i]);
      }
    };
  }

  function createMoyuOldParser(onMove) {
    const faceStatus = [0, 0, 0, 0, 0, 0];
    const axisMap = [3, 4, 5, 1, 2, 0];
    return function feed(dv) {
      const b = dvToBytes(dv);
      if (b.length < 1) return;
      const n = b[0];
      if (b.length < 1 + n * 6) return;
      for (let i = 0; i < n; i++) {
        const off = 1 + i * 6, face = b[off + 4], dir = Math.round(b[off + 5] / 36);
        const prevRot = faceStatus[face], curRot = prevRot + dir;
        faceStatus[face] = (curRot + 9) % 9;
        let pow = -1;
        if (prevRot >= 5 && curRot <= 4) pow = 1;
        else if (prevRot <= 4 && curRot >= 5) pow = 0;
        if (pow === -1) continue;
        const axis = axisMap[face];
        if (axis !== undefined) onMove('URFDLB'.charAt(axis) + (pow ? "'" : ''));
      }
    };
  }

  /* ---- Quản lý trạng thái Smart Cube + quy đổi hướng cầm (CFOP vàng trên / WCA trắng trên) ---- */
  const ORIENT_KEY = 'rubik-smart-orient';
  const Z2_MAP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };
  const WCA_COLORS = { U: '#f2f2f2', D: '#ffd500', F: '#13a24f', B: '#1e5fd6', R: '#d62839', L: '#ff7a1a' };
  const remapMove = (raw, orient) => orient === 'cfop' ? (Z2_MAP[raw[0]] || raw[0]) + raw.slice(1) : raw;

  function isSolvedState(st) {
    const col = [null, null, null, null, null, null];
    for (let i = 0; i < st.length; i++) {
      const s = st[i], n = s.n;
      const k = n[1] ? (n[1] > 0 ? 0 : 1) : n[2] ? (n[2] > 0 ? 2 : 3) : (n[0] > 0 ? 4 : 5);
      if (col[k] === null) col[k] = s.c;
      else if (col[k] !== s.c) return false;
    }
    return true;
  }

  const scListeners = new Set();
  let scOrient = 'cfop';
  try { const o = localStorage.getItem(ORIENT_KEY); if (o === 'wca' || o === 'cfop') scOrient = o; } catch (e) { /* bỏ qua */ }
  const scStatus = { on: false, connected: false, connecting: false, name: '', protocol: '', battery: null, error: '', orient: scOrient, moveCount: 0, solved: true };
  let scState = C ? C.solved() : [];
  let scHistory = [];
  let scDev = null, scCleanup = null, ganFeed = null;
  function reportLoss() {
    scStatus.syncWarning='Thiếu nước xoay Bluetooth. Khi khối thật đã giải, vào Smart Cube → Đồng bộ đã giải.';
    scEmit('status');
  }
  const scEmit = (type, data) => scListeners.forEach(f => { try { f(type, data, scStatus); } catch (e) { console.error(e); } });

  function emitMove(move, rawMove, cubeMs) {
    if (C) {
      try { C.applyMove(scState, C.parseMove(move)); } catch (e) { return; }
      scStatus.solved = isSolvedState(scState);
    }
    scStatus.moveCount++;
    const rec = { move, raw: rawMove, ts: performance.now(), cubeMs, state: scState, solved: scStatus.solved };
    scHistory.push(rec);
    if (scHistory.length > 500) scHistory.shift();
    scEmit('move', rec);
  }
  function handleRawMove(rawMove,cubeMs) {
    if (!rawMove) return;
    emitMove(remapMove(rawMove, scStatus.orient), rawMove,cubeMs);
  }
  function setBattery(pct) {
    if (typeof pct === 'number' && !isNaN(pct) && pct >= 0 && pct <= 100) {
      scStatus.battery = Math.round(pct);
      scEmit('status');
    }
  }
  function resetState(customState) {
    ganFeed?.clear?.();
    scStatus.syncWarning='';
    scState = customState && C ? C.clone(customState) : (C ? C.solved() : []);
    scHistory = [];
    scStatus.moveCount = 0;
    scStatus.solved = C ? isSolvedState(scState) : true;
    scEmit('reset', { state: scState });
  }
  function setOrient(o) {
    if (o !== 'cfop' && o !== 'wca') return;
    scStatus.orient = o;
    try { localStorage.setItem(ORIENT_KEY, o); } catch (e) { /* bỏ qua */ }
    scEmit('status');
  }

  async function scDisconnect(keepError) {
    smartCubeApi.gyroReference=null;
    ganFeed?.clear?.();
    ganFeed=null;
    scStatus.syncWarning='';
    if (scCleanup) { try { await scCleanup(); } catch (e) { /* bỏ qua */ } scCleanup = null; }
    if (scDev) {
      scDev.removeEventListener('gattserverdisconnected', onScDisc);
      try { if (scDev.gatt && scDev.gatt.connected) scDev.gatt.disconnect(); } catch (e) { /* bỏ qua */ }
      scDev = null;
    }
    const was = scStatus.on || scStatus.connected || scStatus.connecting;
    scStatus.on = false; scStatus.connected = false; scStatus.connecting = false;
    scStatus.name = ''; scStatus.protocol = ''; scStatus.battery = null;
    if (!keepError) scStatus.error = '';
    if (was && !keepError) scEmit('status');
  }
  function onScDisc() { scDisconnect(false); }

  const GAN_CICS = Array.from({ length: 256 }, (_, i) => (i << 8) | 0x01);
  const MOYU_CICS = (() => {
    const arr = Array.from({ length: 255 }, (_, i) => (i + 1) << 8);
    // tránh crash Chromium < 130 với CIC 0x0000
    const brands = typeof navigator !== 'undefined' && navigator.userAgentData && navigator.userAgentData.brands;
    const oldCr = brands && brands.some(b => /Chrome|Chromium/.test(b.brand) && parseInt(b.version, 10) < 130);
    if (!oldCr) arr.unshift(0x0000);
    return arr;
  })();

  async function ganMac(name, detected, review) {
    const known = normalizeMac(detected) || normalizeMac(loadMacs()[name]);
    if (known && (!review || detected)) return known;
    const dialog = document.createElement('dialog');
    dialog.className = 'gan-mac';
    dialog.innerHTML = `<form method="dialog"><h2></h2>
      <label>Địa chỉ MAC Bluetooth của khối GAN
      <input required pattern="([a-fA-F0-9]{2}:){5}[a-fA-F0-9]{2}|[a-fA-F0-9]{12}" placeholder="AA:BB:CC:DD:EE:FF"></label>
      <p>Xem địa chỉ trong chrome://bluetooth-internals/#devices. Kiểm tra lại nếu xoay khối mà ứng dụng không nhận nước đi.</p>
      <button class="btn pri" value="ok">Kết nối</button>
      <button class="btn" formnovalidate value="cancel">Hủy</button></form>`;
    dialog.querySelector('h2').textContent = name;
    const input = dialog.querySelector('input');
    input.value = known || '';
    document.body.appendChild(dialog);
    try {
      const closed = new Promise(resolve => {
        dialog.oncancel = () => resolve(false);
        dialog.querySelector('form').onsubmit = event => {
          event.preventDefault();
          resolve(event.submitter?.value === 'ok');
        };
      });
      dialog.showModal();
      if (!await closed) throw new DOMException('Đã hủy', 'NotFoundError');
      const mac = normalizeMac(input.value);
      saveMac(name, mac);
      return mac;
    } finally { dialog.remove(); }
  }

  async function scConnect({ganOnly = false} = {}) {
    await scDisconnect(false);
    scStatus.connecting = true; scStatus.error = '';
    scEmit('status');
    try {
      const prefixes = ['GAN', 'MG', 'AiCube', 'Gi', 'Mi Smart Magic Cube', 'Hi-', 'GoCube', 'Rubiks', 'QY-QYSC', 'XMD-TornadoV4-i', 'WCU_MY3', 'MHC'];
      const opservs = [SVC.GIIKER_DATA, SVC.GIIKER_RW, SVC.GOCUBE, SVC.GAN_META, SVC.GAN_V1, SVC.GAN_V2, SVC.GAN_V3, SVC.GAN_V4, SVC.MOYU32, SVC.MOYU_OLD];
      const allCics = [...new Set([...GAN_CICS, ...QIYI_CIC, ...MOYU_CICS])];
      const dev = await requestBleDevice({
        filters: ganOnly ? ['GAN','Gan','gan','i4','I4'].map(namePrefix => ({namePrefix}))
          .concat([SVC.GAN_V2,SVC.GAN_V3,SVC.GAN_V4].map(service => ({services:[service]})))
          : prefixes.map(namePrefix => ({ namePrefix })),
        optionalServices: opservs,
        optionalManufacturerData: allCics
      }, ganOnly ? '🧊 Chọn GAN i4' : '🧊 Chọn Smart Cube Bluetooth');
      scDev = dev;
      dev.addEventListener('gattserverdisconnected', onScDisc);
      const name = (dev.name || 'Smart Cube').trim();

      // cố gắng tự đọc MAC từ gói quảng bá (nếu là GAN / QiYi / MoYu32)
      let detectedMac = null;
      const isGanName = ganOnly || /^(GAN|MG|AiCube)/i.test(name);
      const isQiyiName = /^(QY-QYSC|XMD-TornadoV4-i)/i.test(name);
      const isMoyu32Name = /^WCU_MY3/i.test(name);
      if (isGanName || isQiyiName || isMoyu32Name) {
        try {
          const mf = await waitForAdvs(dev, 3500);
          if (isGanName) detectedMac = macFromMf(pickMfData(mf, GAN_CICS, 9), true);
          else if (isQiyiName) detectedMac = macFromMf(pickMfData(mf, QIYI_CIC), false);
          else if (isMoyu32Name) detectedMac = macFromMf(pickMfData(mf, MOYU_CICS), true);
        } catch (e) { /* fallback MAC */ }
      }

      const gatt = await dev.gatt.connect();
      const services = await gatt.getPrimaryServices();
      const has = u => findUUID(services, u);

      let proto = '';
      if (has(SVC.GIIKER_DATA)) {
        proto = 'Giiker / Mi';
        const svc = has(SVC.GIIKER_DATA);
        const chr = await svc.getCharacteristic(SVC.GIIKER_CHR);
        const onVal = e => { const mv = decodeGiikerMove(e.target.value); if (mv) handleRawMove(mv); };
        await chr.startNotifications();
        try { await chr.readValue(); } catch (e) { /* bỏ qua */ }
        chr.addEventListener('characteristicvaluechanged', onVal);
        scCleanup = () => { chr.removeEventListener('characteristicvaluechanged', onVal); return chr.stopNotifications().catch(() => {}); };
        // đọc pin nếu có
        const rw = has(SVC.GIIKER_RW);
        if (rw) {
          try {
            const rd = await rw.getCharacteristic(SVC.GIIKER_RD), wr = await rw.getCharacteristic(SVC.GIIKER_WR);
            const onBat = e => { setBattery(e.target.value.getUint8(1)); rd.removeEventListener('characteristicvaluechanged', onBat); rd.stopNotifications().catch(() => {}); };
            await rd.startNotifications(); rd.addEventListener('characteristicvaluechanged', onBat);
            await wr.writeValue(new Uint8Array([0xb5]).buffer);
          } catch (e) { /* không bắt buộc */ }
        }
      } else if (has(SVC.GOCUBE)) {
        proto = name.startsWith('GoCube') ? 'GoCube' : "Rubik's Connected";
        const svc = has(SVC.GOCUBE);
        const wr = await svc.getCharacteristic(SVC.GOCUBE_WR), rd = await svc.getCharacteristic(SVC.GOCUBE_RD);
        const onVal = e => {
          const res = decodeGoCubePacket(e.target.value);
          if (!res) return;
          if (res.type === 'moves') res.moves.forEach(m=>handleRawMove(m));
          else if (res.type === 'battery') setBattery(res.battery);
        };
        await rd.startNotifications();
        rd.addEventListener('characteristicvaluechanged', onVal);
        scCleanup = () => { rd.removeEventListener('characteristicvaluechanged', onVal); return rd.stopNotifications().catch(() => {}); };
        wr.writeValue(new Uint8Array([50]).buffer).catch(() => {}); // hỏi pin
      } else if (has(SVC.GAN_V2) || has(SVC.GAN_V3) || has(SVC.GAN_V4)) {
        const isV2 = !!has(SVC.GAN_V2), isV3 = !!has(SVC.GAN_V3);
        proto = isV2 ? 'GAN Gen2' : isV3 ? 'GAN Gen3' : 'GAN Gen4';
        const is251 = /^GAN251|GANic251/i.test(name);
        const keyVer = isV2 ? (name.startsWith('AiCube') ? 1 : 0) : (!isV3 && is251 ? 2 : 0);
        const mac = await ganMac(name, detectedMac, ganOnly);
        if (!mac) throw new Error('Cần địa chỉ MAC Bluetooth để giải mã khối GAN');
        const [key, iv] = ganKeyIv(mac, keyVer);
        const codec = createAesCbcCodec(key, iv);
        const svc = isV2 ? has(SVC.GAN_V2) : isV3 ? has(SVC.GAN_V3) : has(SVC.GAN_V4);
        const chrs = await svc.getCharacteristics();
        const rd = findUUID(chrs, isV2 ? SVC.GAN_V2_RD : isV3 ? SVC.GAN_V3_RD : SVC.GAN_V4_RD);
        const wr = findUUID(chrs, isV2 ? SVC.GAN_V2_WR : isV3 ? SVC.GAN_V3_WR : SVC.GAN_V4_WR);
        if (!rd) throw new Error('Không tìm thấy kênh đọc của khối GAN');
        const sendReq = req => wr && wr.writeValue(new Uint8Array(codec.encode(req)).buffer).catch(() => {});
        const requestHistory = (start,count) => {
          const req = new Array(isV3 ? 16 : 20).fill(0);
          req[0]=isV3?0x68:0xd1;
          req[1]=isV3?0x03:0x04;
          req[2]=start;
          req[4]=count;
          sendReq(req);
        };
        const feed = isV2 ? createGanV2Parser(codec, handleRawMove, setBattery, reportLoss, emitGyro)
          : isV3 ? createGanV3Parser(codec, handleRawMove, setBattery, requestHistory, reportLoss)
          : createGanV4Parser(codec, handleRawMove, setBattery, requestHistory, reportLoss, emitGyro);
        ganFeed=feed;
        resetState();
        const onVal = e => feed(e.target.value);
        rd.addEventListener('characteristicvaluechanged', onVal);
        scCleanup = () => { rd.removeEventListener('characteristicvaluechanged', onVal); return rd.stopNotifications().catch(() => {}); };
        await rd.startNotifications();
        if (isV2) {
          const mk = op => { const a = new Array(20).fill(0); a[0] = op; return a; };
          await sendReq(mk(4)); await sendReq(mk(9));
        } else if (isV3) {
          const mk = op => { const a = new Array(16).fill(0); a[0] = 0x68; a[1] = op; return a; };
          await sendReq(mk(1)); await sendReq(mk(7));
        } else {
          const mk = b3 => { const a = new Array(20).fill(0); a[0] = 0xdd; a[1] = 0x04; a[3] = b3; return a; };
          await sendReq(mk(0xed)); await sendReq(mk(0xef));
        }
      } else if (has(SVC.MOYU32)) {
        proto = 'MoYu AI (MY32)';
        const m = /^WCU_MY32_([0-9A-F]{4})$/i.exec(name);
        const defMac = m ? 'CF:30:16:00:' + m[1].slice(0, 2) + ':' + m[1].slice(2, 4) : null;
        const mac = resolveMac(name, detectedMac, defMac);
        if (!mac) throw new Error('Cần địa chỉ MAC Bluetooth để giải mã khối MoYu AI');
        const [key, iv] = moyuKeyIv(mac);
        const codec = createAesCbcCodec(key, iv);
        const svc = has(SVC.MOYU32);
        const chrs = await svc.getCharacteristics();
        const rd = findUUID(chrs, SVC.MOYU32_RD), wr = findUUID(chrs, SVC.MOYU32_WR);
        if (!rd) throw new Error('Không tìm thấy kênh đọc của khối MoYu AI');
        const sendOp = op => { const a = new Array(20).fill(0); a[0] = op; return wr && wr.writeValue(new Uint8Array(codec.encode(a)).buffer).catch(() => {}); };
        const feed = createMoyu32Parser(codec, handleRawMove, setBattery);
        const onVal = e => feed(e.target.value);
        await rd.startNotifications();
        rd.addEventListener('characteristicvaluechanged', onVal);
        scCleanup = () => { rd.removeEventListener('characteristicvaluechanged', onVal); return rd.stopNotifications().catch(() => {}); };
        await sendOp(161); await sendOp(163); await sendOp(164);
      } else if (has(SVC.QIYI_CUBE) && isQiyiName) {
        proto = 'QiYi Smart Cube';
        const svc = has(SVC.QIYI_CUBE);
        const chrs = await svc.getCharacteristics();
        const chr = findUUID(chrs, SVC.QIYI_CHR);
        if (!chr) throw new Error('Không tìm thấy đặc tính Bluetooth của QiYi Smart Cube');
        const aes = createAes128(QIYI_CUBE_KEY);
        const sendMsg = content => {
          const msg = [0xfe, 4 + content.length, ...content];
          const c = crc16modbus(msg); msg.push(c & 0xff, c >> 8);
          while (msg.length % 16 !== 0) msg.push(0);
          const enc = [];
          for (let i = 0; i < msg.length; i += 16) {
            const blk = msg.slice(i, i + 16); aes.encrypt(blk);
            for (let j = 0; j < 16; j++) enc.push(blk[j]);
          }
          return chr.writeValue(new Uint8Array(enc).buffer).catch(() => {});
        };
        const feed = createQiyiCubeParser(handleRawMove, setBattery, ack => sendMsg(ack));
        const onVal = e => feed(e.target.value);
        chr.addEventListener('characteristicvaluechanged', onVal);
        await chr.startNotifications();
        scCleanup = () => { chr.removeEventListener('characteristicvaluechanged', onVal); return chr.stopNotifications().catch(() => {}); };
        const m = /^(?:QY-QYSC|XMD-TornadoV4-i)-.-([0-9A-F]{4})$/i.exec(name);
        const defMac = m ? 'CC:A3:00:00:' + m[1].slice(0, 2) + ':' + m[1].slice(2, 4) : null;
        const mac = resolveMac(name, detectedMac, defMac);
        if (!mac) throw new Error('Cần địa chỉ MAC để bắt tay với QiYi Smart Cube');
        const hello = [0x00, 0x6b, 0x01, 0x00, 0x00, 0x22, 0x06, 0x00, 0x02, 0x08, 0x00];
        for (let i = 5; i >= 0; i--) hello.push(parseInt(mac.slice(i * 3, i * 3 + 2), 16));
        await sendMsg(hello);
      } else if (has(SVC.MOYU_OLD)) {
        proto = 'MoYu Classic';
        const svc = has(SVC.MOYU_OLD);
        const chrs = await svc.getCharacteristics();
        const turn = findUUID(chrs, SVC.MOYU_OLD_TURN);
        if (!turn) throw new Error('Không tìm thấy kênh xoay của khối MoYu');
        const feed = createMoyuOldParser(handleRawMove);
        const onVal = e => feed(e.target.value);
        turn.addEventListener('characteristicvaluechanged', onVal);
        await turn.startNotifications();
        scCleanup = () => { turn.removeEventListener('characteristicvaluechanged', onVal); return turn.stopNotifications().catch(() => {}); };
      } else {
        throw new Error('Chưa hỗ trợ giao thức của thiết bị "' + name + '"');
      }

      scStatus.on = true; scStatus.connected = true; scStatus.connecting = false;
      scStatus.name = name; scStatus.protocol = proto;
      if (!ganFeed) resetState();
      scEmit('status');
    } catch (err) {
      const msg = err && err.name === 'NotFoundError' ? '' : (err && err.message) || String(err);
      scStatus.error = msg;
      await scDisconnect(!!msg);
      scEmit('status');
    }
  }

  const btTimerApi = {
    connect: btTimerConnect,
    disconnect: () => btTimerDisconnect(false),
    status: btTimerStatus,
    on(f) { btTimerListeners.add(f); return () => btTimerListeners.delete(f); },
    supported: () => typeof navigator !== 'undefined' && !!navigator.bluetooth
  };

  const smartCubeApi = {
    onGyro(f){gyroListeners.add(f);return ()=>gyroListeners.delete(f);},
    connect: scConnect,
    disconnect: () => scDisconnect(false),
    resetState,
    setOrient,
    simulateMove: (mv, isRaw) => isRaw ? handleRawMove(mv) : emitMove(mv, mv),
    get state() { return scState; },
    get history() { return scHistory; },
    status: scStatus,
    WCA_COLORS,
    isSolvedState,
    remapMove,
    on(f) { scListeners.add(f); return () => scListeners.delete(f); },
    supported: () => typeof navigator !== 'undefined' && !!navigator.bluetooth
  };

  const internals = {
    createAes128, createAesCbcCodec, crc16ccit, crc16modbus,
    ganKeyIv, moyuKeyIv, QIYI_CUBE_KEY,
    parseGanTimerPacket, createQiyiTimerParser,
    decodeGiikerMove, decodeGoCubePacket,
    createGanV2Parser, createGanV3Parser, createGanV4Parser,
    createQiyiCubeParser, createMoyu32Parser, createMoyuOldParser
  };

  if (isNode) {
    module.exports = { BtTimer: btTimerApi, SmartCube: smartCubeApi, _internals: internals };
  } else {
    root.BtTimer = btTimerApi;
    root.SmartCube = smartCubeApi;
    root._BtInternals = internals;
  }
})(typeof window !== 'undefined' ? window : globalThis);
