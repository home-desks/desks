// Sync between devices through a private repo, end-to-end sealed (platform.md 4-7).
//
// Remote layout: vault.json (salt, wrapped data key), doc.enc (sealed document),
// files/<sha256>.enc (one sealed blob per attached file).
//
// This device keeps, in IndexedDB database desk-<id>-sync (never in data/ or a file):
//   config    { repo, token, branch, role: 'owner' | 'viewer' }
//   key       the vault's data key (a non-extractable CryptoKey)
//   base      the document as of the last sync (for the three-way merge)
//   docVersion, vaultVersion, lastSync, conflicts, changes, orphans
//   weak      true when the passphrase typed on this device is easy to guess
//   viewOnly  true after sync was turned off on a view-only device: it stays view only
//
// Owner cycle: list -> pull + merge if the cloud copy changed -> push if this device has
// changes (3 tries on a conflict). Viewer cycle: pull only; PA.readOnly is on.
//
// What keeps data from getting lost (docs/plan/security.md, SEC-0):
// - no cycle runs while a form is open (PA.store.hold) or the page needs a reload;
// - base and docVersion move only after the pulled document is really saved here;
// - a cycle that would remove most of the records stops and asks (S.guard, S.answer);
// - only one tab syncs at a time (navigator.locks).
(function () {
  'use strict';
  const PA = window.PA;
  const C = PA.crypto;

  const KEEP_CHANGES_DAYS = 30;
  const ORPHAN_DAYS = 30;
  const PUSH_QUIET_MS = 20000;
  const PRIVATE_CHECK_MS = 15 * 60000;
  const KEYS = ['config', 'key', 'base', 'docVersion', 'vaultVersion', 'lastSync', 'conflicts', 'changes', 'orphans', 'pushes', 'viewOnly', 'weak'];
  const clone = (v) => (v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)));
  const daysAgo = (iso) => (Date.now() - new Date(iso).getTime()) / 86400000;

  // ---------- where this device keeps its sync settings ----------
  PA.memoryKv = function () {
    const m = new Map();
    // Plain data is copied, as IndexedDB would; a CryptoKey is kept as it is.
    const copy = (v) => (v && typeof v === 'object' && v.constructor && v.constructor.name === 'CryptoKey' ? v : clone(v));
    return { async get(k) { return copy(m.get(k)); }, async set(k, v) { m.set(k, copy(v)); }, async del(k) { m.delete(k); } };
  };
  function idbKv(name) {
    let dbp = null;
    const open = () => (dbp = dbp || new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }));
    const run = async (mode, fn) => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(['kv'], mode);
        const r = fn(t.objectStore('kv'));
        t.oncomplete = () => resolve(r && r.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      });
    };
    return {
      get: (k) => run('readonly', (s) => s.get(k)),
      set: (k, v) => run('readwrite', (s) => s.put(v, k)),
      del: (k) => run('readwrite', (s) => s.delete(k)),
    };
  }

  const S = (PA.sync = {
    state: 'off', // off | syncing | idle | offline | error | locked | update-app | ask
    message: '',
    role: null,
    weak: false,     // the passphrase typed here would not pass today's rules
    viewOnly: false, // sync was turned off on a view-only device
    lastSync: null,
    waiting: false,
    conflictsCount: 0,
    paused: false,   // waiting for an open form to close
    guard: null,     // { kind: 'push' | 'pull', removed, total } while state is 'ask'
    missing: [],     // names of attached files that are neither here nor in the cloud
  });

  let pushTimer = null;
  let kv = null, blob = null, key = null, config = null;
  let makeStore = (cfg) => PA.githubStore(cfg);
  let iterations; // undefined = the default (600,000); tests pass a small number
  const notify = () => { if (PA.render && PA.desk && S.onChange) S.onChange(); };

  // Tests (and only tests) replace the storage and the cloud.
  S.configure = function (opts) {
    if (opts.kv) kv = opts.kv;
    if (opts.makeStore) makeStore = opts.makeStore;
    if (opts.iterations) { iterations = opts.iterations; C.LIMITS.min = Math.min(C.LIMITS.min, iterations); }
  };

  const schemaVersion = () => (PA.defaults ? PA.defaults().version || 1 : 1);
  const mergeKeys = () => (PA.desk && PA.desk.mergeKeys) || {};

  function setState(state, message) {
    S.state = state;
    S.message = message || '';
    notify();
  }

  // ---------- start ----------
  S.init = async function () {
    if (!kv) kv = idbKv('desk-' + PA.desk.id + '-sync');
    config = await kv.get('config');
    key = await kv.get('key');
    S.lastSync = (await kv.get('lastSync')) || null;
    S.conflictsCount = ((await kv.get('conflicts')) || []).length;
    S.weak = !!(await kv.get('weak'));
    if (!config) {
      S.role = null;
      S.viewOnly = PA.readOnly = !!(await kv.get('viewOnly'));
      setState('off');
      return;
    }
    S.role = config.role;
    PA.readOnly = config.role === 'viewer';
    blob = makeStore(config);
    if (!key) { setState('locked', 'Type the passphrase again to unlock sync on this device.'); return; }
    setState('idle');
    listen();
    S.run();
  };

  // ---------- one sync cycle ----------
  let running = null, again = false, stopped = false, decision = null, privateAt = 0;
  S.run = function () {
    if (!config || !key || !blob || stopped) return Promise.resolve();
    if (PA.store.conflict) return Promise.resolve(); // the page shows "Reload"
    if (running) { again = true; return running; }
    if (PA.store.held()) { waitForForm(); return Promise.resolve(); }
    running = oneTab(async () => {
      do {
        again = false;
        await cycleWithRetries();
      } while (again && !stopped);
    }).finally(() => { running = null; });
    return running;
  };
  function waitForForm() {
    if (!S.paused) { S.paused = true; notify(); }
    PA.store.whenFree('sync', () => { S.paused = false; notify(); return S.run(); });
  }
  const oneTab = async (fn) => {
    const locks = typeof navigator !== 'undefined' && navigator.locks;
    return locks ? locks.request('desk-' + PA.desk.id + '-sync', fn) : fn();
  };
  // Stops the timer and waits for a running sync, before the settings are forgotten.
  async function halt() {
    clearTimeout(pushTimer);
    stopped = true;
    try { if (running) await running; } finally { stopped = false; S.paused = false; S.guard = null; }
  }

  const named = (name, message) => Object.assign(new Error(message || name), { name });
  const isBlank = (doc) => {
    const strip = (d) => { const c = clone(d); if (c.meta) delete c.meta.createdAt; delete c.files; return c; };
    return PA.deepEqual(strip(doc), strip(PA.withDefaults(null)));
  };
  // Would going from `before` to `after` remove most of the data?
  function massRemoval(before, after) {
    const n = PA.countRemoved(before, after, mergeKeys());
    const most = n.removed >= 5 && n.removed > n.total / 2;
    return most || (isBlank(after) && !isBlank(before)) ? n : null;
  }
  function ask(kind, n) {
    S.guard = { kind, removed: n.removed, total: n.total };
    throw named('SyncAsk');
  }
  // Both copies together, nothing removed: records of either side stay, the cloud's fields win.
  const union = (local, cloud) => PA.merge(null, local, cloud, { keys: mergeKeys() }).doc;
  // The user's answer to S.guard: 'remove' = yes, remove them; 'restore' = keep them.
  S.answer = async function (choice) {
    decision = choice;
    try { await S.run(); } finally { decision = null; }
  };

  async function cycleWithRetries() {
    setState('syncing');
    for (let attempt = 1; ; attempt++) {
      try {
        await cycle();
        S.lastSync = new Date().toISOString();
        await kv.set('lastSync', S.lastSync);
        S.waiting = false;
        S.guard = null;
        if (S.state === 'syncing') setState('idle');
        return;
      } catch (e) {
        if (e && e.name === 'BlobConflict' && attempt < 3) continue;
        if (e && e.name === 'SyncOff') { // turned off or removed in another tab
          config = null; key = null; blob = null;
          S.role = null;
          S.viewOnly = PA.readOnly = !!(await kv.get('viewOnly'));
          return setState('off');
        }
        if (e && (e.name === 'UpdateApp' || e.name === 'NewerFormatError')) { // nothing is written, the key stays
          PA.readOnly = true;
          return setState('update-app', e.message);
        }
        S.waiting = config.role === 'owner' && !(await sameAsBase());
        if (e && e.name === 'SyncHeld') { setState('idle'); return waitForForm(); }
        if (e && e.name === 'SyncAsk') return setState('ask', 'Sync has stopped and needs your answer.');
        S.guard = null;
        if (e && e.name === 'CloudError' && e.kind === 'offline') return setState('offline');
        if (e && e.name === 'WrongKeyError') {
          key = null;
          await kv.del('key');
          return setState('locked', 'The passphrase was changed on another device. Type the new passphrase to unlock sync.');
        }
        if (e && e.name === 'BlobConflict') return setState('error', 'The cloud copy kept changing. Try "Sync now" again.');
        return setState('error', e && e.message ? e.message : String(e));
      }
    }
  }

  async function sameAsBase() {
    const base = await kv.get('base');
    return !!base && PA.deepEqual(PA.store.data, base);
  }

  async function cycle() {
    if (!(await kv.get('config'))) throw named('SyncOff');
    await PA.store.flush();
    if (!(await PA.store.catchUp())) throw PA.store.held() ? named('SyncHeld') : new Error('The data on this device could not be saved. Reload this page.');
    if (Date.now() - privateAt > PRIVATE_CHECK_MS && blob.isPrivate) {
      if (!(await blob.isPrivate())) throw new Error('The repository is public now. Sync has stopped. Make it private again on GitHub (Settings, Danger Zone).');
      privateAt = Date.now();
    }
    const list = await blob.list();
    const remote = Object.fromEntries(list.map((x) => [x.path, x.version]));
    if (!remote['vault.json']) throw new Error('The vault is not in the repository any more. Set up sync again in Settings.');
    const docV = remote['doc.enc'] || null;
    let docVersion = (await kv.get('docVersion')) || null;
    let base = (await kv.get('base')) || null;

    if (docV && docV !== docVersion) {
      const pulled = await C.openJson(key, await blob.get('doc.enc', docV)); // WrongKeyError if the key changed
      if ((pulled.version || 1) > schemaVersion()) {
        throw named('UpdateApp', 'The data was saved by a newer version of the app. Update the app (close and open it again).');
      }
      const remoteDoc = PA.withDefaults(pulled);
      // From here to replace() nothing waits, so no edit can slip in between.
      if (PA.store.held()) throw named('SyncHeld');
      const before = clone(PA.store.data);
      let next, conflicts = [];
      if (config.role === 'viewer') next = remoteDoc;
      else {
        const m = PA.merge(base, before, remoteDoc, { keys: mergeKeys() });
        next = m.doc;
        conflicts = m.conflicts;
      }
      const loss = massRemoval(before, next);
      if (loss && decision === 'restore' && config.role === 'owner') next = union(before, remoteDoc);
      else if (loss && decision !== 'remove') ask('pull', loss);
      await take(next, before);
      if (conflicts.length) await logConflicts(conflicts);
      base = remoteDoc;
      docVersion = docV;
      await kv.set('base', clone(base));
      await kv.set('docVersion', docVersion);
      await kv.set('vaultVersion', remote['vault.json']);
    }

    if (config.role !== 'owner') { await noteMissing(remote); return; }
    if (base && !PA.deepEqual(PA.store.data, base)) {
      const loss = massRemoval(base, PA.store.data);
      if (loss && decision === 'restore') {
        if (PA.store.held()) throw named('SyncHeld');
        const before = clone(PA.store.data);
        await take(union(before, base), before);
      } else if (loss && decision !== 'remove') ask('push', loss);
    }
    // Also when no record changed: a file that was missing here before may have turned up.
    await uploadFiles(remote);
    await noteMissing(remote);
    if (docV && PA.deepEqual(PA.store.data, base)) { await cleanOrphans(remote); return; }

    const doc = clone(PA.store.data);
    const late = base && decision !== 'remove' && massRemoval(base, doc); // changed while the files were sent
    if (late) ask('push', late);
    const { version } = await blob.put('doc.enc', await C.sealJson(key, doc), docV);
    await kv.set('base', doc);
    await kv.set('docVersion', version);
  }

  // Puts a document in place of this device's. Throws if it could not be saved here, so that
  // the caller does not note it as received.
  async function take(next, before) {
    if (PA.deepEqual(next, before)) return;
    if (!(await PA.store.replace(next))) throw new Error('The new data could not be saved on this device. Reload this page.');
    await logChanges(before, next);
  }

  // Attached files that are neither on this device nor in the cloud, by name.
  S.findMissing = async function (remote) {
    const files = (PA.store.data && PA.store.data.files) || {};
    const ids = Object.keys(files).filter((id) => !(remote || {})['files/' + id + '.enc']);
    if (!ids.length) return [];
    const here = new Set(await PA.store.backend.files.list());
    return ids.filter((id) => !here.has(id)).map((id) => files[id].name || 'file');
  };
  async function noteMissing(remote) { S.missing = await S.findMissing(remote); }

  async function uploadFiles(remote) {
    const ids = Object.keys((PA.store.data && PA.store.data.files) || {});
    for (const id of ids) {
      const path = 'files/' + id + '.enc';
      if (remote[path]) continue;
      const local = await PA.store.backend.files.get(id);
      if (!local) continue; // not here either: S.missing lists it
      const bytes = new Uint8Array(await local.arrayBuffer());
      try { remote[path] = (await blob.put(path, await C.seal(key, bytes), null)).version; }
      catch (e) { if (!(e && e.name === 'BlobConflict')) throw e; remote[path] = 'sent'; } // another device sent the same file
    }
  }

  // Files no longer used by the document are removed from the cloud 30 days later.
  async function cleanOrphans(remote) {
    const used = new Set(Object.keys((PA.store.data && PA.store.data.files) || {}));
    const orphans = (await kv.get('orphans')) || {};
    const now = new Date().toISOString();
    let changed = false;
    for (const path of Object.keys(remote)) {
      const m = path.match(/^files\/([0-9a-f]{64})\.enc$/);
      if (!m) continue;
      if (used.has(m[1])) { if (orphans[path]) { delete orphans[path]; changed = true; } continue; }
      if (!orphans[path]) { orphans[path] = now; changed = true; }
      else if (daysAgo(orphans[path]) >= ORPHAN_DAYS) {
        await blob.remove(path, remote[path]);
        delete orphans[path];
        changed = true;
      }
    }
    for (const path of Object.keys(orphans)) if (!remote[path]) { delete orphans[path]; changed = true; }
    if (changed) await kv.set('orphans', orphans);
  }

  // ---------- logs ----------
  async function logConflicts(list) {
    const at = new Date().toISOString();
    const all = ((await kv.get('conflicts')) || []).concat(list.map((c) => ({ at, path: c.path, local: c.local, remote: c.remote })));
    const kept = all.slice(-100);
    await kv.set('conflicts', kept);
    S.conflictsCount = kept.length;
  }

  // Plain lines for "What changed": records added / changed / removed per collection.
  PA.describeChanges = function (before, after, describe) {
    const lines = [];
    const label = (col, r) => {
      const custom = describe && describe(col, r);
      return custom || r.name || r.title || r.label || r.what || r.month || r.id;
    };
    const keyOf = (col) => (mergeKeys()[col] || 'id');
    for (const col of Object.keys(after || {})) {
      const a = (before || {})[col], b = after[col];
      if (!Array.isArray(b) || !b.every((r) => r && typeof r === 'object' && r[keyOf(col)] !== undefined)) continue;
      const old = new Map((Array.isArray(a) ? a : []).map((r) => [r[keyOf(col)], r]));
      const now = new Map(b.map((r) => [r[keyOf(col)], r]));
      for (const [k, r] of now) {
        if (!old.has(k)) lines.push('Added (' + col + '): ' + label(col, r));
        else if (!PA.deepEqual(old.get(k), r)) lines.push('Changed (' + col + '): ' + label(col, r));
      }
      for (const [k, r] of old) if (!now.has(k)) lines.push('Removed (' + col + '): ' + label(col, r));
    }
    // Groups of single values, such as profile or settings: name the fields that changed.
    for (const col of Object.keys(after || {})) {
      const a = (before || {})[col], b = after[col];
      if (col === 'files' || !b || typeof b !== 'object' || Array.isArray(b)) continue;
      const old = a && typeof a === 'object' && !Array.isArray(a) ? a : {};
      const fields = [...new Set([...Object.keys(old), ...Object.keys(b)])]
        .filter((k) => !Array.isArray(b[k]) && !PA.deepEqual(old[k], b[k]));
      const words = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
      if (fields.length) lines.push('Changed (' + col + '): ' + fields.slice(0, 8).map(words).join(', ') + (fields.length > 8 ? ', …' : ''));
    }
    const added = Object.keys((after && after.files) || {}).filter((id) => !((before && before.files) || {})[id]).length;
    if (added) lines.push(added === 1 ? '1 file added' : added + ' files added');
    if (!lines.length && !PA.deepEqual(before, after)) lines.push('Settings or other details changed');
    return lines;
  };

  async function logChanges(before, after) {
    const lines = PA.describeChanges(before, after, PA.desk && PA.desk.describe);
    if (!lines.length) return;
    const list = ((await kv.get('changes')) || []).filter((c) => daysAgo(c.at) < KEEP_CHANGES_DAYS);
    list.push({ at: new Date().toISOString(), lines: lines.slice(0, 50) });
    await kv.set('changes', list);
  }
  S.changes = async () => (kv ? ((await kv.get('changes')) || []).slice().reverse() : []);
  S.conflicts = async () => (kv ? ((await kv.get('conflicts')) || []).slice().reverse() : []);
  S.clearConflicts = async () => { await kv.set('conflicts', []); S.conflictsCount = 0; notify(); };

  // ---------- set up ----------
  async function connect(repo, token) {
    const cfg = { repo: PA.parseRepo(repo), token: String(token || '').trim(), branch: 'main' };
    if (!cfg.repo) throw new Error('Repository should look like owner/name.');
    if (!cfg.token) throw new Error('Paste the access token.');
    const store = makeStore(cfg);
    const info = await store.info();
    return { cfg, store, info, list: await store.list() };
  }

  async function begin(cfg, store, role, dataKey, vaultVersion, passphrase) {
    if (!kv) kv = idbKv('desk-' + PA.desk.id + '-sync');
    config = Object.assign({}, cfg, { role });
    blob = store;
    key = dataKey;
    for (const k of KEYS) await kv.del(k);
    privateAt = Date.now(); // just checked
    await kv.set('config', config);
    await kv.set('key', key);
    await kv.set('vaultVersion', vaultVersion);
    await noteStrength(passphrase);
    S.role = role;
    S.viewOnly = false;
    PA.readOnly = role === 'viewer';
    S.conflictsCount = 0;
    listen();
    await S.run();
    if (PA.render) PA.render();
  }

  const weakness = (passphrase, repo) => (PA.passphraseProblem ? PA.passphraseProblem(passphrase, repo) : null);
  // Vaults from before the stricter rules keep working; the sync card suggests a change.
  async function noteStrength(passphrase) {
    S.weak = !!weakness(passphrase, config.repo);
    await kv.set('weak', S.weak);
  }

  // First device: a new vault in an empty repository.
  // acceptMissing: create it although some attached files are not on this device.
  S.create = async function ({ repo, token, passphrase, acceptMissing }) {
    if (PA.readOnly) throw new Error('This device is view only. Create a vault on an owner device.');
    if (PA.demo) PA.demo.checkRepo(repo);
    const problem = weakness(passphrase, repo);
    if (problem) throw new Error(problem);
    const { cfg, store, info, list } = await connect(repo, token);
    if (!info.canWrite) throw new Error('This token can only read. A vault needs a token with "Contents: Read and write".');
    if (info.private === false) throw new Error('This repository is public. Use a private repository.');
    if (list.some((x) => x.path === 'vault.json')) throw new Error('This repository already has a vault. Use "Join existing vault".');
    const lost = acceptMissing ? [] : await S.findMissing();
    if (lost.length) throw new Error('These attached files are not on this device, so other devices could not open them: ' + S.nameList(lost) + '. Open them here first, or tick the box to go on without them.');
    const made = await C.newVault(passphrase, iterations);
    const { version } = await store.put('vault.json', C.utf8(JSON.stringify(made.vault, null, 1)), null);
    await begin(cfg, store, 'owner', made.key, version, passphrase);
  };

  // Another device: same repository, same passphrase. A read-only token makes a viewer.
  S.join = async function ({ repo, token, passphrase }) {
    if (PA.demo) PA.demo.checkRepo(repo);
    const { cfg, store, info, list } = await connect(repo, token);
    if (info.private === false) throw new Error('This repository is public. Make it private on GitHub first.');
    const v = list.find((x) => x.path === 'vault.json');
    if (!v) throw new Error('No vault in this repository yet. Create it on the first device.');
    const vault = JSON.parse(C.text(await store.get('vault.json', v.version)));
    const dataKey = await C.openVault(passphrase, vault); // WrongKeyError on a wrong passphrase
    await begin(cfg, store, info.canWrite ? 'owner' : 'viewer', dataKey, v.version, passphrase);
  };

  // Unlock again after the passphrase was changed on another device.
  S.unlock = async function (passphrase) {
    if (!config) throw new Error('Sync is not set up on this device.');
    blob = blob || makeStore(config);
    const v = (await blob.list()).find((x) => x.path === 'vault.json');
    const vault = JSON.parse(C.text(await blob.get('vault.json', v.version)));
    key = await C.openVault(passphrase, vault);
    await kv.set('key', key);
    await noteStrength(passphrase);
    await kv.set('vaultVersion', v.version);
    listen();
    await S.run();
  };

  // Invite code: repository + token + desk, as text. The passphrase is never in it.
  S.inviteCode = function (repo, token) {
    const r = PA.parseRepo(repo || (config && config.repo));
    if (!r || !token) throw new Error('A repository and a token are needed for the code.');
    return 'desk1.' + C.toBase64(C.utf8(JSON.stringify({ d: PA.desk.id, r, t: String(token).trim() })));
  };
  S.readInvite = function (code) {
    try {
      const o = JSON.parse(C.text(C.fromBase64(String(code).trim().replace(/^desk1\./, ''))));
      if (o.d && o.d !== PA.desk.id) throw new Error('This code is for ' + o.d + ', not for ' + PA.desk.title + '.');
      return { repo: o.r, token: o.t };
    } catch (e) {
      if (e.message && e.message.startsWith('This code is for')) throw e;
      throw new Error('This invite code is not valid. Copy it again, all of it.');
    }
  };

  S.changePassphrase = async function (oldPass, newPass) {
    if (!config || config.role !== 'owner') throw new Error('Only an owner device can change the passphrase.');
    const problem = weakness(newPass, config.repo);
    if (problem) throw new Error(problem);
    const v = (await blob.list()).find((x) => x.path === 'vault.json');
    const vault = JSON.parse(C.text(await blob.get('vault.json', v.version)));
    const next = await C.changeVaultPassphrase(oldPass, newPass, vault, iterations);
    const { version } = await blob.put('vault.json', C.utf8(JSON.stringify(next, null, 1)), v.version);
    await kv.set('vaultVersion', version);
    await noteStrength(newPass);
  };

  // Forget the token and key on this device. The data on the device stays.
  // A view-only device stays view only: its copy is someone else's data.
  S.disconnect = async function () {
    if (!kv) return;
    const viewer = S.viewOnly || S.role === 'viewer';
    await forget();
    if (viewer) await kv.set('viewOnly', true);
    S.viewOnly = PA.readOnly = viewer;
    setState('off');
    if (PA.render) PA.render();
  };
  // Forgets every sync setting; used before the desk is removed from this device.
  async function forget() {
    await halt();
    await oneTab(async () => { for (const k of KEYS) await kv.del(k); }); // not while another tab syncs
    config = null; key = null; blob = null;
    S.role = null; S.lastSync = null; S.conflictsCount = 0; S.waiting = false; S.missing = []; S.viewOnly = false; S.weak = false;
  }

  // "Remove this desk from this device" and "Erase all data": first the sync settings, so
  // the empty desk can never be sent, then everything stored here. The cloud is not touched.
  PA.removeDesk = async function () {
    if (kv) await forget();
    await PA.store.wipe();
    PA.readOnly = false;
    setState('off');
    if (PA.render) PA.render();
  };
  S.nameList = (list) => list.slice(0, 5).join(', ') + (list.length > 5 ? ' and ' + (list.length - 5) + ' more' : '');

  S.cloudInfo = async function () {
    const info = await blob.info();
    let commits = null;
    try { commits = await blob.commitCount(); } catch (e) { /* not important */ }
    return { sizeKb: info.sizeKb, commits, canWrite: info.canWrite };
  };
  S.compact = async function () {
    if (!config || config.role !== 'owner') throw new Error('Only an owner device can do this.');
    await S.run();
    await blob.compact();
  };
  S.repo = () => (config ? config.repo : null);

  // ---------- files from other devices ----------
  S.fetchFile = async function (id) {
    if (!config || !key) return null;
    const path = 'files/' + id + '.enc';
    const entry = (await blob.list()).find((x) => x.path === path);
    if (!entry) return null;
    const bytes = await C.open(key, await blob.get(path, entry.version));
    const meta = (PA.store.data.files || {})[id] || {};
    const file = new Blob([bytes], { type: meta.type || 'application/octet-stream' });
    if ((await C.sha256Hex(bytes)) !== id) throw new Error('A downloaded file did not match its check value.');
    await PA.store.backend.files.put(id, file);
    return file;
  };
  S.downloadAll = async function (onProgress) {
    const ids = Object.keys(PA.store.data.files || {});
    let done = 0;
    for (const id of ids) {
      if (!(await PA.store.backend.files.has(id))) await S.fetchFile(id);
      done += 1;
      if (onProgress) onProgress(done, ids.length);
    }
    return ids.length;
  };

  // ---------- when it runs ----------
  let listening = false;
  S.afterEdit = function () {
    if (!config || config.role !== 'owner') return;
    S.waiting = true;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => S.run(), PUSH_QUIET_MS);
  };
  function listen() {
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    window.addEventListener('online', () => S.run());
    document.addEventListener('visibilitychange', () => S.run());
  }

  // ---------- status line ----------
  S.statusText = function () {
    const ago = () => {
      if (!S.lastSync) return 'not yet';
      const min = Math.round((Date.now() - new Date(S.lastSync).getTime()) / 60000);
      return min < 1 ? 'just now' : min < 60 ? min + ' min ago' : min < 1440 ? Math.round(min / 60) + ' h ago' : PA.fmtDate(S.lastSync.slice(0, 10));
    };
    if (S.paused) return 'Sync waits for the open form or text box';
    switch (S.state) {
      case 'off': return null;
      case 'ask': return S.message;
      case 'syncing': return 'Syncing…';
      case 'offline': return S.waiting ? 'Offline, changes waiting' : 'Offline · synced ' + ago();
      case 'locked': return 'Sync locked: ' + S.message;
      case 'update-app': return S.message;
      case 'error': return 'Sync problem: ' + S.message;
      default: return (S.waiting ? 'Changes waiting · synced ' : 'Synced ') + ago();
    }
  };
})();
