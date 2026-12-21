// Chỉ chạy trên bản web. Mỗi bản đã cài có một mã trong HTML và service worker.
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const sw = navigator.serviceWorker;
  const version = document.querySelector('meta[name="ra-version"]')?.content;
  let busy = false, reloading = false, lastCheck = 0;
  const markBusy = () => { busy = true; };
  for (const event of ['pointerdown','keydown','input','touchstart']) {
    window.addEventListener(event, markBusy, { once:true, capture:true });
  }
  function useVersion(next) {
    if (!next || next === version || reloading || document.hidden) return;
    const inUse = busy || document.body.classList.contains('timing') ||
      window.SmartCube?.status.connected || window.SmartCube?.status.connecting ||
      window.BtTimer?.status.connected || window.BtTimer?.status.connecting ||
      !document.querySelector('#modal')?.classList.contains('hidden');
    if (!inUse) {
      reloading = true;
      location.reload();
      return;
    }
    if (document.querySelector('#ra-update')) return;
    const banner = document.createElement('div');
    banner.id = 'ra-update';
    banner.style.cssText = 'position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:5000;display:flex;gap:10px;align-items:center;background:#222938;color:white;padding:10px 14px;border-radius:14px;width:max-content;max-width:95%;box-shadow:0 4px 24px #0008';
    banner.innerHTML = '<span>Đã tải bản mới</span><button class="btn pri">Tải lại</button><button class="btn">Để sau</button>';
    banner.children[1].onclick = () => location.reload();
    banner.children[2].onclick = () => banner.remove();
    document.body.append(banner);
  }
  function askVersion() {
    sw.controller?.postMessage({type:'ra-version'});
  }
  sw.addEventListener('message', e => {
    if (e.source === sw.controller && e.data?.type === 'ra-version') useVersion(e.data.version);
  });
  sw.addEventListener('controllerchange', askVersion);
  window.addEventListener('load', async () => {
    try {
      const reg = await sw.register('sw.js', {updateViaCache:'none'});
      const check = () => {
        if (document.hidden) return;
        askVersion();
        if (navigator.onLine && Date.now()-lastCheck > 60000) {
          lastCheck = Date.now();
          reg.update().catch(()=>{ lastCheck = 0; });
        }
      };
      document.addEventListener('visibilitychange',check);
      window.addEventListener('online',check);
      window.addEventListener('pageshow',check);
      setInterval(check, 30*60*1000);
      check();
    } catch { /* Bản web vẫn dùng được khi trình duyệt tắt service worker. */ }
  });
}
