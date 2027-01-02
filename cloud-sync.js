/* KANDY TILE cloud sync — Supabase JS v2 */
  // Main-category navigation and folder assignments are synchronized across devices.
(() => {
  'use strict';
  const URL = 'https://dthepmehttlimzwgvotk.supabase.co';
  const KEY = 'sb_publishable_8SHCyJX1eetAhZvMOR9dFg_lEltHI15';
  const ADMIN_EMAIL = 'mohamedamaan520@gmail.com';
  const BUCKET = 'catalog-photos';
  const client = window.supabase.createClient(URL, KEY);
  let isCloudAdmin = false, syncBusy = false, syncAgain = false, realtime = null;
  let catalogCategories = window.kandyCatalogCategories || [];
  Object.defineProperty(window, 'kandyCatalogCategories', { configurable: true, get: () => catalogCategories, set: value => { catalogCategories = Array.isArray(value) ? value : []; } });
  const $ = id => document.getElementById(id);

  // Extend the existing admin UI without replacing its original layout.
  function refreshMainCategoryAdminUI() {
    const heading = document.querySelector('#dashboard .admin-panel h3');
    if (heading && heading.textContent.trim() === 'Manage categories') heading.textContent = 'Manage Main Categories';
    const categoryInput = $('new-category');
    if (categoryInput) categoryInput.placeholder = 'New Main Category name';
    const manager = $('folder-manager');
    if (!manager) return;
    Array.from(manager.children).forEach((row, index) => {
      const folderName = folders[index];
      if (!folderName || row.querySelector('[data-main-category-select]')) return;
      const select = document.createElement('select');
      select.setAttribute('data-main-category-select', 'true');
      select.setAttribute('aria-label', 'Main category for ' + folderName);
      select.style.cssText = 'padding:10px;border:1px solid #ccc;border-radius:9px;max-width:100%';
      select.innerHTML = categories.map(name =>
        '<option value="' + String(name).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])) + '">' +
        String(name).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])) + '</option>'
      ).join('');
      select.value = folderCategories[folderName] || categories[0] || 'TILES';
      select.addEventListener('change', () => {
        folderCategories[folderName] = select.value;
        if (save()) {
          renderAdmin();
          view();
        }
      });
      const label = row.querySelector('strong');
      if (label) label.insertAdjacentElement('afterend', select);
      else row.prepend(select);
    });
  }

  if (typeof renderAdmin === 'function') {
    const originalRenderAdmin = renderAdmin;
    renderAdmin = function() {
      originalRenderAdmin();
      refreshMainCategoryAdminUI();
    };
  }

  if (typeof view === 'function') {
    const originalView = view;
    view = function() {
      originalView();
      if (active === 'Select a folder' && !activeCategory) {
        $('collection-title').textContent = 'Select a Main Category';
        $('empty').classList.add('hide');
        $('count').textContent = '';
      }
      if (typeof renderSlideshow === 'function') renderSlideshow();
    };
  }

  if (typeof renderSlideshow === 'function') {
    const originalRenderSlideshow = renderSlideshow;
    renderSlideshow = function() {
      originalRenderSlideshow();
      const box = $('slideshow');
      if (!box) return;
      Array.from(box.children).forEach(card => {
        const caption = card.querySelector('span')?.textContent || '';
        const folderName = caption.split(' · ').slice(1).join(' · ');
        const inFolder = active === 'All Collections' || active === 'Select a folder' || folderName === active;
        const inCategory = !activeCategory || folderCategories[folderName] === activeCategory;
        if (!inFolder || !inCategory) card.remove();
      });
    };
  }
  const msg = value => { const el = $('login-message'); if (el) el.textContent = value; };
  const friendly = e => e?.message || String(e || 'Unknown error');
  const adminPanel = $('login-panel');
  if (adminPanel) {
    const form = $('login-form');
    form.innerHTML = '<input type="text" id="cloud-email" autocomplete="username" placeholder="Username" required><input type="password" id="password" autocomplete="current-password" placeholder="Password" minlength="6" required><button class="primary" id="cloud-login" type="submit">Sign in</button>';
    const note = document.createElement('p');
    note.className = 'notice';
    note.textContent = 'Sign in with your username and password. Main Admin (amaan) and staff accounts created by Main Admin are allowed.';
    adminPanel.appendChild(note);
    const seed = document.createElement('button');
    seed.id = 'cloud-seed';
    seed.className = 'primary';
    seed.type = 'button';
    seed.textContent = 'Upload Existing 87 Designs to Cloud';
    seed.style.marginTop = '12px';
    seed.style.display = 'none';
    $('dashboard').querySelector('.admin-panel').appendChild(seed);
    seed.addEventListener('click', seedExisting);
    $('login-form').onsubmit = async e => {
      e.preventDefault();
      const loginName = $('cloud-email').value.trim().toLowerCase();
      const password = $('password').value;
      if (!loginName) return msg('Enter your username.');
      const email = loginName.includes('@')
        ? loginName
        : (['amaan', 'mohamedamaan520'].includes(loginName) ? ADMIN_EMAIL : loginName + '@kandytile.invalid');
      $('cloud-login').disabled = true;
      try {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await activateAdmin(data.session);
      } catch (err) { msg(friendly(err)); }
      finally { if ($('cloud-login')) $('cloud-login').disabled = false; }
    };
  }

  async function staffAdminRequest(body) {
    const { data, error } = await client.functions.invoke('catalog-staff-admin', { body });
    if (error) {
      let detail = error.message || 'Staff request failed.';
      try {
        const response = error.context;
        if (response && typeof response.clone === 'function') {
          const payload = await response.clone().json();
          detail = payload?.error || payload?.message || detail;
        }
      } catch (_) {}
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function showStaffManager() {
    const dashboard = $('dashboard');
    if (!dashboard || $('catalog-staff-manager')) return;
    const panel = document.createElement('section');
    panel.id = 'catalog-staff-manager';
    panel.className = 'admin-panel';
    panel.style.marginTop = '16px';
    panel.innerHTML = `
      <h3>Main Admin — Staff Login Accounts</h3>
      <p class="notice">Only Main Admin can create or remove staff usernames and passwords.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">
        <input id="staff-new-username" type="text" autocomplete="off" maxlength="32" placeholder="New username (3–32 characters)">
        <input id="staff-new-password" type="password" autocomplete="new-password" minlength="6" maxlength="72" placeholder="Password (minimum 6 characters)">
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button type="button" class="primary" id="staff-create-btn">Create Staff Login</button>
        <button type="button" id="staff-refresh-btn">Refresh Users</button>
      </div>
      <p id="staff-manager-message" class="notice" aria-live="polite"></p>
      <div id="staff-user-list" style="display:grid;gap:8px;margin-top:10px"></div>`;
    const firstPanel = dashboard.querySelector('.admin-panel');
    if (firstPanel) firstPanel.insertAdjacentElement('afterend', panel);
    else dashboard.prepend(panel);

    const message = text => { const el = $('staff-manager-message'); if (el) el.textContent = text; };
    const loadUsers = async () => {
      try {
        const result = await staffAdminRequest({ action: 'list' });
        const list = $('staff-user-list');
        list.replaceChildren();
        (result.users || []).forEach(user => {
          const row = document.createElement('div');
          row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px;border:1px solid rgba(140,190,210,.35);border-radius:10px;flex-wrap:wrap';
          const label = document.createElement('strong');
          label.textContent = user.username;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = 'Delete';
          remove.addEventListener('click', async () => {
            if (!confirm('Delete staff login "' + user.username + '"? This will disable that account.')) return;
            remove.disabled = true;
            try { await staffAdminRequest({ action: 'delete', user_id: user.user_id }); message('Staff account deleted.'); await loadUsers(); }
            catch (err) { message(friendly(err)); remove.disabled = false; }
          });
          row.append(label, remove);
          list.append(row);
        });
        if (!(result.users || []).length) list.textContent = 'No staff accounts created yet.';
      } catch (err) { message('Could not load staff accounts: ' + friendly(err)); }
    };
    $('staff-create-btn').addEventListener('click', async () => {
      const username = $('staff-new-username').value.trim();
      const password = $('staff-new-password').value;
      if (!username || !password) return message('Enter both username and password.');
      const button = $('staff-create-btn');
      button.disabled = true;
      try {
        await staffAdminRequest({ action: 'create', username, password });
        $('staff-new-username').value = '';
        $('staff-new-password').value = '';
        message('Staff login created. Share the username and password privately with that staff member.');
        await loadUsers();
      } catch (err) { message(friendly(err)); }
      finally { button.disabled = false; }
    });
    $('staff-refresh-btn').addEventListener('click', loadUsers);
    await loadUsers();
  }

  async function activateAdmin(session) {
    if (!session) { msg('Please sign in with your approved admin email.'); return; }
    const { data, error } = await client.rpc('is_catalog_admin');
    if (error) throw error;
    if (data !== true) {
      await client.auth.signOut();
      isCloudAdmin = false;
      msg('This account is not on the KANDY TILE admin allowlist.');
      return;
    }
    isCloudAdmin = true;
    adminUnlocked = true;
    if ((session.user?.email || '').toLowerCase() === ADMIN_EMAIL) {
      showStaffManager().catch(err => console.error('Staff manager:', err));
    }
    $('password').value = '';
    $('login-panel').classList.add('hide');
    $('dashboard').classList.remove('hide');
    const notice = $('dashboard').querySelector('.admin-panel .notice');
    if (notice) notice.textContent = 'Cloud connected. Changes are shared across phones and computers after saving.';
    msg('Signed in successfully.');
    const cloudHasCatalogue = await loadCloudCatalogue();
    $('cloud-seed').style.display = cloudHasCatalogue ? 'none' : 'inline-block';
    if (typeof renderAdmin === 'function') renderAdmin();
    if (typeof view === 'function') view();
    subscribeRealtime();
  }

  async function loadCloudCatalogue() {
    // Read the complete shared catalogue in explicit pages so the public view
    // never falls back to the old embedded 87-design sample due to row limits.
    const pageSize = 500;
    let rows = [];
    let from = 0;
    while (true) {
      const { data, error } = await client
        .from('catalog_tiles')
        .select('*')
        .order('sort_order')
        .range(from, from + pageSize - 1);
      if (error) throw error;
      const page = data || [];
      rows = rows.concat(page);
      if (page.length < pageSize) break;
      from += pageSize;
    }
    if (!rows.length) return false;

    // Folder metadata is optional for rendering: derive every folder from
    // the tile rows if its metadata query is temporarily unavailable.
    let folderRows = [];
    try {
      const { data, error } = await client
        .from('catalog_folders')
        .select('name,main_category')
        .order('sort_order');
      if (!error && Array.isArray(data)) folderRows = data;
    } catch (_) {}
    const fromTiles = rows.map(row => row.folder).filter(Boolean);
    folders = [...new Set([...folderRows.map(row => row.name).filter(Boolean), ...fromTiles])];

    let mainCategoryRows = [];
    try {
      const { data, error } = await client
        .from('catalog_main_categories')
        .select('name')
        .order('sort_order');
      if (!error && Array.isArray(data)) mainCategoryRows = data;
    } catch (_) {}
    categories = mainCategoryRows.map(row => row.name).filter(Boolean);
    if (!categories.length) categories = ['TILES'];
    folderCategories = Object.fromEntries(folders.map(name => {
      const row = folderRows.find(item => item.name === name);
      return [name, row?.main_category || 'TILES'];
    }));

    catalogCategories = [];
    tiles = rows.map(row => {
      const { data } = client.storage.from(BUCKET).getPublicUrl(row.image_path);
      return {
        id: row.id, folder: row.folder, category: row.category || 'Tiles',
        number: row.tile_number, code: row.product_code, price: row.price ?? null,
        image: data.publicUrl, cloudPath: row.image_path
      };
    });
    active = 'Select a folder';
    activeCategory = null;
    if (typeof renderAdmin === 'function' && isCloudAdmin) renderAdmin();
    if (typeof view === 'function') view();
    console.info('KANDY TILE cloud catalogue loaded:', tiles.length, 'designs in', folders.length, 'folders');
    return true;
  }

  async function dataUrlBlob(dataUrl) {
    const response = await fetch(dataUrl);
    return await response.blob();
  }

  // Preserve the uploaded file's original bytes, dimensions, format and quality.
  // Re-encoding through canvas would damage quality and can remove GIF animation
  // or change SVG/AVIF content. Use a lossless optimizer only in a later upgrade.
  function imageExtension(blob) {
    const types = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/svg+xml': 'svg',
      'image/avif': 'avif',
      'image/bmp': 'bmp',
      'image/tiff': 'tiff',
      'image/x-icon': 'ico',
      'image/heic': 'heic',
      'image/heif': 'heif'
    };
    return types[(blob.type || '').toLowerCase()] || 'img';
  }

  async function uploadTileImage(tile) {
    if (!tile.image || !tile.image.startsWith('data:')) {
      if (tile.cloudPath) return tile.cloudPath;
      throw new Error('Image data missing for tile ' + tile.number);
    }

    const blob = await dataUrlBlob(tile.image);
    if (!blob.type || !blob.type.startsWith('image/')) {
      throw new Error('Please choose a valid image file. This image format was not recognised by your browser.');
    }

    const path = 'tiles/' +
      tile.id.replace(/[^a-zA-Z0-9_-]/g, '_') + '.' +
      imageExtension(blob);

    const { error } = await client.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      upsert: true,
      cacheControl: '3600'
    });
    if (error) throw error;

    tile.cloudPath = path;
    const { data } = client.storage.from(BUCKET).getPublicUrl(path);
    tile.image = data.publicUrl;
    return path;
  }

  async function syncCloudCatalogue() {
    if (!isCloudAdmin) return;
    if (syncBusy) { syncAgain = true; return; }
    syncBusy = true;
    try {
      const paths = new Map();
      for (const tile of tiles) paths.set(tile.id, await uploadTileImage(tile));
      const folderRows = folders.map((name, i) => ({
        name, main_category: folderCategories[name] || categories[0] || 'TILES', sort_order: i
      }));
      const mainCategoryRows = categories.map((name, i) => ({ name, sort_order: i }));
      if (mainCategoryRows.length) {
        const { error } = await client.from('catalog_main_categories').upsert(mainCategoryRows, { onConflict: 'name' });
        if (error) throw error;
      }
      if (folderRows.length) {
        const { error } = await client.from('catalog_folders').upsert(folderRows, { onConflict: 'name' });
        if (error) throw error;
      }
      const tileRows = tiles.map((tile, i) => ({
        id: tile.id, folder: tile.folder, category: tile.category || 'Tiles', tile_number: tile.number,
        product_code: tile.code, price: tile.price === '' || tile.price == null ? null : Number(tile.price), image_path: paths.get(tile.id), sort_order: i
      }));
      if (tileRows.length) {
        const { error } = await client.from('catalog_tiles').upsert(tileRows, { onConflict: 'id' });
        if (error) throw error;
      }
      const { data: oldTiles, error: readError } = await client.from('catalog_tiles').select('id');
      if (readError) throw readError;
      const keep = new Set(tiles.map(t => t.id));
      const stale = (oldTiles || []).map(x => x.id).filter(id => !keep.has(id));
      if (stale.length) {
        const { error } = await client.from('catalog_tiles').delete().in('id', stale);
        if (error) throw error;
      }
      const { data: oldMainCategories, error: categoryReadError } = await client.from('catalog_main_categories').select('name');
      if (categoryReadError) throw categoryReadError;
      const keepCategories = new Set(categories);
      const staleCategories = (oldMainCategories || []).map(x => x.name).filter(name => !keepCategories.has(name));
      if (staleCategories.length) {
        const { error } = await client.from('catalog_main_categories').delete().in('name', staleCategories);
        if (error) throw error;
      }
      const { data: oldFolders, error: folderReadError } = await client.from('catalog_folders').select('name');
      if (folderReadError) throw folderReadError;
      const keepFolders = new Set(folders);
      const staleFolders = (oldFolders || []).map(x => x.name).filter(n => !keepFolders.has(n));
      if (staleFolders.length) {
        const { error } = await client.from('catalog_folders').delete().in('name', staleFolders);
        if (error) throw error;
      }
      msg('Cloud sync successful. All devices will receive the latest catalogue.');
      return true;
    } catch (err) {
      console.error('KANDY TILE cloud sync failed:', err);
      msg('Cloud sync failed: ' + friendly(err) + '. Your current browser copy is still saved locally.');
      return false;
    } finally {
      syncBusy = false;
      if (syncAgain) { syncAgain = false; syncCloudCatalogue(); }
    }
  }

  async function seedExisting() {
    if (!isCloudAdmin || !Array.isArray(tiles) || !tiles.length) return;
    if (!confirm('Upload the current ' + tiles.length + ' tile designs and photos to Supabase? This only runs when the cloud catalogue is empty.')) return;
    $('cloud-seed').disabled = true;
    msg('Uploading original tile photos. Please keep this page open...');
    try {
      const { count, error } = await client.from('catalog_tiles').select('id', { count: 'exact', head: true });
      if (error) throw error;
      if (count > 0) throw new Error('Cloud catalogue is no longer empty. Seed cancelled to protect existing data.');
      tiles = tiles.map(t => ({ ...t }));
      folders = [...folders];
      const uploaded = await syncCloudCatalogue();
      if (!uploaded) throw new Error('The cloud upload did not finish. Please check the message above and try again.');
      await loadCloudCatalogue();
      $('cloud-seed').style.display = 'none';
      msg('Your current catalogue (' + tiles.length + ' designs) is now available from the cloud.');
    } catch (err) { msg('Initial upload stopped: ' + friendly(err)); }
    finally { $('cloud-seed').disabled = false; }
  }

  const originalSave = save;
  save = function() {
    // Cloud admins save directly to Supabase. Avoid writing the same large
    // catalogue into browser localStorage, which can exceed the browser quota.
    if (isCloudAdmin) {
      syncCloudCatalogue();
      return true;
    }
    return originalSave();
  };

  $('logout').onclick = async () => {
    await client.auth.signOut();
    isCloudAdmin = false;
    adminUnlocked = false;
    if (realtime) { client.removeChannel(realtime); realtime = null; }
    $('dashboard').classList.add('hide');
    $('login-panel').classList.remove('hide');
    msg('Signed out.');
  };

  function subscribeRealtime() {
    if (realtime) client.removeChannel(realtime);
    realtime = client.channel('kandy-tile-catalogue-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'catalog_tiles' }, () => {
        if (!isCloudAdmin) loadCloudCatalogue().catch(console.error);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'catalog_folders' }, () => {
        if (!isCloudAdmin) loadCloudCatalogue().catch(console.error);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'catalog_main_categories' }, () => {
        if (!isCloudAdmin) loadCloudCatalogue().catch(console.error);
      })
      .subscribe();
  }

  client.auth.onAuthStateChange((_event, session) => {
    if (session && !isCloudAdmin) setTimeout(() => activateAdmin(session).catch(e => msg(friendly(e))), 0);
  });
  client.auth.getSession().then(({ data }) => {
    if (data.session) activateAdmin(data.session).catch(e => msg(friendly(e)));
  });
  // Public visitors receive live catalogue changes from other devices.
  subscribeRealtime();
  // Public visitors always read the complete shared cloud catalogue.
  // Do not leave the embedded 87-design sample looking like the live total while
  // the cloud request is pending; retry transient failures and report a clear state.
  async function loadPublicCatalogue(attempt = 1) {
    const pill = $('total-pill');
    if (attempt === 1 && pill) pill.textContent = 'Loading tile designs...';
    try {
      const loaded = await loadCloudCatalogue();
      if (!loaded) throw new Error('The shared catalogue returned no tile records.');
    } catch (err) {
      console.warn('KANDY TILE public catalogue load attempt ' + attempt + ' failed:', err);
      if (attempt < 4) {
        setTimeout(() => loadPublicCatalogue(attempt + 1), 1500 * attempt);
        return;
      }
      if (pill) pill.textContent = 'Catalogue could not load — please refresh';
      const count = $('count');
      if (count) count.textContent = 'Could not connect to the shared catalogue. Please refresh the page.';
    }
  }
  loadPublicCatalogue();

  // Original light admin login appearance restored.

// Water-touch ripple: a soft liquid ring appears wherever the Admin Login panel is clicked/tapped.
(function addWaterTouchRipple() {
  if (window.__kandyWaterTouchRipple) return;
  window.__kandyWaterTouchRipple = true;

  const css = document.createElement('style');
  css.id = 'kandy-water-touch-ripple-style';
  css.textContent = `
    #login-panel { position:relative; overflow:hidden; }
    .water-touch-ripple {
      position:absolute; z-index:8; width:22px; height:22px;
      border-radius:50%; pointer-events:none; transform:translate(-50%,-50%) scale(.15);
      background:radial-gradient(circle,rgba(255,255,255,.34) 0 12%,rgba(133,226,255,.22) 35%,rgba(91,205,246,.08) 62%,transparent 72%);
      border:1px solid rgba(236,252,255,.88);
      box-shadow:0 0 9px rgba(175,239,255,.55),inset 0 0 8px rgba(255,255,255,.72);
      animation:waterTouchExpand .85s cubic-bezier(.12,.58,.28,1) forwards;
    }
    .water-touch-ripple:before,.water-touch-ripple:after {
      content:"";position:absolute;inset:-9px;border:1px solid rgba(223,249,255,.72);
      border-radius:50%;animation:waterTouchRing .85s ease-out forwards;
    }
    .water-touch-ripple:after { inset:-18px; border-color:rgba(111,216,250,.48); animation-delay:.07s; }
    .water-touch-drop {
      position:absolute;width:5px;height:5px;border-radius:50%;
      background:radial-gradient(circle at 30% 25%,#fff,rgba(122,220,255,.62));
      box-shadow:0 0 7px rgba(190,242,255,.8);pointer-events:none;
      animation:waterTouchDrop .65s ease-out forwards;
    }
    @keyframes waterTouchExpand { 0%{opacity:.95;transform:translate(-50%,-50%) scale(.15)} 65%{opacity:.65} 100%{opacity:0;transform:translate(-50%,-50%) scale(4.4)} }
    @keyframes waterTouchRing { 0%{transform:scale(.25);opacity:.85} 100%{transform:scale(1.8);opacity:0} }
    @keyframes waterTouchDrop { 0%{opacity:.95;transform:translate(0,0) scale(1)} 100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.15)} }
    @media(prefers-reduced-motion:reduce){.water-touch-ripple,.water-touch-ripple:before,.water-touch-ripple:after,.water-touch-drop{animation-duration:.01ms}}
  `;
  document.head.appendChild(css);

  document.addEventListener('pointerdown', function(event) {
    const panel = event.target && event.target.closest && event.target.closest('#login-panel');
    if (!panel || panel.classList.contains('hide')) return;
    const rect = panel.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const ripple = document.createElement('span');
    ripple.className = 'water-touch-ripple';
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    panel.appendChild(ripple);

    const directions = [[-17,-13],[16,-12],[-13,17],[18,13]];
    directions.forEach(([dx,dy], index) => {
      const drop = document.createElement('i');
      drop.className = 'water-touch-drop';
      drop.style.left = (x - 2 + (index % 2) * 4) + 'px';
      drop.style.top = (y - 2 + Math.floor(index / 2) * 4) + 'px';
      drop.style.setProperty('--dx', dx + 'px');
      drop.style.setProperty('--dy', dy + 'px');
      panel.appendChild(drop);
      drop.addEventListener('animationend', () => drop.remove(), { once:true });
    });
    ripple.addEventListener('animationend', () => ripple.remove(), { once:true });
  }, { passive:true });

  // KANDY TILE New Year 2027 greeting banner
  (() => {
    if (document.getElementById('kandy-newyear-2027')) return;
    const style = document.createElement('style');
    style.textContent = `
      .kandy-newyear{position:relative;overflow:hidden;text-align:center;padding:15px 42px;color:#fff1c2;background:linear-gradient(110deg,#17120a,#604515 50%,#17120a);border-bottom:1px solid #d9b75d}
      .kandy-newyear strong{display:block;color:#ffe08a;font-size:clamp(18px,3vw,25px);letter-spacing:1px;text-shadow:0 0 14px #e4b94c88}
      .kandy-newyear span{display:block;margin-top:4px;font-size:12px}
      .kandy-newyear button{margin-top:9px;border:1px solid #e7c56a;border-radius:999px;padding:7px 14px;background:#f4d47a;color:#251b06;font-weight:800;cursor:pointer}
      .kandy-newyear .spark{position:absolute;top:10px;color:#ffe08a;opacity:.8;animation:kandySpark 1.8s ease-in-out infinite alternate;pointer-events:none}
      .kandy-newyear .left{left:14px}.kandy-newyear .right{right:14px}
      @keyframes kandySpark{from{opacity:.3;transform:scale(.7) rotate(0)}to{opacity:1;transform:scale(1.25) rotate(25deg)}}
      @media(max-width:480px){.kandy-newyear{padding:13px 34px}.kandy-newyear .left{left:5px}.kandy-newyear .right{right:5px}}
    `;
    document.head.appendChild(style);
    const banner = document.createElement('section');
    banner.id = 'kandy-newyear-2027';
    banner.className = 'kandy-newyear';
    banner.innerHTML = '<span class="spark left">✦ ✧</span><strong>✨ HAPPY NEW YEAR 2027 ✨</strong><span>Wishing you a year filled with happiness, success and beautiful new beginnings.</span><button type="button">Explore Collections</button><span class="spark right">✧ ✦</span>';
    const publicArea = document.getElementById('public');
    const hero = publicArea?.querySelector('.hero');
    if (hero) hero.insertAdjacentElement('beforebegin', banner);
    else publicArea?.prepend(banner);
    banner.querySelector('button').addEventListener('click', () => {
      banner.remove();
      document.getElementById('collection-title')?.scrollIntoView({behavior:'smooth',block:'start'});
    });
    const eyebrow = document.querySelector('.hero .eyebrow');
    if (eyebrow) eyebrow.textContent = '2027 • NEW YEAR SPECIAL';
    const footer = document.querySelector('footer');
    if (footer) footer.innerHTML = footer.innerHTML.replace('© 2026','© 2027');
  })();

})();


// Admin dashboard restored to the original clean light layout.
// Keep the original admin header and dashboard structure.

/* KANDY TILE customer catalogue: category-first navigation.
   Customer-only: show main categories first, then their folders, then designs.
   Keep admin management, saved catalogue data, and product records unchanged. */
(function kandyCustomerCategoryFirstV5(){
 if(window.__kandyCustomerCategoryFirstV5)return;
 window.__kandyCustomerCategoryFirstV5=true;
 const originalView=window.view;
 if(typeof originalView!=='function')return;
 const $id=id=>document.getElementById(id);
 const style=document.createElement('style');
 style.id='kandy-customer-category-first-v5-style';
 style.textContent='#categories{display:flex!important;flex-wrap:wrap!important;gap:7px!important;align-items:center!important;margin:0 0 8px!important}#categories .folder{padding:7px 12px!important;border-radius:999px!important;font-size:12px!important;min-height:0!important;font-weight:800!important}#folders{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin:0 0 22px}#folders .folder,#categories .folder{cursor:pointer!important}#slideshow{display:grid!important}';
 document.head.appendChild(style);
 function getFolders(){
  try{
   const fromGlobal=Array.isArray(folders)?folders:[];
   const fromTiles=Array.isArray(tiles)?tiles.map(t=>t&&t.folder).filter(Boolean):[];
   return [...new Set([...fromGlobal,...fromTiles].map(x=>String(x).trim()).filter(Boolean))];
  }catch(_){return []}
 }
 function getCategories(){
  try{
   const list=Array.isArray(categories)?categories.map(x=>String(x).trim()).filter(Boolean):[];
   return list.length?list:['Tiles'];
  }catch(_){return ['Tiles']}
 }
 function getFolderCategory(name){
  try{return (folderCategories&&folderCategories[name])||getCategories()[0]}catch(_){return getCategories()[0]}
 }
 function isFolderSelected(){return getFolders().includes(active)}
 function drawCategories(){
  const box=$id('categories');if(!box)return;
  box.replaceChildren();
  const list=getCategories();
  if(activeCategory){
   const back=document.createElement('button');back.type='button';back.className='folder';
   back.textContent='← Main Categories';
   back.onclick=()=>{activeCategory=null;active='Select a folder';$id('search').value='';window.view()};
   box.appendChild(back);
  }
  list.forEach(name=>{
   const b=document.createElement('button');b.type='button';
   b.className='folder'+(activeCategory===name?' active':'');
   b.textContent=name.toLowerCase()==='tiles'?'TILES':name;
   b.onclick=()=>{activeCategory=name;active='Select a folder';$id('search').value='';window.view()};
   box.appendChild(b);
  });
 }
 function drawFolders(){
  const box=$id('folders');if(!box)return;
  box.replaceChildren();
  if(!activeCategory){box.style.display='none';return}
  box.style.display='flex';
  const back=document.createElement('button');back.type='button';back.className='folder';
  back.textContent='← Folders';
  back.onclick=()=>{active='Select a folder';$id('search').value='';window.view()};
  box.appendChild(back);
  getFolders().filter(name=>getFolderCategory(name)===activeCategory).forEach(name=>{
   const b=document.createElement('button');b.type='button';
   b.className='folder'+(active===name?' active':'');
   let count=0;try{count=tiles.filter(t=>t.folder===name).length}catch(_){}
   b.textContent=name+' ('+count+')';
   b.onclick=()=>{active=name;$id('search').value='';window.view()};
   box.appendChild(b);
  });
 }
 window.view=function(){
  const result=originalView.apply(this,arguments);
  drawCategories();
  drawFolders();
  const selected=isFolderSelected()&&!!activeCategory;
  const toolbar=$id('collection-title')?.closest('.toolbar');
  const grid=$id('grid'),empty=$id('empty');
  if(toolbar)toolbar.style.display=selected?'flex':'none';
  if(grid)grid.style.display=selected?'grid':'none';
  if(empty)empty.style.display='none';
  const count=$id('count');
  if(count&&!selected)count.textContent=activeCategory?'Select a folder to view its designs':'Select a main category to view its folders';
  const title=$id('collection-title');
  if(title&&!selected)title.textContent=activeCategory?'Select a Folder':'Main Categories';
  const categoryBox=$id('categories');
  if(categoryBox)categoryBox.style.display='flex';
  return result;
 };
 function start(){
  if(typeof window.view==='function')window.view();
  // Performance fix: avoid observing the entire document subtree on every DOM update.
  const slide=$id('slideshow');if(slide)slide.style.setProperty('display','none','important');
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
  // Price field: keep the existing catalogue UI and workflows, extending only product pricing.
  (function addProductPriceFeature(){
    if (window.__kandyProductPriceFeatureV1) return;
    window.__kandyProductPriceFeatureV1 = true;
    const style = document.createElement('style');
    style.id = 'kandy-product-price-style';
    style.textContent = '.kandy-product-price{display:block;margin-top:8px;color:#c11224;font-size:14px;font-weight:850}.kandy-admin-price{max-width:190px!important}';
    document.head.appendChild(style);

    const form = $('tile-form');
    if (form) {
      const codeInput = $('edit-code');
      if (codeInput && !$('edit-price')) {
        const priceInput = document.createElement('input');
        priceInput.id = 'edit-price';
        priceInput.type = 'number';
        priceInput.min = '0';
        priceInput.step = '0.01';
        priceInput.inputMode = 'decimal';
        priceInput.placeholder = 'Price (Rs.)';
        priceInput.className = codeInput.className;
        priceInput.classList.add('kandy-admin-price');
        priceInput.setAttribute('aria-label', 'Product price in rupees');
        codeInput.insertAdjacentElement('afterend', priceInput);
      }

      // The original submit handler remains responsible for image upload and product edits.
      const originalSubmit = form.onsubmit;
      if (typeof originalSubmit === 'function') {
        form.onsubmit = async function(event) {
          const editingId = editing;
          const beforeCount = tiles.length;
          const rawPrice = $('edit-price') ? $('edit-price').value.trim() : '';
          const price = rawPrice === '' ? null : Number(rawPrice);
          const hasRequiredPhoto = editingId || ($('edit-photo') && $('edit-photo').files[0]);
          if (price !== null && (!Number.isFinite(price) || price < 0)) {
            event.preventDefault();
            alert('Enter a valid non-negative price.');
            return;
          }
          await originalSubmit.call(this, event);
          if (!hasRequiredPhoto) return;
          let product = editingId ? tiles.find(tile => tile.id === editingId) : tiles.slice(beforeCount).at(-1);
          if (!product) return;
          product.price = price;
          save(); // Cloud admins sync this value to Supabase; local backups retain it too.
        };
      }

      const adminList = $('admin-list');
      if (adminList) adminList.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || button.textContent.trim() !== 'Edit' || !editing) return;
        const product = tiles.find(tile => tile.id === editing);
        if ($('edit-price')) $('edit-price').value = product && product.price != null ? product.price : '';
      });
    }

    function formatPrice(value) {
      if (value === undefined || value === null || value === '') return '';
      const amount = Number(value);
      return Number.isFinite(amount) ? 'Rs. ' + amount.toLocaleString('en-LK', {minimumFractionDigits:2, maximumFractionDigits:2}) : '';
    }

    const baseView = window.view;
    if (typeof baseView === 'function') {
      window.view = function() {
        const result = baseView.apply(this, arguments);
        try {
          const query = $('search').value.toLowerCase().trim();
          const items = tiles.filter(tile =>
            (active === 'All Collections' || tile.folder === active) &&
            (!activeCategory || folderCategories[tile.folder] === activeCategory) &&
            (String(tile.number) + ' ' + String(tile.code)).toLowerCase().includes(query)
          );
          items.sort((a,b) => (sortAsc ? 1 : -1) * String(a.number).localeCompare(String(b.number), undefined, {numeric:true}));
          const cards = $('grid').children;
          items.forEach((tile,index) => {
            const details = cards[index] && cards[index].querySelector('.tile-details');
            const priceText = formatPrice(tile.price);
            if (!details) return;
            const oldPrice = details.querySelector('.kandy-product-price');
            if (oldPrice) oldPrice.remove();
            if (priceText) {
              const label = document.createElement('div');
              label.className = 'kandy-product-price';
              label.textContent = priceText;
              details.appendChild(label);
            }
          });
        } catch (error) { console.warn('KANDY TILE price display:', error); }
        return result;
      };
    }

    const baseOpenTile = window.openTile;
    if (typeof baseOpenTile === 'function') {
      window.openTile = function(id) {
        const result = baseOpenTile.apply(this, arguments);
        const product = tiles.find(tile => tile.id === id);
        const side = document.querySelector('.modal-side');
        if (side) {
          let label = $('kandy-modal-price');
          if (!label) {
            label = document.createElement('div');
            label.id = 'kandy-modal-price';
            label.className = 'kandy-product-price';
            const description = side.querySelector('p');
            if (description) description.insertAdjacentElement('beforebegin', label);
            else side.appendChild(label);
          }
          label.textContent = product ? formatPrice(product.price) : '';
          label.hidden = !label.textContent;
        }
        return result;
      };
    }  })();

})();


/* KANDY TILE: full-page category -> folders -> product navigation.
   Reads the complete Supabase catalogue already loaded by cloud-sync.js.
   This changes customer navigation only; admin/data workflows remain untouched. */
(function kandyTilesDedicatedPageV1(){
  if (window.__kandyTilesDedicatedPageV1) return;
  window.__kandyTilesDedicatedPageV1 = true;
  const baseView = window.view;
  if (typeof baseView !== 'function') return;
  const $ = id => document.getElementById(id);
  const main = document.querySelector('#public main');
  if (!main) return;

  const style = document.createElement('style');
  style.id = 'kandy-tiles-dedicated-page-style';
  style.textContent = `
    #kandy-route-heading{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 20px}
    #kandy-route-heading h2{font-size:clamp(23px,4vw,30px);margin:0;font-weight:900}
    #kandy-route-heading p{color:#777;margin:5px 0 0;font-size:13px}
    #kandy-route-heading .folder{white-space:nowrap}
    #categories.kandy-route-category-grid{display:flex!important;flex-wrap:wrap!important;align-items:center;gap:7px!important;margin:8px 0 8px!important;position:sticky;top:60px;z-index:6;background:#f7f7f7;padding:10px 0;border-bottom:1px solid #e8e8ea}
    #categories.kandy-route-category-grid .folder{min-height:0;text-align:center;padding:7px 12px;border-radius:999px;font-size:12px;font-weight:800;box-shadow:0 2px 7px #00000008;white-space:nowrap}
    #folders.kandy-route-folder-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:13px!important;margin:8px 0 24px!important}
    #folders.kandy-route-folder-grid .folder{min-height:78px;text-align:left;padding:17px;border-radius:14px}
    @media(max-width:600px){#categories.kandy-route-category-grid{display:flex!important;flex-wrap:wrap!important;gap:6px!important}#categories.kandy-route-category-grid .folder{min-height:0;padding:7px 10px;font-size:11px}#folders.kandy-route-folder-grid{grid-template-columns:1fr 1fr;gap:9px!important}#folders.kandy-route-folder-grid .folder{padding:13px 10px;font-size:13px}}
  `;
  document.head.appendChild(style);

  let heading = $('kandy-route-heading');
  if (!heading) {
    heading = document.createElement('section');
    heading.id = 'kandy-route-heading';
    main.insertBefore(heading, main.firstChild);
  }
  const hero = document.querySelector('#public .hero');
  const categoryBox = $('categories');
  const folderBox = $('folders');
  const slideshow = $('slideshow');
  const toolbar = document.querySelector('#public .toolbar');
  const grid = $('grid');
  const empty = $('empty');
  const pill = $('total-pill');

  function getRoute(){
    const raw = location.hash.replace(/^#\/?/, '');
    if (!raw) return {page:'categories'};
    const parts = raw.split('/');
    if (parts[0] === 'category' && parts[1]) { try { return {page:'folders',category:decodeURIComponent(parts.slice(1).join('/'))}; } catch (_) { return {page:'categories'}; } }
    if (parts[0].toLowerCase() !== 'tiles') return {page:'categories'};
    if (parts.length >= 3 && parts[1] === 'folder') {
      try { return {page:'products',folder:decodeURIComponent(parts.slice(2).join('/'))}; }
      catch (_) { return {page:'folders'}; }
    }
    return {page:'folders'};
  }
  function go(hash){
    history.pushState(null,'',hash || location.pathname + location.search);
    render();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function makeButton(label, action, active){
    const b=document.createElement('button');
    b.type='button'; b.className='folder'+(active?' active':''); b.textContent=label;
    b.addEventListener('click',action);
    return b;
  }
  function categoryList(){
    // Show every configured main category on the visitor home page.
    const list = Array.isArray(categories) ? categories : [];
    const clean = [...new Set(list.map(name => String(name).trim()).filter(Boolean))];
    return clean.length ? clean : ['TILES'];
  }
  function canonicalCategory(value){
    const wanted=String(value||'').trim().toLocaleLowerCase();
    return categoryList().find(name=>String(name).trim().toLocaleLowerCase()===wanted)
      || categoryList()[0] || 'TILES';
  }
  function categoryForFolder(folder){
    return canonicalCategory(folderCategories[folder] || categoryList()[0] || 'TILES');
  }
  function folderList(category){
    const names = Array.isArray(folders) ? folders : [];
    const all = [...new Set([...names,...tiles.map(t=>t.folder).filter(Boolean)])];
    const wanted=String(category||categoryList()[0]||'TILES').trim().toLocaleLowerCase();
    return all.filter(name => categoryForFolder(name).toLocaleLowerCase()===wanted);
  }
  function countForFolder(name){ return tiles.filter(t=>t.folder===name).length; }
  function hide(el, yes){ if(el) el.style.display=yes?'none':''; }

  function render(){
    const route=getRoute();
    if (route.page==='products') {
      const folderExists=[...new Set([...(Array.isArray(folders)?folders:[]),...tiles.map(t=>t.folder).filter(Boolean)])].includes(route.folder);
      if (!folderExists) route.page='folders';
    }
    if (route.page==='categories') {
      activeCategory=null; active='Select a folder';
    } else {
      activeCategory=route.page==='products'
        ? categoryForFolder(route.folder)
        : canonicalCategory(route.category || categoryList()[0] || 'TILES');
      active=route.page==='products'?route.folder:'Select a folder';
    }

    // Let the established renderer build product cards, search, sort and prices.
    baseView();
    const total=Array.isArray(tiles)?tiles.length:0;
    if(pill) pill.textContent=total+' tile designs';
    hide(hero,route.page!=='categories');
    hide(slideshow,route.page!=='categories');
    hide(categoryBox,false);
    hide(folderBox,false);
    hide(toolbar,route.page!=='products');
    hide(grid,route.page!=='products');
    hide(empty,true);
    heading.replaceChildren();

    if(route.page==='categories'){
      const title=document.createElement('div');
      title.innerHTML='<h2>Main Categories</h2><p>'+total+' tile designs across all collections</p>';
      heading.append(title);
      categoryBox.className='category-bar kandy-route-category-grid';
      categoryBox.replaceChildren();
      categoryList().forEach(name=>{
        const count=name.toLowerCase()==='tiles'
          ? total
          : tiles.filter(t=>(folderCategories[t.folder]||'')===name).length;
        categoryBox.append(makeButton(name.toUpperCase()+'  ·  '+count,()=>go(name.toLowerCase()==='tiles'?'#tiles':'#category/'+encodeURIComponent(name)),false));
      });
      hide(folderBox,true);
      return;
    }

    if(route.page==='folders'){
      const back=makeButton('← Main Categories',()=>go(''),false);
      const title=document.createElement('div');
      title.innerHTML='<h2>'+(activeCategory||'TILES')+'</h2><p>'+total+' tile designs · '+folderList(activeCategory).length+' folders</p>';
      heading.append(back,title);

      // Keep all main-category shortcuts visible on the category folders page.
      // Switching category opens its folders directly without returning home.
      categoryBox.className='category-bar kandy-route-category-grid';
      categoryBox.replaceChildren();
      categoryList().forEach(name=>{
        const count=name.toLowerCase()==='tiles'
          ? total
          : tiles.filter(t=>(folderCategories[t.folder]||'')===name).length;
        categoryBox.append(makeButton(
          name.toUpperCase()+'  ·  '+count,
          ()=>go(name.toLowerCase()==='tiles'?'#tiles':'#category/'+encodeURIComponent(name)),
          String(name).toLowerCase()===String(activeCategory).toLowerCase()
        ));
      });
      hide(categoryBox,false);
      folderBox.className='folder-bar kandy-route-folder-grid';
      folderBox.replaceChildren();
      folderList(activeCategory).forEach(name=>{
        folderBox.append(makeButton(name+'  ·  '+countForFolder(name),()=>go('#tiles/folder/'+encodeURIComponent(name)),false));
      });
      return;
    }

    const title=document.createElement('div');
    title.innerHTML='<h2>'+route.folder+'</h2><p>'+countForFolder(route.folder)+' tile designs</p>';
    heading.append(title);

    // Keep main-category shortcuts visible inside an opened folder too.
    // Selecting another category navigates directly to that category's folders.
    categoryBox.className='category-bar kandy-route-category-grid';
    categoryBox.replaceChildren();
    categoryList().forEach(name=>{
      const count=name.toLowerCase()==='tiles'
        ? total
        : tiles.filter(t=>(folderCategories[t.folder]||'')===name).length;
      categoryBox.append(makeButton(
        name.toUpperCase()+'  ·  '+count,
        ()=>go(name.toLowerCase()==='tiles'?'#tiles':'#category/'+encodeURIComponent(name)),
        String(name).toLowerCase()===String(activeCategory).toLowerCase()
      ));
    });
    hide(categoryBox,false);
    folderBox.className='folder-bar';
    folderBox.replaceChildren();
    if(toolbar) toolbar.style.display='flex';
    if(grid) grid.style.display='grid';
    if(empty) empty.style.display='none';
  }

  window.view=render;

  // Refresh the home-page sample with a new random selection every 9 seconds.
  if (typeof slideTimer !== 'undefined' && slideTimer) clearInterval(slideTimer);
  slideTimer=setInterval(()=>{ if(typeof renderSlideshow==='function') renderSlideshow(); },9000);

  window.addEventListener('popstate',render);
  window.addEventListener('hashchange',render);
  render();
})();

/* KANDY TILE customer-home discovery cards.
   Added independently so the existing catalogue, folders, admin and Supabase logic stay intact. */
(() => {
  'use strict';
  if (document.getElementById('kandy-home-extras')) return;
  const categoryBar = document.getElementById('categories');
  if (!categoryBar) return;

  const style = document.createElement('style');
  style.textContent = `
    .kandy-home-extras{max-width:1280px;margin:0 auto;padding:8px 22px 28px}
    .khe-tools{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:12px;margin-top:17px}
    .khe-tool{background:#fff;border:1px solid var(--line,#e8e8ea);border-radius:13px;padding:14px}
    .khe-tool strong{font-size:13px;display:block;margin-bottom:5px}
    .khe-tool p{font-size:11px;color:var(--muted,#6e747b);margin:0 0 10px}
    .khe-search-row{display:flex;gap:7px}
    .khe-search-row input{min-width:0;flex:1;border:1px solid #ddd;border-radius:9px;padding:10px;font:inherit;font-size:12px}
    .khe-search-row button,.khe-link{border:0;border-radius:9px;background:#202124;color:#fff;padding:9px 12px;font-size:11px;font-weight:800;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
    .khe-link.gold{background:#c6a45b;color:#171717}
    @media(max-width:650px){.kandy-home-extras{padding:5px 14px 22px}.khe-tools{grid-template-columns:1fr}}
  `;
  document.head.appendChild(style);

  const section = document.createElement('section');
  section.id = 'kandy-home-extras';
  section.className = 'kandy-home-extras';
  section.innerHTML = `
    <div class="khe-tools">
      <div class="khe-tool"><strong>Find Your Tile</strong><p>Search by tile number or product code.</p><div class="khe-search-row"><input id="khe-search-input" placeholder="e.g. GC 22667A" aria-label="Search tile number or product code"><button type="button" id="khe-search-button">Search</button></div></div>
      <div class="khe-tool"><strong>Browse Collections</strong><p>Open the existing folders and explore all designs.</p><a class="khe-link gold" href="#folders" id="khe-browse">Explore collections →</a></div>
      <div class="khe-tool"><strong>Need Help Choosing?</strong><p>Ask our team about designs, availability and prices.</p><a class="khe-link" href="https://wa.me/94713222888" target="_blank" rel="noopener">WhatsApp KANDY TILE ↗</a></div>
    </div>`;

  categoryBar.insertAdjacentElement('afterend', section);

  const runSearch = () => {
    const source = document.getElementById('khe-search-input');
    const target = document.getElementById('search');
    if (!source || !target) return;
    target.value = source.value.trim();
    target.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof window.view === 'function') window.view();
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus({ preventScroll: true });
  };
  document.getElementById('khe-search-button').addEventListener('click', runSearch);
  document.getElementById('khe-search-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') runSearch();
  });
  document.getElementById('khe-browse').addEventListener('click', () => {
    setTimeout(() => document.getElementById('folders')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  });
})();

/* KANDY TILE: live random gallery below the homepage discovery cards
   Uses the live catalogue array, so newly synced products appear automatically. */
(() => {
  'use strict';
  if (document.getElementById('kandy-live-random-gallery')) return;

  const style = document.createElement('style');
  style.id = 'kandy-live-random-gallery-style';
  style.textContent = `
    #kandy-live-random-gallery{max-width:1280px;margin:0 auto;padding:10px 22px 34px}
    #kandy-live-random-gallery .klrg-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:0 0 14px}
    #kandy-live-random-gallery h2{font-size:clamp(20px,3vw,25px);margin:0;font-weight:900;letter-spacing:-.45px}
    #kandy-live-random-gallery .klrg-sub{font-size:12px;color:#777;margin:5px 0 0}
    #kandy-live-random-gallery .klrg-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
    #kandy-live-random-gallery .klrg-card{display:block;width:100%;padding:0;text-align:left;overflow:hidden;background:#fff;border:1px solid #e8e8ea;border-radius:13px;color:#171717;cursor:pointer;box-shadow:0 2px 8px #00000008;transition:transform .2s,box-shadow .2s}
    #kandy-live-random-gallery .klrg-card:hover{transform:translateY(-3px);box-shadow:0 9px 22px #00000012}
    #kandy-live-random-gallery .klrg-card img{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;background:#f0f0f0}
    #kandy-live-random-gallery .klrg-info{padding:9px 10px 11px;min-width:0}
    #kandy-live-random-gallery .klrg-code{font-size:12px;font-weight:850;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #kandy-live-random-gallery .klrg-folder{font-size:10px;color:#777;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    @media(max-width:700px){#kandy-live-random-gallery{padding:8px 14px 25px}#kandy-live-random-gallery .klrg-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}}
  `;
  document.head.appendChild(style);

  const section = document.createElement('section');
  section.id = 'kandy-live-random-gallery';
  section.setAttribute('aria-label','Random tile designs');
  section.innerHTML = '<div class="klrg-head"><div><h2>Discover More Designs</h2><p class="klrg-sub">Fresh random designs from all collections · updates every 5 seconds</p></div></div><div class="klrg-grid" id="klrg-grid"></div>';
  const extras = document.getElementById('kandy-home-extras');
  const footer = document.querySelector('#public footer');
  if (extras) extras.insertAdjacentElement('afterend', section);
  else if (footer) footer.insertAdjacentElement('beforebegin', section);
  else document.querySelector('#public main')?.appendChild(section);

  let lastIds = [];
  function shuffle(items) {
    const result = items.slice();
    for (let i=result.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  }
  function renderGallery() {
    const box = document.getElementById('kandy-live-random-gallery');
    const grid = document.getElementById('klrg-grid');
    if (!box || !grid) return;
    const home = !location.hash || location.hash === '#';
    box.style.display = home ? '' : 'none';
    if (!home) return;
    const source = Array.isArray(tiles) ? tiles.filter(t => t && t.image) : [];
    if (!source.length) { grid.replaceChildren(); return; }
    let shuffled = shuffle(source);
    let picks = shuffled.slice(0, Math.min(10, shuffled.length));
    if (source.length > 10 && picks.every((item,i) => item.id === lastIds[i])) {
      picks = shuffled.slice(10,20);
      if (!picks.length) picks = shuffled.slice(0,10);
    }
    lastIds = picks.map(item => item.id);
    grid.replaceChildren();
    picks.forEach(tile => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'klrg-card';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = 'Tile ' + String(tile.number || tile.code || '');
      img.src = tile.image;
      const info = document.createElement('div');
      info.className = 'klrg-info';
      const code = document.createElement('div');
      code.className = 'klrg-code';
      code.textContent = tile.code || tile.number || 'Tile design';
      const folder = document.createElement('div');
      folder.className = 'klrg-folder';
      folder.textContent = tile.folder || 'Collection';
      info.append(code,folder);
      card.append(img,info);
      card.addEventListener('click',() => {
        if (typeof openTile === 'function') openTile(tile.id);
      });
      grid.appendChild(card);
    });
  }

  const previousView = window.view;
  if (typeof previousView === 'function') {
    window.view = function() {
      const result = previousView.apply(this,arguments);
      renderGallery();
      return result;
    };
  }
  renderGallery();
  window.addEventListener('hashchange',renderGallery);
  window.addEventListener('popstate',renderGallery);
  // Performance fix: do not rebuild and reload 10 random product images every 5 seconds.
  // The gallery still renders on initial load and normal route changes.
})();

/* KANDY TILE premium cover — replaces the old room-photo cover only. */
(() => {
  if (document.getElementById('kandy-premium-cover-style')) return;
  const style = document.createElement('style');
  style.id = 'kandy-premium-cover-style';
  style.textContent = `
    #public .hero{
      color:#fff;
      background:
        radial-gradient(ellipse at 92% 82%,rgba(177,22,30,.42),transparent 42%),
        linear-gradient(112deg,#050505 0%,#101010 54%,#27090d 100%);
      position:relative;overflow:hidden;
    }
    #public .hero:after{
      content:"";position:absolute;inset:0;pointer-events:none;opacity:.34;
      background:linear-gradient(132deg,transparent 0 57%,rgba(218,171,76,.8) 57.15%,transparent 57.7%),
                 linear-gradient(160deg,transparent 0 82%,rgba(218,171,76,.45) 82.15%,transparent 82.6%);
    }
    #public .hero-inner{position:relative;z-index:1;gap:28px;padding-top:42px;padding-bottom:42px}
    #public .hero .eyebrow{color:#e8bd68}
    #public .hero h1{max-width:720px}
    #public .hero h1:after{content:"";display:block;width:56px;height:4px;background:#d71920;margin-top:13px}
    #public .hero-graphic{
      display:block!important;position:relative;flex:0 0 min(39%,390px);
      width:min(39%,390px);height:260px;border:0;border-radius:0;overflow:visible;
      box-shadow:none;transform:none;background:transparent;
    }
    #public .hero-graphic img{display:none!important}
    #public .hero-graphic .kandy-cover-stage{
      position:absolute;inset:0;perspective:900px;overflow:hidden;
      background:radial-gradient(ellipse at 55% 93%,#8d682d55,transparent 42%);
    }
    #public .kandy-cover-stage:before{
      content:"";position:absolute;left:2%;right:-4%;bottom:5%;height:20%;
      background:linear-gradient(180deg,#292522,#080808 70%);transform:skewY(-5deg);
      box-shadow:0 18px 24px #0009;border-top:1px solid #d5a84d;
    }
    #public .kandy-slab{
      position:absolute;bottom:17%;width:35%;height:75%;border:1px solid #ffffff66;
      border-radius:3px;box-shadow:12px 15px 22px #0009;transform:skewY(-4deg) rotateY(-13deg);
    }
    #public .kandy-slab.one{right:3%;height:82%;background:linear-gradient(135deg,#e8d5b2,#b79b70 45%,#f4e8d3)}
    #public .kandy-slab.two{right:24%;height:72%;background:linear-gradient(135deg,#a9adb0,#656b70 48%,#d0d0cc)}
    #public .kandy-slab.three{
      right:45%;height:63%;
      background-color:#e9e7e1;
      background-image:repeating-linear-gradient(145deg,transparent 0 35px,#b8b6ae55 36px,#fff9 38px,transparent 40px 72px),
                       linear-gradient(135deg,#fff,#c9c8c2);
    }
    #public .kandy-cover-plant{position:absolute;left:5%;bottom:16%;width:22%;height:45%;z-index:2}
    #public .kandy-cover-plant:before{
      content:"";position:absolute;left:34%;bottom:0;width:34%;height:31%;
      background:linear-gradient(90deg,#765021,#e1b85d 48%,#7b5425);border-radius:2px 2px 8px 8px;
      box-shadow:0 7px 10px #0008;
    }
    #public .kandy-cover-plant:after{
      content:"";position:absolute;left:0;bottom:27%;width:100%;height:72%;
      background:radial-gradient(ellipse at 50% 95%,#7bb348 0 8%,transparent 9%),
      conic-gradient(from 205deg at 50% 100%,transparent 0 8%,#3d773c 9% 15%,transparent 16% 23%,#5c963e 24% 30%,transparent 31% 38%,#39733b 39% 45%,transparent 46% 53%,#78a947 54% 60%,transparent 61% 68%,#2f6939 69% 75%,transparent 76% 100%);
      filter:drop-shadow(0 2px 3px #0008);
    }
    @media(max-width:650px){
      #public .hero-inner{padding:26px 17px 24px;gap:10px;align-items:center}
      #public .hero-inner>div:first-child{min-width:0;flex:1}
      #public .hero h1{font-size:clamp(28px,7vw,39px);letter-spacing:-1px}
      #public .hero p{font-size:13px;line-height:1.55}
      #public .hero-graphic{display:block!important;flex:0 0 34%;width:34%;height:155px;min-width:100px}
      #public .kandy-slab{width:39%}
      #public .kandy-slab.two{right:24%}
      #public .kandy-slab.three{right:45%}
      #public .hero .contact{gap:7px}
      #public .hero .contact-action{font-size:11px;padding:9px 10px;width:auto}
      #public .hero .pill{font-size:10px;padding:6px 9px}
    }
    @media(max-width:390px){
      #public .hero-inner{padding-left:13px;padding-right:13px;gap:5px}
      #public .hero-graphic{flex-basis:31%;width:31%;height:130px;min-width:88px}
      #public .hero h1{font-size:27px}
      #public .hero p{font-size:12px}
    }
  `;
  document.head.appendChild(style);
  const setCover = () => {
    const cover = document.getElementById('cover');
    if (!cover) return;
    cover.innerHTML = '<div class="kandy-cover-stage" aria-label="Premium marble tile display"><div class="kandy-slab one"></div><div class="kandy-slab two"></div><div class="kandy-slab three"></div><div class="kandy-cover-plant"></div></div>';
  };
  setCover();
  if (typeof view === 'function') {
    const previousView = view;
    view = function() { previousView.apply(this, arguments); setCover(); };
  }
})();


/* KANDY TILE: set the requested bathroom retreat image as the main hero cover only. */
(() => {
  const imageUrl = 'https://i.ibb.co/d32rbzM/Luxurious-Marble-Bathroom-Retreat.png';
  const style = document.createElement('style');
  style.id = 'kandy-main-cover-image-style';
  style.textContent = `
    #public .hero-graphic{
      display:block!important;position:relative;flex:0 0 min(43%,520px);
      width:min(43%,520px);height:290px;min-width:0;overflow:hidden;
      border:1px solid rgba(218,171,76,.65);border-radius:16px;
      box-shadow:0 18px 42px #0008;transform:none;background:#171717;
    }
    #public .hero-graphic img{
      display:block!important;width:100%;height:100%;object-fit:cover;
      object-position:center;border:0;border-radius:0;
    }
    #public .hero-graphic .kandy-cover-stage{display:none!important}
    @media(max-width:650px){
      #public .hero-inner{align-items:center}
      #public .hero-graphic{display:block!important;flex:0 0 35%;width:35%;height:155px;min-width:96px}
    }
    @media(max-width:390px){
      #public .hero-graphic{flex-basis:32%;width:32%;height:132px;min-width:86px}
    }
  `;
  document.head.appendChild(style);

  const setMainCover = () => {
    const cover = document.getElementById('cover');
    if (!cover) return;
    let image = cover.querySelector('img[data-kandy-main-cover]');
    if (!image) {
      image = document.createElement('img');
      image.dataset.kandyMainCover = 'true';
      cover.replaceChildren(image);
    }
    image.src = imageUrl;
    image.alt = 'Luxurious marble bathroom retreat';
    image.loading = 'eager';
    image.decoding = 'async';
  };

  setMainCover();
  if (typeof window.view === 'function' && !window.view.__kandyMainCoverWrapped) {
    const previousView = window.view;
    const wrappedView = function() {
      const result = previousView.apply(this, arguments);
      setMainCover();
      return result;
    };
    wrappedView.__kandyMainCoverWrapped = true;
    window.view = wrappedView;
  }
  // Load the separate admin Image Export feature without rewriting the large index.html.
  const imageExportScript = document.createElement('script');
  imageExportScript.src = 'image-export.js?v=3';
  imageExportScript.defer = true;
  document.head.appendChild(imageExportScript);

})();


/* KANDY TILE premium animated visual refresh */
(()=>{if(document.getElementById('kandy-premium-motion-refresh'))return;
const s=document.createElement('style');s.id='kandy-premium-motion-refresh';s.textContent=`
:root{--kt-gold:#d9b45d;--kt-red:#a90e1d}
html{scroll-behavior:smooth}
body{background:radial-gradient(ellipse at 15% 5%,#f4eee2 0,transparent 34%),#f7f7f7}
#public header{background:rgba(255,255,255,.92);backdrop-filter:blur(16px);box-shadow:0 5px 24px #0000000a}
#public .top{min-height:70px}
#public .brand{transition:transform .25s;letter-spacing:-1.7px}
#public .brand:hover{transform:translateY(-2px)}
#public .brand strong{background:linear-gradient(120deg,#a70f1d,#e2b95e 55%,#9d111d);background-clip:text;-webkit-background-clip:text;color:transparent}
#public .hero{position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 78% 20%,#9b2531 0,transparent 34%),linear-gradient(115deg,#08090b,#1a1715 55%,#3b1016)}
#public .hero:before{content:"";position:absolute;inset:-40%;z-index:0;pointer-events:none;background:conic-gradient(from 30deg at 70% 40%,transparent 0 25%,#d9b45d18 29%,transparent 34% 100%);animation:kt-turn 28s linear infinite}
#public .hero-inner{position:relative;z-index:1;animation:kt-rise .85s ease both}
#public .hero h1{background:linear-gradient(100deg,#fff 10%,#ffe4a0 52%,#fff 90%);background-size:220% auto;background-clip:text;-webkit-background-clip:text;color:transparent;animation:kt-shine 7s linear infinite}
#public .hero-graphic{animation:kt-float 6s ease-in-out infinite}
#public .hero-graphic img{transition:transform .8s ease}
#public .hero-graphic:hover img{transform:scale(1.045)}
#public .hero .contact-action{box-shadow:0 5px 18px #0003;transition:transform .22s,box-shadow .22s}
#public .hero .contact-action:hover{transform:translateY(-3px);box-shadow:0 10px 24px #0005}
#public main{padding-top:34px}
#public .folder{position:relative;overflow:hidden;border:1px solid #e6dfd1;border-radius:999px;padding:11px 18px;background:linear-gradient(145deg,#fff,#f8f5ef);box-shadow:0 3px 10px #00000007;transition:all .22s}
#public .folder:hover{transform:translateY(-2px);border-color:#c9a34d;box-shadow:0 8px 20px #9b77251c}
#public .folder.active{background:linear-gradient(120deg,#8f0e1a,#c61a2b);border-color:#a80f20;box-shadow:0 7px 18px #a80f2033}
#public .toolbar{margin-top:22px;margin-bottom:18px}
#public .toolbar h2{font-size:clamp(23px,3vw,30px);font-weight:900;letter-spacing:-.8px}
#public .toolbar h2:after{content:"";display:block;width:42px;height:3px;margin-top:8px;border-radius:5px;background:linear-gradient(90deg,#a90e1d,#d9b45d)}
#public .search{border-color:#e4ded2;box-shadow:0 4px 14px #00000006;transition:box-shadow .2s}
#public .search:focus-within{border-color:#c9a34d;box-shadow:0 0 0 4px #d9b45d20}
#public .grid{gap:19px}
#public .tile{position:relative;border:1px solid #e9e4dc;border-radius:16px;box-shadow:0 5px 18px #18120b0a;animation:kt-card .55s both;transition:transform .28s,box-shadow .28s,border-color .28s}
#public .tile:hover{transform:translateY(-7px) scale(1.012);border-color:#d8bd7b;box-shadow:0 17px 34px #271b101c}
#public .tile-image{transition:transform .65s cubic-bezier(.2,.8,.2,1)}
#public .tile:hover .tile-image{transform:scale(1.055)}
#public .tile-code{color:#a70f1d}
#public .slide-card{border-radius:14px;border-color:#e8e1d5;box-shadow:0 4px 14px #00000008;transition:transform .25s,box-shadow .25s}
#public .slide-card:hover{transform:translateY(-5px);box-shadow:0 12px 24px #00000016}
#public .slide-card img{transition:transform .5s}
#public .slide-card:hover img{transform:scale(1.06)}
#public footer{background:#111;color:#d9d1c1;border-top:1px solid #9a7838;padding:30px 20px}
#public footer:before{content:"KANDY TILE  ✦  REFLECT YOUR DREAM";display:block;color:#e3c477;font-weight:850;letter-spacing:2px;margin-bottom:8px}
#overlay .modal{border:1px solid #d7c18d;box-shadow:0 28px 90px #0008;animation:kt-modal .28s ease both}
#overlay .modal-side{background:linear-gradient(145deg,#fff,#f8f4eb)}
#overlay .close{transition:transform .2s}
#overlay .close:hover{transform:rotate(90deg)}
@keyframes kt-rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
@keyframes kt-card{from{opacity:0;transform:translateY(13px)}to{opacity:1;transform:translateY(0)}}
@keyframes kt-modal{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes kt-float{0%,100%{translate:0 0}50%{translate:0 -7px}}
@keyframes kt-turn{to{transform:rotate(360deg)}}
@keyframes kt-shine{to{background-position:220% center}}
@media(max-width:650px){#public .top{min-height:60px}#public main{padding-top:23px}#public .grid{gap:11px}#public .tile{border-radius:13px}#public .tile:hover{transform:translateY(-3px)}#public .folder{padding:9px 13px;font-size:12px}}
@media(prefers-reduced-motion:reduce){#public *,#overlay *,#kandy-newyear-2027 *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`;document.head.appendChild(s);
const cards=()=>document.querySelectorAll('#public .grid .tile').forEach((x,i)=>x.style.animationDelay=Math.min(i,12)*28+'ms');
cards();if(typeof window.view==='function'&&!window.view.__kandyMotionRefresh){const old=window.view;const wrapped=function(){const r=old.apply(this,arguments);cards();return r};wrapped.__kandyMotionRefresh=true;window.view=wrapped}
})();


/* KANDY TILE ADMIN DARK MODE */
(function(){
  if(document.getElementById('kt-admin-dark-theme')) return;
  const style=document.createElement('style');
  style.id='kt-admin-dark-theme';
  style.textContent=`
  #admin{color:#f3f4f6;background:linear-gradient(135deg,#080b12,#111827 55%,#17111b);min-height:100vh;padding-top:1px}
  #admin .admin-panel{background:linear-gradient(145deg,#171d2a,#101521);border:1px solid #30394a;color:#f3f4f6;border-radius:18px;box-shadow:0 14px 38px #0005}
  #admin .admin-panel h2,#admin .admin-panel h3{color:#fff}
  #admin .notice{color:#aab4c5}
  #admin input,#admin select{background:#0b1220;color:#f4f6fb;border:1px solid #3a465a;border-radius:10px;color-scheme:dark}
  #admin input::placeholder{color:#8491a5}
  #admin button:not(.primary){background:#202a3a;color:#e9eef8;border:1px solid #3b4960;border-radius:10px;padding:10px 14px;font-weight:700}
  #admin button:not(.primary):hover{background:#2c3a50;border-color:#d4a94d}
  #admin .primary{background:linear-gradient(135deg,#c11224,#8e1020)!important;color:#fff!important;border:1px solid #e04a58!important;box-shadow:0 5px 16px #c1122438}
  #admin .admin-item{background:#111a29;border:1px solid #344156;color:#f3f4f6;border-radius:14px}
  #admin .admin-item img{border:1px solid #3b4659}
  #admin .admin-item button{background:#202a3a;color:#f1f5f9;border-color:#45536a}
  #admin #login-message{color:#fbbf24}
  #admin label{color:#d8dfeb}
  #admin .admin-panel{transition:border-color .25s,transform .25s}
  #admin .admin-panel:hover{border-color:#58677f}
  @media(max-width:650px){#admin{padding-top:0}#admin .admin-panel{border-radius:14px}}
  `;
  document.head.appendChild(style);
})();


/* KANDY TILE — unified luxury theme, fixed featured image and home navigation */
(()=> {
  if(document.getElementById('kt-unified-luxury-theme')) return;
  const style=document.createElement('style');
  style.id='kt-unified-luxury-theme';
  style.textContent=`
    :root{--kt-ink:#111014;--kt-gold:#d9b45d;--kt-red:#a80f20;--kt-cream:#f5f1e9}
    html{scroll-behavior:smooth}
    body{background:linear-gradient(145deg,#f7f4ed 0%,#fff 45%,#f0e9dc 100%);color:#17151a}
    #public header{background:rgba(13,13,16,.96);border-bottom:1px solid #b68b3c;box-shadow:0 8px 28px #0002;backdrop-filter:blur(16px)}
    #public .top{min-height:76px}
    #public .brand{color:#fff!important;cursor:pointer;user-select:none;letter-spacing:-1.5px;text-shadow:0 2px 12px #0008;transition:transform .2s}
    #public .brand:hover{transform:translateY(-2px)}
    #public .brand strong{color:#e3bd69!important;background:none!important;-webkit-text-fill-color:#e3bd69}
    #public .top .tag{color:#d8c59c;letter-spacing:2px}
    #public .top button,#public .admin-btn{background:linear-gradient(135deg,#d9b45d,#f3dfaa)!important;color:#17120a!important;border:1px solid #f2d78e!important;border-radius:999px!important;font-weight:850;box-shadow:0 4px 14px #d9b45d25}
    #public .hero{background:radial-gradient(ellipse at 82% 15%,#6d1c24 0,transparent 38%),linear-gradient(115deg,#08090b,#1c1714 60%,#3a0c13)!important}
    #public .hero-inner{padding-top:48px;padding-bottom:48px}
    #public .hero .eyebrow{color:#e5bd67}
    #public .hero h1{letter-spacing:-1.7px}
    #public .hero p{color:#e3ded5}
    #kandy-newyear-2027{background:linear-gradient(110deg,#090909,#3b2a0d 48%,#090909)!important;border-bottom:1px solid #d9b45d!important;color:#fff0c4!important}
    #kandy-newyear-2027 strong{color:#ffe29a!important}
    #kandy-newyear-2027 button{background:linear-gradient(135deg,#f5dfaa,#c69a42)!important;color:#17120a!important;border:0!important}
    #public main{max-width:1320px;padding-top:34px}
    #public .category-bar .folder,#public .folder{background:linear-gradient(145deg,#fff,#f3eee4);border:1px solid #d9c9a7;color:#272018;border-radius:12px;box-shadow:0 5px 16px #2c21100a;transition:transform .2s,box-shadow .2s}
    #public .folder:hover{transform:translateY(-3px);box-shadow:0 10px 22px #8a68251c;border-color:#c8a24f}
    #public .folder.active{background:linear-gradient(120deg,#8e0d1b,#c51a2b);color:#fff;border-color:#b51324}
    #public .toolbar h2,#kandy-home-extras h2,#kandy-live-random-gallery h2{color:#211a14}
    #public .search{border:1px solid #d8c9ab;background:#fffdf9;border-radius:14px}
    #public .search:focus-within{border-color:#bd9444;box-shadow:0 0 0 4px #d9b45d22}
    #public .search input{color:#201b16}
    #public .grid{gap:18px}
    #public .tile{background:#fff;border:1px solid #e5dccb;border-radius:17px;box-shadow:0 7px 22px #21190c0c;overflow:hidden}
    #public .tile:hover{border-color:#c8a24f;box-shadow:0 16px 32px #21190c1c;transform:translateY(-5px)}
    #public .tile-details{background:linear-gradient(180deg,#fff,#faf7f0)}
    #public .tile-code{color:#a80f20}
    #public footer{background:#0d0d10!important;color:#d6c8a8!important;border-top:1px solid #b68b3c!important}
    #public footer:before{color:#e3bd69!important}
    #public .khe-tool{background:linear-gradient(145deg,#fff,#f5f0e6);border:1px solid #e0d2b6;border-radius:15px;box-shadow:0 6px 20px #21190c0a}
    #public .khe-tool strong{color:#211a14}
    #public .khe-tool p{color:#746b5d}
    #public .khe-search-row input{background:#fff;border-color:#d9c9a7;color:#211a14}
    #public .khe-search-row button,#public .khe-link{background:#17151a;color:#f2d58f;border:1px solid #b58a3c}
    #public .khe-link.gold{background:#d9b45d;color:#17120a}
    #kt-fixed-featured{max-width:1320px;margin:0 auto;padding:14px 22px 30px}
    #kt-fixed-featured .kt-feature-card{display:flex;align-items:center;gap:18px;max-width:540px;background:#fff;border:1px solid #dfd1b3;border-radius:16px;overflow:hidden;box-shadow:0 10px 28px #21190c12;color:#211a14;text-align:left;padding:0;cursor:pointer}
    #kt-fixed-featured img{display:block;width:132px;height:132px;object-fit:cover;background:#eee}
    #kt-fixed-featured .kt-feature-copy{padding:12px 15px 12px 0}
    #kt-fixed-featured strong{display:block;font-size:15px;font-weight:900}
    #kt-fixed-featured span{display:block;color:#81745f;font-size:12px;margin-top:6px}
    #kt-fixed-featured .kt-feature-label{color:#a80f20;font-size:10px;font-weight:900;letter-spacing:1.5px;margin-bottom:5px}
    #overlay .modal{border:1px solid #d3b66e;box-shadow:0 28px 90px #0008}
    #overlay .modal-side{background:linear-gradient(145deg,#fff,#f7f0e2)}
    #overlay .modal-actions button{background:#17151a;color:#f5d98f;border:1px solid #b58a3c}
    #overlay .modal-actions a{background:#168446;border:0}
    @media(max-width:650px){
      #public .top{min-height:64px;padding:11px 13px}
      #public .top .tag{display:none}
      #public .hero-inner{padding:30px 17px}
      #public main{padding:23px 14px 45px}
      #kt-fixed-featured{padding:8px 14px 22px}
      #kt-fixed-featured .kt-feature-card{width:100%;gap:12px}
      #kt-fixed-featured img{width:108px;height:108px}
      #public .tile{border-radius:13px}
    }
    @media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}#public *{animation:none!important;transition:none!important}}
  `;
  document.head.appendChild(style);

  // Make the KANDY TILE logo a reliable Home button from every catalogue route.
  const brand=document.querySelector('#public .brand');
  if(brand){
    brand.setAttribute('role','button');
    brand.setAttribute('tabindex','0');
    brand.setAttribute('aria-label','Kandy Tile home');
    brand.addEventListener('click',()=>{
      if(location.hash) history.pushState(null,'',location.pathname+location.search);
      window.dispatchEvent(new Event('hashchange'));
      if(typeof window.view==='function') window.view();
      window.scrollTo({top:0,behavior:'smooth'});
    });
    brand.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();brand.click();}
    });
  }

  // Show one stable featured product photo only; do not rotate/randomize it on refresh.
  function installFixedFeatured(){
    const list=(()=>{try{return Array.isArray(tiles)?tiles:[]}catch(e){return []}})();
    const featured=list.find(t=>String(t.id)==='GLOSS-0'&&t.image)||list.filter(t=>t&&t.image).slice().sort((a,b)=>String(a.id||'').localeCompare(String(b.id||'')))[0];
    if(!featured)return false;
    const slideshow=document.getElementById('slideshow');
    if(slideshow){
      let section=document.getElementById('kt-fixed-featured');
      if(!section){
        section=document.createElement('section');
        section.id='kt-fixed-featured';
        slideshow.insertAdjacentElement('afterend',section);
      }
      if(section.dataset.tileId!==String(featured.id)){
        section.dataset.tileId=String(featured.id||'');
        const card=document.createElement('button');
        card.type='button';card.className='kt-feature-card';
        const img=document.createElement('img');
        img.src=featured.image;img.alt='Featured Kandy Tile design';img.loading='eager';
        const copy=document.createElement('div');copy.className='kt-feature-copy';
        const label=document.createElement('div');label.className='kt-feature-label';label.textContent='FEATURED DESIGN';
        const name=document.createElement('strong');name.textContent=featured.code||('Tile '+(featured.number||'Design'));
        const detail=document.createElement('span');detail.textContent=(featured.folder||'Kandy Tile Collection')+' · View design';
        copy.append(label,name,detail);card.append(img,copy);
        card.addEventListener('click',()=>{if(typeof openTile==='function')openTile(featured.id)});
        section.replaceChildren(card);
      }
      slideshow.style.display='none';
    }
    const randomGallery=document.getElementById('kandy-live-random-gallery');
    if(randomGallery)randomGallery.style.display='none';
    return true;
  }
  if(!installFixedFeatured()){
    let tries=0;
    const wait=setInterval(()=>{tries++;if(installFixedFeatured()||tries>40)clearInterval(wait)},500);
  }
  // Stop the old auto-changing slideshow timer.
  try{if(typeof slideTimer!=='undefined'&&slideTimer)clearInterval(slideTimer)}catch(e){}
  // If other catalogue renderers recreate the slideshow, keep the same single image.
  const slide=document.getElementById('slideshow');
  if(slide&&typeof MutationObserver!=='undefined'){
    const observer=new MutationObserver(()=>{if(installFixedFeatured())slide.replaceChildren()});
    observer.observe(slide,{childList:true,subtree:true});
  }
})();


/* Logo must always navigate to the true homepage from every route. */
(()=> {
  const brand=document.querySelector('#public .brand');
  if(!brand||brand.dataset.ktHardHome==='1')return;
  brand.dataset.ktHardHome='1';
  brand.setAttribute('role','link');
  brand.setAttribute('tabindex','0');
  brand.setAttribute('aria-label','Kandy Tile - Go to homepage');
  const home=()=>window.location.assign(window.location.pathname+window.location.search);
  brand.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();home()},true);
  brand.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();home()}
  },true);
})();


/* Keep the selected bathroom hero cover permanently; prevent old cover reappearing on route return. */
(()=> {
  const imageUrl='https://i.ibb.co/d32rbzM/Luxurious-Marble-Bathroom-Retreat.png';
  const ensureCover=()=>{
    const cover=document.getElementById('cover');
    if(!cover)return;
    let image=cover.querySelector('img[data-kandy-main-cover]');
    if(!image){
      image=document.createElement('img');
      image.dataset.kandyMainCover='true';
      image.alt='Luxurious marble bathroom retreat';
      image.loading='eager';
      image.decoding='async';
      cover.replaceChildren(image);
    }
    if(image.getAttribute('src')!==imageUrl)image.src=imageUrl;
    image.alt='Luxurious marble bathroom retreat';
    image.style.cssText='display:block!important;width:100%;height:100%;object-fit:cover;object-position:center';
  };
  const start=()=>{
    const cover=document.getElementById('cover');
    if(!cover)return false;
    ensureCover();
    if(!cover.dataset.ktCoverLocked){
      cover.dataset.ktCoverLocked='1';
      const observer=new MutationObserver(()=>ensureCover());
      observer.observe(cover,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
    }
    return true;
  };
  if(!start()){
    let attempts=0;
    const timer=setInterval(()=>{attempts++;if(start()||attempts>40)clearInterval(timer)},250);
  }
  // Re-apply after every route transition and browser back/forward navigation.
  window.addEventListener('hashchange',()=>requestAnimationFrame(ensureCover));
  window.addEventListener('popstate',()=>requestAnimationFrame(ensureCover));
  const priorView=window.view;
  if(typeof priorView==='function'&&!priorView.__ktCoverPersistent){
    const wrapped=function(){const result=priorView.apply(this,arguments);ensureCover();return result};
    wrapped.__ktCoverPersistent=true;
    window.view=wrapped;
  }
})();


/* KANDY TILE — New Year greeting removed + fresh emerald/navy luxury palette */
(()=> {
  if(document.getElementById('kt-emerald-theme-2027'))return;
  const style=document.createElement('style');
  style.id='kt-emerald-theme-2027';
  style.textContent=`
    :root{--kt-emerald:#087e75;--kt-deep:#071f2b;--kt-mint:#d9f1e9;--kt-sand:#f5f7f3}
    body{background:linear-gradient(145deg,#f3f8f5 0%,#fff 48%,#eaf3ef 100%);color:#142c31}
    #public header{background:rgba(5,29,39,.97)!important;border-bottom:1px solid #2b9a89!important;box-shadow:0 8px 28px #052b2b24!important}
    #public .top{min-height:74px}
    #public .brand{color:#f7fffc!important;text-shadow:0 2px 12px #0005}
    #public .brand strong{color:#63d5bd!important;-webkit-text-fill-color:#63d5bd!important}
    #public .top .tag{color:#b8e7d9!important;letter-spacing:2px}
    #public .top button,#public .admin-btn{background:linear-gradient(135deg,#bcebdc,#54c4a8)!important;color:#062a2b!important;border:1px solid #8ee1c9!important;border-radius:999px!important;box-shadow:0 5px 16px #42b99b35!important}
    #public .hero{background:radial-gradient(ellipse at 82% 18%,#167e70 0,transparent 39%),linear-gradient(118deg,#061a24 0%,#0b3440 58%,#075b52 100%)!important}
    #public .hero:after{opacity:.2!important;background:linear-gradient(132deg,transparent 0 57%,#a9efdc 57.15%,transparent 57.7%),linear-gradient(160deg,transparent 0 82%,#bcebdc 82.15%,transparent 82.6%)!important}
    #public .hero .eyebrow{color:#7de0c7!important}
    #public .hero h1{background:linear-gradient(100deg,#fff 8%,#a6f1dc 52%,#fff 92%)!important;background-size:220% auto!important;background-clip:text!important;-webkit-background-clip:text!important;color:transparent!important}
    #public .hero h1:after{background:linear-gradient(90deg,#56d2b2,#d8f5e9)!important}
    #public .hero p{color:#d8ebe6!important}
    #public .hero .pill{border-color:#72a99d;color:#e6fff6;background:#ffffff0b}
    #public main{background:transparent}
    #public .category-bar .folder,#public .folder{background:linear-gradient(145deg,#fff,#eff8f4)!important;border:1px solid #c9e2d8!important;color:#123b3b!important;box-shadow:0 5px 16px #0a4c3b0c!important;border-radius:13px!important}
    #public .folder:hover{border-color:#45b79c!important;box-shadow:0 10px 22px #087e7525!important}
    #public .folder.active{background:linear-gradient(120deg,#075b52,#0c9984)!important;border-color:#0b8e7c!important;color:#fff!important}
    #public .toolbar h2,#kandy-home-extras h2,#kandy-live-random-gallery h2{color:#0b3036!important}
    #public .toolbar h2:after{background:linear-gradient(90deg,#078779,#7dd9bd)!important}
    #public .search{background:#fff!important;border:1px solid #c8e1d8!important;box-shadow:0 5px 16px #0a4c3b0a!important}
    #public .search:focus-within{border-color:#0b9b86!important;box-shadow:0 0 0 4px #0b9b861c!important}
    #public .search input{color:#12383a!important}
    #public .tile{background:#fff!important;border:1px solid #d8e8e0!important;box-shadow:0 7px 22px #123b3210!important}
    #public .tile:hover{border-color:#55bda2!important;box-shadow:0 16px 32px #087e7525!important}
    #public .tile-details{background:linear-gradient(180deg,#fff,#f2faf6)!important}
    #public .tile-code{color:#087e75!important}
    #public .tile-note{color:#607a73!important}
    #public footer{background:linear-gradient(115deg,#061a24,#0b3d3b)!important;color:#d6f1e8!important;border-top:1px solid #36a990!important}
    #public footer:before{color:#7de0c7!important}
    #public .khe-tool{background:linear-gradient(145deg,#fff,#eff8f4)!important;border:1px solid #cfe5da!important;box-shadow:0 6px 20px #123b3210!important}
    #public .khe-tool strong{color:#123b3b!important}
    #public .khe-tool p{color:#607a73!important}
    #public .khe-search-row input{background:#fff!important;border-color:#c9e2d8!important;color:#123b3b!important}
    #public .khe-search-row button,#public .khe-link{background:#073c3c!important;color:#d9f7eb!important;border:1px solid #2e9f89!important}
    #public .khe-link.gold{background:#5bc9aa!important;color:#062a2b!important}
    #kt-fixed-featured .kt-feature-card{border-color:#c5e4d7!important;box-shadow:0 10px 28px #123b3215!important}
    #kt-fixed-featured .kt-feature-label{color:#087e75!important}
    #kt-fixed-featured .kt-feature-card strong{color:#123b3b!important}
    #kt-fixed-featured .kt-feature-card span{color:#617b72!important}
    #overlay .modal{border:1px solid #8dd5c0!important}
    #overlay .modal-side{background:linear-gradient(145deg,#fff,#eff8f4)!important}
    #overlay .modal-actions button{background:#073c3c!important;color:#d9f7eb!important;border:1px solid #2e9f89!important}
    #overlay .modal-actions a{background:#07836d!important}
    @media(max-width:650px){
      #public .top{min-height:64px}
      #public .hero-inner{padding:30px 17px}
      #public main{padding:23px 14px 45px}
      #public .tile{border-radius:13px}
    }
  `;
  document.head.appendChild(style);

  // Remove the dated New Year strip and restore a timeless catalogue eyebrow.
  const removeGreeting=()=>{
    document.getElementById('kandy-newyear-2027')?.remove();
    document.querySelectorAll('.kandy-newyear').forEach(el=>el.remove());
    const eyebrow=document.querySelector('#public .hero .eyebrow');
    if(eyebrow&&eyebrow.textContent!=='PREMIUM TILE COLLECTIONS')eyebrow.textContent='PREMIUM TILE COLLECTIONS';
  };
  // Run once: observing the whole page here caused repeated DOM mutations on every device.
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',removeGreeting,{once:true});
  }else{
    removeGreeting();
  }
})();
