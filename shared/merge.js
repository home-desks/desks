// Three-way merge of a desk document (platform.md 6). Used by sync.js.
//
//   PA.merge(base, local, remote, { keys: { snapshots: 'month' } })
//     -> { doc, conflicts: [{ path, local, remote }] }
//
// base   = the document as of the last successful sync
// local  = this device's document now
// remote = the document just pulled
//
// Rules:
// - objects: key by key;
// - arrays of records (objects with an id, or the key named in opts.keys for that array):
//   matched by key; added on either side is kept; deleted on one side and untouched on the
//   other is deleted; edited on one side and deleted on the other is kept (an edit beats a
//   delete); changed on both sides is merged field by field;
// - the same field changed differently on both sides: the remote value wins and the case
//   is listed in conflicts; with no base (a device joining), an empty value loses quietly;
// - other arrays and plain values are one value each;
// - a file id that a record in the result still uses keeps its details (doc.files), also when
//   one side had removed them.
(function () {
  'use strict';
  const PA = (window.PA = window.PA || {});

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  function equal(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && equal(a[k], b[k]));
  }
  PA.deepEqual = equal;

  const isEmpty = (v) => v === undefined || v === null || v === '' ||
    (Array.isArray(v) && v.length === 0) || (isObj(v) && Object.keys(v).length === 0);

  // An array of records: every item is an object with a unique string/number key.
  function recordKey(arr, key) {
    if (!Array.isArray(arr)) return false;
    const seen = new Set();
    for (const x of arr) {
      if (!isObj(x)) return false;
      const k = x[key];
      if ((typeof k !== 'string' && typeof k !== 'number') || seen.has(k)) return false;
      seen.add(k);
    }
    return true;
  }

  PA.merge = function (base, local, remote, opts) {
    const keys = (opts && opts.keys) || {};
    const conflicts = [];

    function value(b, l, r, path, name) {
      if (equal(l, r)) return l;
      if (equal(b, l)) return r;
      if (equal(b, r)) return l;
      // Changed on both sides, differently.
      if (isObj(l) && isObj(r) && (b === undefined || isObj(b))) return object(b || {}, l, r, path);
      const key = keys[name] || 'id';
      if (recordKey(l, key) && recordKey(r, key) && (b === undefined || recordKey(b, key))) return records(b || [], l, r, path, key);
      // With no common base (a device joining), an empty value on one side was never set:
      // take the other side without calling it a conflict.
      if (b === undefined && isEmpty(l)) return r;
      if (b === undefined && isEmpty(r)) return l;
      conflicts.push({ path, local: l, remote: r });
      return r;
    }

    function object(b, l, r, path) {
      const out = {};
      const all = new Set([...Object.keys(l), ...Object.keys(r), ...Object.keys(b)]);
      for (const k of all) {
        const v = value(b[k], l[k], r[k], path ? path + '.' + k : k, k);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }

    function records(b, l, r, path, key) {
      const map = (arr) => new Map(arr.map((x) => [x[key], x]));
      const B = map(b), L = map(l), R = map(r);
      const keep = new Map();
      for (const k of new Set([...L.keys(), ...R.keys()])) {
        const inB = B.has(k), inL = L.has(k), inR = R.has(k);
        const at = path + '[' + k + ']';
        if (inL && inR) keep.set(k, value(B.get(k), L.get(k), R.get(k), at, null));
        else if (inL) { if (!inB || !equal(B.get(k), L.get(k))) keep.set(k, L.get(k)); } // remote deleted it: keep only if added or edited here
        else if (!inB || !equal(B.get(k), R.get(k))) keep.set(k, R.get(k)); // the same for a local delete
      }
      // Order: the remote order, with records that only this device has placed after
      // their neighbour from this device's list.
      const out = r.filter((x) => keep.has(x[key])).map((x) => keep.get(x[key]));
      l.forEach((x, i) => {
        if (R.has(x[key]) || !keep.has(x[key])) return;
        let pos = 0;
        for (let j = i - 1; j >= 0; j--) {
          const at = out.findIndex((y) => y[key] === l[j][key]);
          if (at >= 0) { pos = at + 1; break; }
        }
        out.splice(pos, 0, keep.get(x[key]));
      });
      return out;
    }

    const doc = value(base === null ? undefined : base, local, remote, '', null);
    return { doc: keepFileDetails(doc, [remote, local, base]), conflicts };
  };

  function keepFileDetails(doc, sources) {
    if (!isObj(doc)) return doc;
    const lost = {};
    (function walk(x, top) {
      if (typeof x === 'string') {
        if (!/^[0-9a-f]{64}$/.test(x) || (doc.files || {})[x]) return;
        const from = sources.find((s) => isObj(s) && isObj(s.files) && s.files[x]);
        if (from) lost[x] = from.files[x];
      } else if (Array.isArray(x)) x.forEach((v) => walk(v));
      else if (isObj(x)) for (const k of Object.keys(x)) if (!(top && k === 'files')) walk(x[k]);
    })(doc, true);
    return Object.keys(lost).length ? Object.assign({}, doc, { files: Object.assign({}, doc.files, lost) }) : doc;
  }

  // How many records (objects with an id, in any list at any depth) of `before` are missing
  // in `after`: { removed, total }. Used to stop a sync that would remove most of the data.
  PA.countRemoved = function (before, after, keys) {
    const ids = (doc) => {
      const out = new Set();
      (function walk(x, name) {
        if (Array.isArray(x)) {
          const key = (keys || {})[name] || 'id';
          x.forEach((r) => { if (isObj(r) && r[key] !== undefined) out.add(name + '/' + r[key]); walk(r, name); });
        } else if (isObj(x)) for (const k of Object.keys(x)) walk(x[k], k);
      })(doc, '');
      return out;
    };
    const old = ids(before), now = ids(after);
    return { removed: Array.from(old).filter((k) => !now.has(k)).length, total: old.size };
  };
})();
