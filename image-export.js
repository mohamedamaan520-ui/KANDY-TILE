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
          const safe = label.replace(/[\\/:*?"<>|]/g, '-').replace(/\\s*•\\s*/g, '_').trim() || 'tile-' + (done + 1);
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

/* Customer self-service PDF export: choose individual products inside the open folder. */
(() => {
  'use strict';
  if (window.__kandyCustomerPdfExportLoaded) return;
  window.__kandyCustomerPdfExportLoaded = true;
  const PDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
  let pdfPromise;
  const selected = new Set();
  let currentFolder = '';
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = `
    #customer-pdf-tools{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 15px;padding:13px 15px;background:#fff;border:1px solid #e5e5e7;border-radius:13px}
    #customer-pdf-tools .cpdf-left{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    #customer-pdf-tools button{border:1px solid #ddd;background:#fff;border-radius:9px;padding:9px 12px;font-weight:750;cursor:pointer}
    #customer-pdf-tools #cpdf-download{background:#c11224;color:#fff;border-color:#c11224}
    #customer-pdf-tools button:disabled{opacity:.5;cursor:not-allowed}
    .cpdf-select-wrap{position:absolute;z-index:2;top:9px;left:9px;display:flex;align-items:center;gap:5px;background:#fff;color:#171717;padding:6px 9px;border-radius:9px;box-shadow:0 2px 9px #0003;font-size:12px;font-weight:800;cursor:pointer}
    .cpdf-select-wrap input{width:17px;height:17px;accent-color:#c11224;margin:0}
    .tile.cpdf-picked{outline:3px solid #c11224;outline-offset:-3px}
    #customer-pdf-status{font-size:12px;color:#666;width:100%;margin:0}
    @media(max-width:650px){#customer-pdf-tools{align-items:stretch}#customer-pdf-tools .cpdf-left{width:100%}#customer-pdf-tools button{flex:1}}
  `;
  document.head.appendChild(style);

  function loadPdf() {
    if (window.jspdf?.jsPDF) return Promise.resolve();
    if (!pdfPromise) pdfPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PDF_CDN;
      script.onload = resolve;
      script.onerror = () => reject(new Error('PDF library could not load. Please check your internet connection.'));
      document.head.appendChild(script);
    });
    return pdfPromise;
  }
  function getFolder() {
    if (typeof active === 'string' && active !== 'All Collections' && active !== 'Select a folder') return active;
    const match = location.hash.match(/^#tiles\/folder\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]) : '';
  }
  function syncTools() {
    const folder = getFolder();
    const grid = $('grid');
    const main = document.querySelector('#public main');
    if (!grid || !main) return;
    let tools = $('customer-pdf-tools');
    if (!folder) {
      tools?.remove();
      selected.clear();
      currentFolder = '';
      return;
    }
    if (folder !== currentFolder) {
      selected.clear();
      currentFolder = folder;
    }
    if (!tools) {
      tools = document.createElement('section');
      tools.id = 'customer-pdf-tools';
      tools.innerHTML = '<div class="cpdf-left"><strong>Select designs for PDF</strong><span id="cpdf-count">0 selected</span></div><div class="cpdf-left"><button type="button" id="cpdf-all">Select all</button><button type="button" id="cpdf-none">Clear</button><button type="button" id="cpdf-download">Export PDF</button></div><p id="customer-pdf-status">Choose only the tile pictures you want to include in your PDF.</p>';
      grid.insertAdjacentElement('beforebegin', tools);
      $('cpdf-all').addEventListener('click', () => setAll(true));
      $('cpdf-none').addEventListener('click', () => setAll(false));
      $('cpdf-download').addEventListener('click', exportPdf);
    }
    decorateCards();
    updateCount();
  }
  function visibleTiles() {
    if (!Array.isArray(window.tiles)) {
      try { return tiles.filter(t => t.folder === currentFolder); } catch (_) { return []; }
    }
    return window.tiles.filter(t => t.folder === currentFolder);
  }
  function decorateCards() {
    const grid = $('grid');
    if (!grid) return;
    const folderTiles = visibleTiles();
    Array.from(grid.querySelectorAll('.tile')).forEach(card => {
      // Match the rendered card to its actual catalogue record. The grid can be
      // filtered or sorted, so array-index matching can select the wrong design.
      const renderedImage = card.querySelector('img')?.getAttribute('src') || '';
      const renderedNumber = card.querySelector('.tile-number')?.textContent?.trim() || '';
      const renderedCode = card.querySelector('.tile-code')?.textContent?.trim() || '';
      const tile = folderTiles.find(item =>
        String(item.image || '') === renderedImage &&
        String(item.number || '').trim() === renderedNumber &&
        String(item.code || '').trim() === renderedCode
      ) || folderTiles.find(item =>
        String(item.number || '').trim() === renderedNumber &&
        String(item.code || '').trim() === renderedCode
      );
      if (!tile) return;
      card.style.position = 'relative';
      let label = card.querySelector('.cpdf-select-wrap');
      if (!label) {
        label = document.createElement('label');
        label.className = 'cpdf-select-wrap';
        label.innerHTML = '<input type="checkbox"><span>Select</span>';
        label.querySelector('input').addEventListener('click', event => event.stopPropagation());
        label.querySelector('input').addEventListener('change', event => {
          if (event.target.checked) selected.add(tile.id);
          else selected.delete(tile.id);
          card.classList.toggle('cpdf-picked', event.target.checked);
          updateCount();
        });
        card.appendChild(label);
      }
      const checkbox = label.querySelector('input');
      checkbox.checked = selected.has(tile.id);
      card.classList.toggle('cpdf-picked', checkbox.checked);
    });
  }
  function setAll(on) {
    visibleTiles().forEach(tile => on ? selected.add(tile.id) : selected.delete(tile.id));
    decorateCards();
    updateCount();
  }
  function updateCount() {
    const count = $('cpdf-count');
    if (count) count.textContent = selected.size + ' selected';
    const button = $('cpdf-download');
    if (button) button.disabled = selected.size === 0;
  }
  function imageData(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext('2d').drawImage(img, 0, 0);
          resolve({ data: canvas.toDataURL('image/jpeg', .92), width: canvas.width, height: canvas.height });
        } catch (_) { reject(new Error('Image access blocked by browser. Please try again.')); }
      };
      img.onerror = () => reject(new Error('Could not load one of the selected images.'));
      img.src = url;
    });
  }
  async function exportPdf() {
    const button = $('cpdf-download');
    const status = $('customer-pdf-status');
    const chosen = visibleTiles().filter(tile => selected.has(tile.id));
    if (!chosen.length) return;
    button.disabled = true;
    try {
      status.textContent = 'Preparing your PDF…';
      await loadPdf();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      for (let i = 0; i < chosen.length; i++) {
        const tile = chosen[i];
        if (i) doc.addPage();
        const margin = 12;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(19);
        doc.text('KANDY TILE', margin, 16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text(String(currentFolder), margin, 23);
        const pic = await imageData(tile.image);
        const maxW = 186, maxH = 220;
        const ratio = Math.min(maxW / pic.width, maxH / pic.height);
        const w = pic.width * ratio, h = pic.height * ratio;
        doc.addImage(pic.data, 'JPEG', (210 - w) / 2, 30 + (maxH - h) / 2, w, h);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text('Tile: ' + String(tile.number || ''), margin, 263);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text('Product code: ' + String(tile.code || ''), margin, 270);
        if (tile.price !== null && tile.price !== undefined && tile.price !== '') {
          doc.text('Price: ' + String(tile.price), margin, 277);
        }
        status.textContent = 'Adding image ' + (i + 1) + ' of ' + chosen.length + '…';
      }
      const filename = 'KANDY-TILE_' + currentFolder.replace(/[^a-z0-9_-]/gi, '_') + '_Selected_Designs.pdf';
      doc.save(filename);
      status.textContent = 'PDF ready: ' + chosen.length + ' selected designs exported.';
    } catch (error) {
      status.textContent = 'PDF export failed: ' + (error?.message || String(error));
    } finally {
      button.disabled = selected.size === 0;
    }
  }

  function install() {
    syncTools();
    decorateCards();
  }
  const originalView = window.view;
  if (typeof originalView === 'function') {
    window.view = function() {
      const result = originalView.apply(this, arguments);
      syncTools();
      return result;
    };
  }
  const grid = $('grid');
  if (grid) new MutationObserver(() => decorateCards()).observe(grid, { childList: true });
  window.addEventListener('hashchange', install);
  window.addEventListener('popstate', install);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
  // Cloud catalogue data and folder navigation can finish after the initial page load.
  // Re-check safely so the customer PDF controls appear after delayed cloud rendering too.
  window.setInterval(install, 1500);
})();