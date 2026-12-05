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
        const inFolder = active === 'All Collections' || (active === 'Select a folder' ? !!activeCategory : folderName === active);
        const inCategory = !!activeCategory && folderCategories[folderName] === activeCategory;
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

  // Water-glass styling is intentionally scoped to the Admin Login panel.
  (function applyWaterGlassLogin() {
    const panel = document.getElementById('login-panel');
    if (!panel || document.getElementById('water-glass-login-style')) return;
    document.body.classList.add('water-glass-login-active');
    const style = document.createElement('style');
    style.id = 'water-glass-login-style';
    style.textContent = `
      body.water-glass-login-active {
        background:
          radial-gradient(ellipse at 15% 15%, rgba(105,225,255,.35), transparent 38%),
          radial-gradient(ellipse at 85% 80%, rgba(25,126,210,.30), transparent 42%),
          linear-gradient(135deg,#061b32 0%,#0a4262 48%,#06182e 100%) !important;
        background-attachment: fixed !important;
      }
      body.water-glass-login-active #login-panel {
        position:relative; isolation:isolate; overflow:hidden;
        background:linear-gradient(135deg,rgba(255,255,255,.24),rgba(190,240,255,.08)) !important;
        border:1px solid rgba(226,250,255,.48) !important;
        border-radius:28px !important;
        box-shadow:0 24px 70px rgba(0,10,30,.42),inset 0 1px 1px rgba(255,255,255,.65),inset 0 -1px 1px rgba(255,255,255,.12) !important;
        -webkit-backdrop-filter:blur(24px) saturate(165%);
        backdrop-filter:blur(24px) saturate(165%);
      }
      body.water-glass-login-active #login-panel:after {
        content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
        background:linear-gradient(118deg,rgba(255,255,255,.25),transparent 34%,transparent 68%,rgba(130,226,255,.13));
        border-radius:inherit;
      }
      body.water-glass-login-active #login-panel > :not(.water-bubble) { position:relative; z-index:2; }
      body.water-glass-login-active #login-panel input {
        color:#f5fcff !important; background:rgba(4,34,57,.34) !important;
        border:1px solid rgba(225,249,255,.38) !important; border-radius:13px !important;
        box-shadow:inset 0 2px 8px rgba(0,12,28,.18),0 1px 0 rgba(255,255,255,.12) !important;
        outline:none;
      }
      body.water-glass-login-active #login-panel input::placeholder { color:rgba(240,251,255,.72) !important; }
      body.water-glass-login-active #login-panel button {
        border:1px solid rgba(232,251,255,.5) !important; border-radius:14px !important;
        box-shadow:0 8px 20px rgba(0,18,40,.24),inset 0 1px 0 rgba(255,255,255,.4) !important;
        transition:transform .2s ease,filter .2s ease,box-shadow .2s ease;
      }
      body.water-glass-login-active #login-panel button:hover {
        transform:translateY(-2px); filter:brightness(1.12);
        box-shadow:0 12px 26px rgba(0,18,40,.32),inset 0 1px 0 rgba(255,255,255,.5) !important;
      }
      body.water-glass-login-active #login-panel .notice,
      body.water-glass-login-active #login-message { color:#e7f8ff !important; }
      .water-bubble { position:absolute; z-index:0 !important; pointer-events:none; border-radius:50%;
        border:1px solid rgba(231,250,255,.58);
        background:radial-gradient(circle at 30% 25%,rgba(255,255,255,.72),rgba(164,231,255,.18) 34%,rgba(45,157,218,.08) 68%,rgba(255,255,255,.22));
        box-shadow:inset -7px -9px 18px rgba(13,95,148,.18),inset 4px 5px 12px rgba(255,255,255,.4),0 8px 24px rgba(0,20,50,.16);
        animation:waterBubbleFloat 8s ease-in-out infinite;
      }
      .water-bubble:nth-of-type(1){width:68px;height:68px;left:7%;top:12%;animation-delay:-2s}
      .water-bubble:nth-of-type(2){width:26px;height:26px;right:13%;top:18%;animation-delay:-5s}
      .water-bubble:nth-of-type(3){width:44px;height:44px;right:7%;bottom:14%;animation-delay:-1s}
      .water-bubble:nth-of-type(4){width:19px;height:19px;left:19%;bottom:12%;animation-delay:-4s}
      .water-bubble:nth-of-type(5){width:13px;height:13px;left:50%;top:7%;animation-delay:-3s}
      @keyframes waterBubbleFloat { 0%,100%{transform:translate3d(0,0,0)} 50%{transform:translate3d(9px,-16px,0)} }
      @media(prefers-reduced-motion:reduce){.water-bubble{animation:none} body.water-glass-login-active #login-panel button{transition:none}}
      @media(max-width:600px){body.water-glass-login-active #login-panel{border-radius:22px !important;margin:14px !important}}
    `;
    document.head.appendChild(style);
    for (let i = 0; i < 5; i++) {
      const bubble = document.createElement('span');
      bubble.className = 'water-bubble';
      bubble.setAttribute('aria-hidden', 'true');
      panel.prepend(bubble);
    }
    const observer = new MutationObserver(() => {
      const loginVisible = !panel.classList.contains('hide');
      document.body.classList.toggle('water-glass-login-active', loginVisible);
    });
    observer.observe(panel, { attributes:true, attributeFilter:['class'] });
  })();

})();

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
 style.textContent='#categories{display:flex!important;flex-wrap:wrap!important;gap:9px!important;align-items:center!important;margin:0 0 12px!important}#folders{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin:0 0 22px}#slideshow{display:none!important}#folders .folder,#categories .folder{cursor:pointer!important}';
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
  const observer=new MutationObserver(()=>{
   const slide=$id('slideshow');if(slide)slide.style.setProperty('display','none','important');
  });
  observer.observe(document.body,{childList:true,subtree:true});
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
    }
  })();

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
    #categories.kandy-route-category-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px!important;margin:8px 0 24px!important}
    #categories.kandy-route-category-grid .folder{min-height:105px;text-align:left;padding:22px;border-radius:16px;font-size:19px;box-shadow:0 5px 18px #0000000a}
    #folders.kandy-route-folder-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:13px!important;margin:8px 0 24px!important}
    #folders.kandy-route-folder-grid .folder{min-height:78px;text-align:left;padding:17px;border-radius:14px}
    @media(max-width:600px){#categories.kandy-route-category-grid{grid-template-columns:1fr 1fr}#categories.kandy-route-category-grid .folder{min-height:85px;padding:14px;font-size:16px}#folders.kandy-route-folder-grid{grid-template-columns:1fr 1fr;gap:9px!important}#folders.kandy-route-folder-grid .folder{padding:13px 10px;font-size:13px}}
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
    // Customer catalogue starts with TILES only. Other main categories remain
    // untouched in Supabase and in the admin manager.
    const list = Array.isArray(categories) ? categories : [];
    const tilesCategory = list.find(name => String(name).trim().toUpperCase() === 'TILES');
    return [tilesCategory || 'TILES'];
  }
  function folderList(category){
    const names = Array.isArray(folders) ? folders : [];
    return [...new Set([...names,...tiles.map(t=>t.folder).filter(Boolean)])]
      .filter(name => (folderCategories[name] || categoryList()[0] || 'TILES') === category);
  }
  function countForFolder(name){ return tiles.filter(t=>t.folder===name).length; }
  function hide(el, yes){ if(el) el.style.display=yes?'none':''; }

  function render(){
    const route=getRoute();
    if (route.page==='products' && !folderList(activeCategory || categoryList()[0]).includes(route.folder)) {
      route.page='folders';
    }
    if (route.page==='categories') {
      activeCategory=null; active='Select a folder';
    } else {
      activeCategory=route.page==='products'
        ? (folderCategories[route.folder] || categoryList()[0] || 'TILES')
        : (route.category || categoryList()[0] || 'TILES');
      active=route.page==='products'?route.folder:'Select a folder';
    }

    // Let the established renderer build product cards, search, sort and prices.
    baseView();
    const total=Array.isArray(tiles)?tiles.length:0;
    if(pill) pill.textContent=total+' tile designs';
    hide(hero,route.page!=='categories');
    hide(slideshow,true);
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
      hide(categoryBox,true);
      folderBox.className='folder-bar kandy-route-folder-grid';
      folderBox.replaceChildren();
      folderList(activeCategory).forEach(name=>{
        folderBox.append(makeButton(name+'  ·  '+countForFolder(name),()=>go('#tiles/folder/'+encodeURIComponent(name)),false));
      });
      return;
    }

    const back=makeButton('← All Folders',()=>go('#tiles'),false);
    const title=document.createElement('div');
    title.innerHTML='<h2>'+route.folder+'</h2><p>'+countForFolder(route.folder)+' tile designs</p>';
    heading.append(back,title);
    hide(categoryBox,true);
    folderBox.className='folder-bar';
    folderBox.replaceChildren();
    if(toolbar) toolbar.style.display='flex';
    if(grid) grid.style.display='grid';
    if(empty) empty.style.display='none';
  }

  window.view=render;
  window.addEventListener('popstate',render);
  window.addEventListener('hashchange',render);
  render();
})();
