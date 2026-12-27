/* The database in memory, its unsaved edits, and saving it: to GitHub from the site, or to data.js on this computer.
   The file format is unchanged, so Claude and any older copy of the app can still read and write it. */
(function (root) {
  'use strict';
  const EMPTY = { rev: '', closet: [], wishlist: [], outfits: [], lookbook: [], guide: [] };
  const copy = value => JSON.parse(JSON.stringify(value));
  const BACKUP = 'alabaster_backup', CONFIG = 'alabaster_gh';
  const remember = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const recall = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };

  const store = {
    db: Object.assign(copy(EMPTY), copy(root.ALABASTER || {})),
    base: Object.assign(copy(EMPTY), copy(root.ALABASTER || {})),   // what the edits started from
    dirty: false, handle: null, listeners: [],
    onChange(listener) { this.listeners.push(listener); },
    tell() { this.listeners.forEach(listener => listener()); },
    /** Call after every edit: keeps a copy on this device until it is saved. */
    touch() { this.dirty = true; this.keep(); this.tell(); },
    keep() { remember(BACKUP, { fileRev: this.base.rev, dirty: this.dirty, db: this.db, base: this.dirty ? this.base : undefined }); },
    serialize() {
      return '// ALABASTER wardrobe database\n// Edited in-app and by Claude. Keep this file next to index.html.\nwindow.ALABASTER = ' +
        JSON.stringify(this.db, null, 2) + ';\n';
    },
    find(id) { return ['closet', 'wishlist', 'outfits', 'lookbook'].map(list => this.db[list].find(item => item.id === id)).find(Boolean); },
    remove(list, id) {
      const at = this.db[list].findIndex(item => item.id === id), gone = this.db[list][at];
      this.db[list].splice(at, 1); this.touch();
      return () => { this.db[list].splice(at, 0, gone); this.touch(); };
    },
    adopt(db) { this.db = Object.assign(copy(EMPTY), copy(db)); this.base = copy(this.db); this.dirty = false; this.keep(); this.tell(); },

    /** What this device held last time comes back when it is newer than the file, which GitHub Pages can serve a few minutes
        late. Unsaved edits always come back, joined to anything filed since. Returns true when there were some. */
    restore() {
      const left = recall(BACKUP);
      if (!left || !left.db) return false;
      const base = left.base || this.base, sameFile = left.fileRev === this.base.rev;
      if (!left.dirty) { if (Date.parse(left.fileRev) > Date.parse(this.base.rev)) this.adopt(left.db); return false; }
      if (sameFile || Date.parse(left.fileRev) > Date.parse(this.base.rev)) {
        this.db = Object.assign(copy(EMPTY), left.db);
        if (!sameFile) this.base = copy(base);
      } else this.db = root.Merge.merge(base, Object.assign(copy(EMPTY), left.db), this.base).db;
      this.dirty = true; this.keep(); this.tell();
      return true;
    }
  };

  // ---------- GitHub ----------

  const github = {
    config: () => recall(CONFIG),
    setConfig: value => remember(CONFIG, value),
    ready() { const c = this.config(); return !!(c && c.token && c.owner && c.repo); },
    call(path, options) {
      const c = this.config();
      return fetch('https://api.github.com/repos/' + c.owner + '/' + c.repo + '/' + path, Object.assign({ cache: 'no-store',
        headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' } }, options || {}));
    },
    branch() { return this.config().branch || 'main'; },
    /** The database on GitHub now, and the sha a save must name so it cannot land on top of a newer one. */
    async read() {
      const answer = await this.call('contents/' + (this.config().path || 'data.js') + '?ref=' + this.branch());
      if (!answer.ok) throw new Error(why(answer.status));
      const file = await answer.json();
      return { sha: file.sha, db: parse(decode(file.content)) };
    },
    put(path, message, content, sha) {
      const body = { message, content, branch: this.branch() };
      if (sha) body.sha = sha;
      return this.call('contents/' + path, { method: 'PUT', body: JSON.stringify(body) });
    }
  };
  const why = status => status === 401 ? 'GitHub did not accept the token. It may have expired' : status === 403 || status === 404
    ? 'The token cannot reach that repository' : 'GitHub answered ' + status;
  const encode = text => { let out = ''; new TextEncoder().encode(text).forEach(byte => { out += String.fromCharCode(byte); }); return btoa(out); };
  const decode = text => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g, '')), c => c.charCodeAt(0)));
  /** The database out of data.js, read as data and never run as code. */
  function parse(text) {
    const start = text.indexOf('{', text.indexOf('window.ALABASTER')), end = text.lastIndexOf('}');
    return JSON.parse(text.slice(start, end + 1));
  }

  /** Join what is on GitHub into this page. Returns 'same', 'updated' or 'joined'. */
  store.pull = async function () {
    const { db } = await github.read();
    if (db.rev === this.base.rev) return 'same';
    if (!this.dirty) { this.adopt(db); return 'updated'; }
    const joined = root.Merge.merge(this.base, this.db, db);
    this.db = joined.db; this.base = copy(db); this.clashes = joined.clashes; this.keep(); this.tell();
    return 'joined';
  };
  /** Save to GitHub. When someone else has saved since, their edits are joined in first and the save is tried again. */
  store.push = async function () {
    for (let turn = 0; turn < 4; turn++) {
      const remote = await github.read();
      let joined = false;
      if (remote.db.rev !== this.base.rev) {
        const result = root.Merge.merge(this.base, this.db, remote.db);
        this.db = result.db; this.base = copy(remote.db); joined = true;
      }
      this.db.rev = new Date().toISOString();
      const sent = copy(this.db);   // edits made while this is on its way are not in it, and stay unsaved
      const answer = await github.put(github.config().path || 'data.js', 'Alabaster update', encode(this.serialize()), remote.sha);
      if (answer.ok) {
        this.base = sent; this.dirty = JSON.stringify(sent) !== JSON.stringify(this.db); this.keep(); this.tell();
        return joined ? 'joined' : 'saved';
      }
      if (answer.status !== 409 && answer.status !== 422) throw new Error(why(answer.status));
    }
    throw new Error('GitHub kept changing. Try again in a moment');
  };

  // ---------- this computer ----------

  const files = {
    open: () => new Promise((yes, no) => {
      const asked = indexedDB.open('alabaster', 1);
      asked.onupgradeneeded = () => asked.result.createObjectStore('kv');
      asked.onsuccess = () => yes(asked.result); asked.onerror = () => no(asked.error);
    }),
    async run(mode, work) {
      const db = await this.open();
      return new Promise((yes, no) => { const r = work(db.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    }
  };
  store.recallHandle = async function () { try { this.handle = await files.run('readonly', kv => kv.get('handle')) || null; } catch { /* private window */ } };
  store.writeFile = async function () {
    this.db.rev = new Date().toISOString();
    if (!this.handle && root.showOpenFilePicker) {
      [this.handle] = await root.showOpenFilePicker({ types: [{ description: 'Alabaster database', accept: { 'text/javascript': ['.js'] } }] });
      try { await files.run('readwrite', kv => kv.put(this.handle, 'handle')); } catch { /* asked again next time */ }
    }
    if (this.handle) {
      const ask = { mode: 'readwrite' };
      if (await this.handle.queryPermission(ask) !== 'granted' && await this.handle.requestPermission(ask) !== 'granted') throw new Error('The file cannot be changed without your permission');
      const out = await this.handle.createWritable();
      await out.write(this.serialize()); await out.close();
      this.base = copy(this.db); this.dirty = false; this.keep(); this.tell();
      return 'saved';
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([this.serialize()], { type: 'text/javascript' })); link.download = 'data.js'; link.click();
    return 'downloaded';
  };

  root.Store = store; root.GitHub = github; root.Alabaster = { encode, decode, parse, remember, recall };
})(window);
