(() => {
  'use strict';
  const ZIP_CDN = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  let zipReady;
  function loadZip() {
    if (window.JSZip) return Promise.resolve();
    if (!zipReady) zipReady = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ZIP_CDN;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load ZIP library. Check internet connection.'));
      document.head.appendChild(s);
    });
    return zipReady;
  }
  function addPanel() {
    const dashboard = document.getElementById('dashboard');
    if (!dashboard || document.getElementById('image-export-panel')) return;
    const backup = Array.from(dashboard.querySelectorAll('.admin-panel')).find(p => p.querySelector('#export'));
    const panel = document.createElement('section');
    panel.className = 'admin-panel';
    panel.id = 'image-export-panel';
    panel.innerHTML = '<h3>Image Export</h3><div class="admin-row"><label>Folder <select id="image-export-folder"><option value="">All Folders</option></select></label><label>Image format <select id="image-export-format"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label><button class="primary" id="image-export-start" type="button">Download ZIP</button></div><p class="notice" id="image-export-status">Export all tile photos or choose one folder. Catalogue data will not be changed.</p>';
    if (backup) backup.insertAdjacentElement('afterend', panel);
    else dashboard.appendChild(panel);

    const folder = panel.querySelector('#image-export-folder');
    const filter = document.getElementById('admin-filter');
    function syncFolders() {
      const current = folder.value;
      const liveFilter = document.getElementById('admin-filter');
      if (!liveFilter) return;
      folder.replaceChildren(new Option('All Folders', ''));
      Array.from(liveFilter.options).slice(1).forEach(o => folder.add(new Option(o.textContent, o.value)));
      folder.value = Array.from(folder.options).some(o => o.value === current) ? current : '';
    }
    syncFolders();
    if (filter) new MutationObserver(syncFolders).observe(filter, { childList: true, subtree: true });
    new MutationObserver(syncFolders).observe(dashboard, { childList: true, subtree: true });

    panel.querySelector('#image-export-start').addEventListener('click', async () => {
      const button = panel.querySelector('#image-export-start');
      const status = panel.querySelector('#image-export-status');
      const chosen = folder.value;
      const format = panel.querySelector('#image-export-format').value;
      const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/png' ? 'png' : 'webp';
      const liveFilter = document.getElementById('admin-filter');
      const search = document.getElementById('admin-search');
      if (!liveFilter) { status.textContent = 'Admin folder list is not ready. Please reopen Admin and try again.'; return; }
      const oldFilter = liveFilter.value;
      const oldSearch = search ? search.value : '';
      button.disabled = true;
      try {
        status.textContent = 'Preparing image files…';
        if (search) search.value = '';
        liveFilter.value = chosen;
        liveFilter.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const cards = Array.from(document.querySelectorAll('#admin-list .admin-item'));
        if (!cards.length) throw new Error('No images found in this folder.');
        await loadZip();
        const zip = new JSZip();
        let done = 0;
        for (const card of cards) {
          const img = card.querySelector('img');
          const label = card.querySelector('div')?.textContent || 'Tile';
          if (!img || !img.src) continue;
          const image = new Image();
          image.crossOrigin = 'anonymous';
          image.src = img.src;
          await new Promise((resolve, reject) => {
            if (image.complete && image.naturalWidth) return resolve();
            image.onload = resolve;
            image.onerror = () => reject(new Error('Could not read image: ' + label));
          });
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (format === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
          ctx.drawImage(image, 0, 0);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, format, 0.92));
          if (!blob) throw new Error('Could not convert image: ' + label);
          const safe = label.replace(/[\\/:*?"<>|]/g, '-').replace(/\s*•\s*/g, '_').trim() || 'tile-' + (done + 1);
          zip.file(safe + '.' + ext, blob);
          done++;
          status.textContent = 'Converted ' + done + ' / ' + cards.length + ' images…';
        }
        if (!done) throw new Error('No downloadable images found.');
        const blob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'KANDY-TILE_' + (chosen ? chosen.replace(/[^a-z0-9_-]/gi, '_') : 'All_Folders') + '_Images_' + ext.toUpperCase() + '.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        status.textContent = 'Success: ' + done + ' images added to the ZIP file.';
      } catch (err) {
        status.textContent = 'Export failed: ' + (err?.message || String(err));
      } finally {
        if (search) search.value = oldSearch;
        liveFilter.value = oldFilter;
        liveFilter.dispatchEvent(new Event('change', { bubbles: true }));
        button.disabled = false;
      }
    });
  }
  const observer = new MutationObserver(addPanel);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addPanel);
  else addPanel();
  window.addEventListener('load', addPanel);
})();
