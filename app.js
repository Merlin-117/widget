/* ---------------------------------------------------------
   Cadre — app logic
   Storage: IndexedDB (albums metadata + photo blobs)
   Everything is local to this browser/device — no backend.
--------------------------------------------------------- */

const DB_NAME = 'cadre-db';
const DB_VERSION = 1;
let db = null;

function openDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const _db = e.target.result;
      if (!_db.objectStoreNames.contains('albums')){
        const albums = _db.createObjectStore('albums', { keyPath: 'id' });
        albums.createIndex('createdAt', 'createdAt');
      }
      if (!_db.objectStoreNames.contains('photos')){
        const photos = _db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('albumId', 'albumId');
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

function tx(storeNames, mode){
  return db.transaction(storeNames, mode);
}

function uid(){
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---- Albums --------------------------------------------------
function getAllAlbums(){
  return new Promise((resolve, reject) => {
    const store = tx('albums', 'readonly').objectStore('albums');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result.sort((a,b) => a.createdAt - b.createdAt));
    req.onerror = () => reject(req.error);
  });
}

function putAlbum(album){
  return new Promise((resolve, reject) => {
    const store = tx('albums', 'readwrite').objectStore('albums');
    const req = store.put(album);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteAlbumRecord(albumId){
  return new Promise((resolve, reject) => {
    const store = tx('albums', 'readwrite').objectStore('albums');
    const req = store.delete(albumId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ---- Photos -----------------------------------------------------
function getPhotosForAlbum(albumId){
  return new Promise((resolve, reject) => {
    const store = tx('photos', 'readonly').objectStore('photos');
    const idx = store.index('albumId');
    const req = idx.getAll(albumId);
    req.onsuccess = () => resolve(req.result.sort((a,b) => a.addedAt - b.addedAt));
    req.onerror = () => reject(req.error);
  });
}

function putPhoto(photo){
  return new Promise((resolve, reject) => {
    const store = tx('photos', 'readwrite').objectStore('photos');
    const req = store.put(photo);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deletePhotoRecord(photoId){
  return new Promise((resolve, reject) => {
    const store = tx('photos', 'readwrite').objectStore('photos');
    const req = store.delete(photoId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deletePhotosForAlbum(albumId){
  return new Promise((resolve, reject) => {
    const store = tx('photos', 'readwrite').objectStore('photos');
    const idx = store.index('albumId');
    const req = idx.openCursor(IDBKeyRange.only(albumId));
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor){ cursor.delete(); cursor.continue(); }
      else resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

// ---------------------------------------------------------
// App state
// ---------------------------------------------------------
const state = {
  albums: [],
  currentAlbumId: null,
  photos: [], // photos of the current album
};

const el = {
  emptyState: document.getElementById('empty-state'),
  emptyCreateBtn: document.getElementById('empty-create-btn'),
  mainView: document.getElementById('main-view'),
  albumName: document.getElementById('album-name'),
  albumCountLabel: document.getElementById('album-count-label'),
  menuBtn: document.getElementById('menu-btn'),
  filmstrip: document.getElementById('filmstrip'),
  grid: document.getElementById('grid'),
  albumEmpty: document.getElementById('album-empty'),
  albumEmptyAdd: document.getElementById('album-empty-add'),
  fab: document.getElementById('fab'),
  actionSheet: document.getElementById('action-sheet'),
  actionAddPhotos: document.getElementById('action-add-photos'),
  actionNewAlbum: document.getElementById('action-new-album'),
  actionCancel: document.getElementById('action-cancel'),
  albumMenu: document.getElementById('album-menu'),
  albumRename: document.getElementById('album-rename'),
  albumDelete: document.getElementById('album-delete'),
  albumMenuCancel: document.getElementById('album-menu-cancel'),
  promptOverlay: document.getElementById('prompt-overlay'),
  promptLabel: document.getElementById('prompt-label'),
  promptInput: document.getElementById('prompt-input'),
  promptCancel: document.getElementById('prompt-cancel'),
  promptConfirm: document.getElementById('prompt-confirm'),
  viewer: document.getElementById('viewer'),
  viewerImg: document.getElementById('viewer-img'),
  viewerClose: document.getElementById('viewer-close'),
  viewerDelete: document.getElementById('viewer-delete'),
  fileInput: document.getElementById('file-input'),
  toast: document.getElementById('toast'),
};

let promptResolver = null;
let viewerObjectUrl = null;
let viewerPhotoId = null;
const objectUrlCache = new Map(); // photoId -> object URL, so we don't recreate them constantly

function showToast(msg){
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add('hidden'), 2200);
}

function closeAllOverlays(){
  el.actionSheet.classList.add('hidden');
  el.albumMenu.classList.add('hidden');
  el.promptOverlay.classList.add('hidden');
}

function askPrompt(label, defaultValue = ''){
  el.promptLabel.textContent = label;
  el.promptInput.value = defaultValue;
  el.promptOverlay.classList.remove('hidden');
  setTimeout(() => el.promptInput.focus(), 50);
  return new Promise((resolve) => { promptResolver = resolve; });
}

el.promptConfirm.addEventListener('click', () => {
  const val = el.promptInput.value.trim();
  el.promptOverlay.classList.add('hidden');
  if (promptResolver) promptResolver(val || null);
  promptResolver = null;
});
el.promptCancel.addEventListener('click', () => {
  el.promptOverlay.classList.add('hidden');
  if (promptResolver) promptResolver(null);
  promptResolver = null;
});
el.promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') el.promptConfirm.click();
});

// ---------------------------------------------------------
// Rendering
// ---------------------------------------------------------
function currentAlbum(){
  return state.albums.find(a => a.id === state.currentAlbumId) || null;
}

async function refreshAlbumsList(){
  state.albums = await getAllAlbums();
}

function renderFilmstrip(){
  el.filmstrip.innerHTML = '';

  state.albums.forEach((album) => {
    const chip = document.createElement('button');
    chip.className = 'film-chip' + (album.id === state.currentAlbumId ? ' active' : '');
    chip.innerHTML = `
      <span class="sprockets"><span></span><span></span><span></span></span>
      <span class="film-chip-frame"></span>
      <span class="film-chip-label"></span>
    `;
    chip.querySelector('.film-chip-label').textContent = album.name;

    const frame = chip.querySelector('.film-chip-frame');
    if (album.coverUrl){
      const img = document.createElement('img');
      img.src = album.coverUrl;
      frame.appendChild(img);
    } else {
      frame.innerHTML = `<span class="frame-placeholder">${album.name.slice(0,1).toUpperCase()}</span>`;
    }

    chip.addEventListener('click', () => selectAlbum(album.id));
    el.filmstrip.appendChild(chip);
  });

  const addChip = document.createElement('button');
  addChip.className = 'film-chip';
  addChip.innerHTML = `
    <span class="sprockets"><span></span><span></span><span></span></span>
    <span class="film-chip-add">
      <svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </span>
    <span class="film-chip-label">Nouveau</span>
  `;
  addChip.addEventListener('click', createAlbumFlow);
  el.filmstrip.appendChild(addChip);
}

async function renderGrid(){
  el.grid.innerHTML = '';
  state.photos = state.currentAlbumId ? await getPhotosForAlbum(state.currentAlbumId) : [];

  if (state.photos.length === 0){
    el.albumEmpty.classList.remove('hidden');
    el.grid.classList.add('hidden');
    return;
  }
  el.albumEmpty.classList.add('hidden');
  el.grid.classList.remove('hidden');

  state.photos.forEach((photo) => {
    const item = document.createElement('div');
    item.className = 'grid-item';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = objectUrlFor(photo);
    img.addEventListener('click', () => openViewer(photo));
    item.appendChild(img);
    el.grid.appendChild(item);
  });
}

function objectUrlFor(photo){
  if (!objectUrlCache.has(photo.id)){
    objectUrlCache.set(photo.id, URL.createObjectURL(photo.blob));
  }
  return objectUrlCache.get(photo.id);
}

function renderHeader(){
  const album = currentAlbum();
  el.albumName.textContent = album ? album.name : '—';
  el.albumCountLabel.textContent = state.photos.length
    ? `${state.photos.length} photo${state.photos.length > 1 ? 's' : ''}`
    : 'Album';
}

async function renderAll(){
  const hasAlbums = state.albums.length > 0;
  el.emptyState.classList.toggle('hidden', hasAlbums);
  el.mainView.classList.toggle('hidden', !hasAlbums);
  el.fab.classList.toggle('hidden', !hasAlbums);
  if (!hasAlbums) return;

  renderFilmstrip();
  await renderGrid();
  renderHeader();
}

// ---------------------------------------------------------
// Album cover (small helper: pick the most recent photo as cover)
// ---------------------------------------------------------
async function refreshAlbumCover(albumId){
  const photos = await getPhotosForAlbum(albumId);
  const album = state.albums.find(a => a.id === albumId);
  if (!album) return;
  album.coverUrl = photos.length ? objectUrlFor(photos[photos.length - 1]) : null;
}

// ---------------------------------------------------------
// Actions
// ---------------------------------------------------------
async function selectAlbum(albumId){
  state.currentAlbumId = albumId;
  localStorage.setItem('cadre-last-album', albumId);
  await renderAll();
}

async function createAlbumFlow(){
  closeAllOverlays();
  const name = await askPrompt('Nom du nouvel album');
  if (!name) return;
  const album = { id: uid(), name, createdAt: Date.now(), coverUrl: null };
  await putAlbum(album);
  await refreshAlbumsList();
  await selectAlbum(album.id);
  showToast('Album créé');
}

async function renameAlbumFlow(){
  closeAllOverlays();
  const album = currentAlbum();
  if (!album) return;
  const name = await askPrompt('Renommer l\u2019album', album.name);
  if (!name) return;
  album.name = name;
  await putAlbum(album);
  await refreshAlbumsList();
  state.currentAlbumId = album.id;
  await renderAll();
  showToast('Album renommé');
}

async function deleteAlbumFlow(){
  closeAllOverlays();
  const album = currentAlbum();
  if (!album) return;
  const ok = confirm(`Supprimer l\u2019album « ${album.name} » et toutes ses photos ?`);
  if (!ok) return;

  await deletePhotosForAlbum(album.id);
  await deleteAlbumRecord(album.id);
  await refreshAlbumsList();

  state.currentAlbumId = state.albums.length ? state.albums[0].id : null;
  if (state.currentAlbumId){
    localStorage.setItem('cadre-last-album', state.currentAlbumId);
  } else {
    localStorage.removeItem('cadre-last-album');
  }
  await renderAll();
  showToast('Album supprimé');
}

async function addPhotosFlow(){
  closeAllOverlays();
  if (!state.currentAlbumId){
    await createAlbumFlow();
    if (!state.currentAlbumId) return;
  }
  el.fileInput.value = '';
  el.fileInput.click();
}

el.fileInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  let added = 0;
  for (const file of files){
    if (!file.type.startsWith('image/')) continue;
    const photo = {
      id: uid(),
      albumId: state.currentAlbumId,
      blob: file,
      addedAt: Date.now(),
    };
    await putPhoto(photo);
    added++;
  }
  await refreshAlbumCover(state.currentAlbumId);
  await renderAll();
  if (added) showToast(`${added} photo${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}`);
});

function openViewer(photo){
  viewerPhotoId = photo.id;
  el.viewerImg.src = objectUrlFor(photo);
  el.viewer.classList.remove('hidden');
}

function closeViewer(){
  el.viewer.classList.add('hidden');
  el.viewerImg.src = '';
  viewerPhotoId = null;
}

async function deleteCurrentViewerPhoto(){
  if (!viewerPhotoId) return;
  const ok = confirm('Supprimer cette photo ?');
  if (!ok) return;
  const url = objectUrlCache.get(viewerPhotoId);
  if (url){ URL.revokeObjectURL(url); objectUrlCache.delete(viewerPhotoId); }
  await deletePhotoRecord(viewerPhotoId);
  closeViewer();
  await refreshAlbumCover(state.currentAlbumId);
  await renderAll();
  showToast('Photo supprimée');
}

// ---------------------------------------------------------
// Event wiring
// ---------------------------------------------------------
el.emptyCreateBtn.addEventListener('click', createAlbumFlow);

el.fab.addEventListener('click', () => el.actionSheet.classList.remove('hidden'));
el.actionAddPhotos.addEventListener('click', addPhotosFlow);
el.actionNewAlbum.addEventListener('click', createAlbumFlow);
el.actionCancel.addEventListener('click', closeAllOverlays);

el.menuBtn.addEventListener('click', () => el.albumMenu.classList.remove('hidden'));
el.albumRename.addEventListener('click', renameAlbumFlow);
el.albumDelete.addEventListener('click', deleteAlbumFlow);
el.albumMenuCancel.addEventListener('click', closeAllOverlays);

el.albumEmptyAdd.addEventListener('click', addPhotosFlow);

el.viewerClose.addEventListener('click', closeViewer);
el.viewerDelete.addEventListener('click', deleteCurrentViewerPhoto);
el.viewer.addEventListener('click', (e) => { if (e.target === el.viewer) closeViewer(); });

[el.actionSheet, el.albumMenu, el.promptOverlay].forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.add('hidden');
      if (overlay === el.promptOverlay && promptResolver){ promptResolver(null); promptResolver = null; }
    }
  });
});

// ---------------------------------------------------------
// Boot
// ---------------------------------------------------------
async function boot(){
  db = await openDB();
  await refreshAlbumsList();

  // build covers for filmstrip
  for (const album of state.albums){
    await refreshAlbumCover(album.id);
  }

  const lastAlbumId = localStorage.getItem('cadre-last-album');
  const validLast = state.albums.find(a => a.id === lastAlbumId);
  state.currentAlbumId = validLast ? validLast.id : (state.albums[0]?.id || null);

  await renderAll();

  if ('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();
