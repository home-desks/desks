// Shared Settings card "Your data": where it is stored, space, backups, daily copies, erase.
// Also the quiet backup reminder for a desk's first page. Every desk uses these.
(function () {
  'use strict';
  const PA = window.PA;
  const h = PA.h;
  const st = () => PA.store;

  // Small async facts the card shows; loaded once, then the page re-renders.
  PA.ui.data = PA.ui.data || { loaded: false };
  PA.loadDataFacts = async function () {
    const ui = PA.ui.data;
    try {
      ui.lastBackupDays = await PA.backup.lastBackupDays();
      ui.storage = await PA.storageInfo();
      ui.daily = st().backend && st().backend.backups ? await st().backend.backups.list() : null;
    } catch (e) { /* facts are optional */ }
    ui.loaded = true;
  };
  const refresh = () => PA.loadDataFacts().then(() => PA.render());

  // Passphrase rules (docs/plan/security.md, step 14). vault.json can be read with any token, so
  // a weak passphrase can be guessed without the app. Names, famous phrases and keyboard or
  // alphabet runs count for nothing; what is left has to be long enough by itself:
  // 4 words of 3 letters or more, at least 3 of them different, or 16 characters, 8 different.
  const COMMON = ['correct horse battery staple', 'the quick brown fox jumps over the lazy dog', 'the quick brown fox',
    'to be or not to be that is the question', 'to be or not to be', 'let me in', 'letmein', 'open sesame', 'i love you', 'iloveyou',
    'one two three four five six', 'one two three four five', 'one two three four', 'once upon a time', 'may the force be with you',
    'happy birthday to you', 'four random words with spaces', 'four random words', 'passphrase', 'password', 'passcode', 'jai shri ram', 'jai hind',
    'om namah shivaya', 'admin', 'welcome', 'qwerty'];
  const RUNS = ['abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '01234567890'];
  PA.passphraseProblem = function (p, repo) {
    let s = ' ' + String(p || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ') + ' ';
    const drop = (part) => { s = s.split(part).join(' '); };
    const names = [PA.desk && PA.desk.title, PA.desk && PA.desk.id, repo].filter(Boolean).join(' ').toLowerCase();
    COMMON.forEach(drop);
    names.split(/[^\p{L}\p{N}]+/u).filter((n) => n.length >= 3).forEach((n) => { s = s.replace(new RegExp('(?<![\\p{L}\\p{N}])' + n + '(?![\\p{L}\\p{N}])', 'gu'), ' '); });
    for (const run of RUNS) {
      for (const line of [run, Array.from(run).reverse().join('')]) {
        for (let len = line.length; len >= 4; len--) for (let i = 0; i + len <= line.length; i++) drop(line.slice(i, i + len));
      }
    }
    s = s.replace(/\s+/g, ' ').trim();
    const words = s.split(/[^\p{L}\p{M}]+/u).filter((w) => Array.from(w).length >= 3) // vowel signs count, as in नदी;
    if (words.length >= 4 && new Set(words).size >= 3) return null;
    const once = Array.from(new Set(s.split(' '))).join(' '); // a repeated word counts once
    const mixed = /[^\p{L}\p{M} ]/u.test(once) || !once.includes(' '); // three plain words are not enough, however long
    if (mixed && once.length >= 16 && new Set(once.replace(/ /g, '')).size >= 8) return null;
    return 'This is too easy to guess. Use at least 4 random words, or 16 mixed characters. Names, famous phrases and rows of keys do not count.';
  };

  // Five random words. Null when the word list is not loaded.
  PA.suggestPassphrase = function () {
    const list = PA.words || [];
    if (list.length < 1000) return null;
    const top = Math.floor(2 ** 32 / list.length) * list.length; // so that every word is equally likely
    const pick = () => {
      for (;;) {
        const n = crypto.getRandomValues(new Uint32Array(1))[0];
        if (n < top) return list[n % list.length];
      }
    };
    return Array.from({ length: 5 }, pick).join(' ');
  };
  // For a form's "new passphrase" field.
  PA.suggestField = () => (PA.words ? { suggest: PA.suggestPassphrase } : {});

  function saveBackup(sealed) {
    if (!sealed) {
      PA.openForm({
        title: 'Save a plain backup',
        note: 'A plain backup is not locked. Anyone who gets the file can read all your data and papers. Use it only to move data to a computer you control.',
        fields: [],
        submitLabel: 'Save plain backup',
        onSubmit: () => PA.backup.save(null).then(done, failed),
      });
      return;
    }
    PA.openForm({
      title: 'Save a backup locked with a passphrase',
      note: 'The backup file holds all data and attached files, sealed with this passphrase. Nobody can open it without the passphrase, and it cannot be recovered. Write it down somewhere safe.',
      fields: [
        Object.assign({ key: 'p1', label: 'Passphrase', type: 'password', full: true, hint: 'At least 4 random words.' }, PA.suggestField()),
        { key: 'p2', label: 'Type it again', type: 'password', full: true },
      ],
      submitLabel: 'Save backup',
      validate: (v) => PA.passphraseProblem(v.p1) || (v.p1 !== v.p2 ? 'The two passphrases are not the same.' : null),
      onSubmit: (v) => { PA.toast('Preparing the backup…'); PA.backup.save(v.p1).then(done, failed); },
    });
  }
  function done(res) {
    if (res.how !== 'cancelled') PA.toast('Backup saved' + (res.files ? ' with ' + res.files + ' files' : '') + '.');
    refresh();
  }
  function failed(e) { PA.toast('Backup failed: ' + (e && e.message ? e.message : e)); }

  // Said wherever a whole document is replaced: on a synced device that is not local.
  const everywhere = () => (PA.sync && PA.sync.role ? ' Sync is on: this changes every device, not only this one.' : '');

  function confirmRestore(opened) {
    const n = opened.files ? opened.files.size : 0;
    PA.openForm({
      title: PA.sync && PA.sync.role ? 'Replace data on every device?' : 'Replace data on this device?',
      note: 'Everything in ' + PA.desk.title + ' will be replaced by the backup from ' +
        PA.fmtDate(String(opened.created || '').slice(0, 10)) + ' (' + n + ' attached files). This cannot be undone.' + everywhere(),
      fields: [],
      submitLabel: 'Replace my data',
      onSubmit: () => PA.backup.restore(opened).then(() => { PA.toast('Backup restored.'); refresh(); }, failed),
    });
  }

  function confirmImport(raw, name) {
    PA.openForm({
      title: PA.sync && PA.sync.role ? 'Replace data on every device?' : 'Replace data on this device?',
      note: 'Everything in ' + PA.desk.title + ' will be replaced by the file “' + name + '”. Attached files are not in a .json file. This cannot be undone.' + everywhere(),
      fields: [],
      submitLabel: 'Replace my data',
      onSubmit: () => { PA.backup.apply(raw); PA.toast('Data imported.'); refresh(); },
    });
  }

  async function restoreFrom(file) {
    try {
      if (/\.json$/i.test(file.name)) {
        confirmImport(PA.backup.readJson(await file.text()), file.name);
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const first = await PA.backup.read(bytes, null);
      if (!first.sealed) { confirmRestore(first); return; }
      let opened = null;
      PA.openForm({
        title: 'Open locked backup',
        note: 'Type the passphrase this backup was saved with.',
        fields: [{ key: 'p', label: 'Passphrase', type: 'password', full: true }],
        submitLabel: 'Open',
        validateBusy: 'Checking…',
        validate: async (v) => {
          try { opened = await PA.backup.read(bytes, v.p); return null; } catch (e) {
            return e && e.name === 'WrongKeyError' ? 'That passphrase does not open this backup.' : e.message || String(e);
          }
        },
        onSubmit: () => confirmRestore(opened),
      });
    } catch (e) {
      failed(e);
    }
  }

  function restoreDaily(day) {
    PA.openForm({
      title: 'Go back to ' + PA.fmtDate(day) + '?',
      note: 'The data will be replaced by the copy kept on ' + PA.fmtDate(day) + ' (from before that day’s first change). Attached files stay as they are.' + everywhere(),
      fields: [],
      submitLabel: 'Go back',
      onSubmit: async () => {
        const doc = await st().backend.backups.get(day);
        PA.backup.apply(doc);
        PA.toast('Data from ' + PA.fmtDate(day) + ' restored.');
      },
    });
  }

  // Is this device's copy part of a synced desk (also a view-only one with sync turned off)?
  const synced = () => !!(PA.sync && (PA.sync.role || PA.sync.viewOnly));

  function removeAll() {
    const s = PA.sync, on = synced(), laptop = st().mode === 'server';
    PA.openForm({
      allowReadOnly: true, hold: false,
      title: on ? 'Remove ' + PA.desk.title + ' from this device?' : 'Erase all ' + PA.desk.title + ' data?',
      note: (on
        ? 'The sync settings, all data, attached files and daily copies are removed from this device. The cloud copy and your other devices are not changed. You can join again later with a token and the passphrase.'
        : 'All data, attached files and daily copies on this device are removed. This cannot be undone. Save a backup first if you may need it.') +
        (laptop ? ' The laptop’s own copies in data/backups/ stay; delete them by hand if you want them gone.' : '') +
        (on && s.waiting ? ' Changes on this device have not been sent yet and would be lost: press “Sync now” first.' : ''),
      fields: [{ key: 'ok', label: on ? 'Yes, remove it from this device' : 'Yes, erase everything on this device', type: 'checkbox' }],
      submitLabel: on ? 'Remove' : 'Erase',
      validateBusy: 'Working…',
      validate: async (v) => {
        if (!v.ok) return 'Tick the box to confirm.';
        try { await PA.removeDesk(); return null; } catch (e) { return 'Not everything could be removed: ' + (e && e.message ? e.message : e) + ' Try again.'; }
      },
      onSubmit: () => { PA.go(PA.desk.home); PA.toast(on ? PA.desk.title + ' was removed from this device.' : 'All data was erased.'); refresh(); },
    });
  }

  const pct = (a, b) => (a != null && b ? Math.round((a / b) * 100) : null);

  PA.dataCard = function () {
    const s = st(), ui = PA.ui.data, id = PA.desk.id;
    if (!ui.loaded && !ui.loading) { ui.loading = true; refresh(); }

    const where = s.mode === 'server'
      ? 'On this laptop: data/' + id + '.json, attached files in data/' + id + '-files/, one copy per day in data/backups/.'
      : s.mode === 'local'
        ? (PA.sync && PA.sync.role
          ? 'In the browser’s storage on this device. Sync also keeps a sealed copy in your private repository.'
          : 'On this device only, in the browser’s storage. Nothing leaves it.')
        : 'The data could not be read, so nothing is being saved.';

    const facts = [];
    if (ui.storage && ui.storage.usage != null) {
      facts.push('Space used on this device: ' + PA.files.sizeText(ui.storage.usage) +
        (ui.storage.quota ? ' of ' + PA.files.sizeText(ui.storage.quota) + ' available (' + pct(ui.storage.usage, ui.storage.quota) + '%)' : ''));
    }
    if (s.mode === 'local' && ui.storage && ui.storage.persisted === false) {
      facts.push('The browser may clear this storage when the phone runs low on space. Installing the app on the home screen makes it stay.');
    }
    const files = Object.keys(s.data.files || {}).length;
    facts.push('Attached files: ' + files);
    if (!PA.readOnly) facts.push(ui.lastBackupDays == null ? 'Last full backup: never' : 'Last full backup: ' + PA.relDays(-ui.lastBackupDays));

    const picker = PA.readOnly ? null : h('input', { type: 'file', accept: '.deskbackup,.json,application/json,application/octet-stream', hidden: true,
      onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreFrom(f); } });

    const daily = ui.daily && ui.daily.length && !PA.readOnly
      ? h('div', null,
          h('h3', { class: 'small', text: 'Daily copies on this device' }),
          h('div', { class: 'row' }, ui.daily.map((day) => h('button', { class: 'btn', type: 'button', onclick: () => restoreDaily(day) }, PA.fmtDate(day)))),
          PA.note('A copy of the data as it was before the first change of each day, last 7 days. Tap one to go back to it.'))
      : null;

    return PA.card('Your data',
      h('p', { text: where }),
      h('ul', { class: 'facts' }, facts.map((f) => h('li', { class: 'small muted', text: f }))),
      h('div', { class: 'row' },
        PA.readOnly ? null : h('button', { class: 'btn primary', type: 'button', onclick: () => saveBackup(true) }, 'Save backup'),
        PA.readOnly ? null : h('button', { class: 'btn', type: 'button', onclick: () => saveBackup(false) }, 'Save plain backup'),
        PA.readOnly ? null : h('button', { class: 'btn', type: 'button', onclick: () => picker.click() }, 'Restore from a backup'),
        h('button', { class: 'btn', type: 'button', onclick: removeAll }, synced() ? 'Remove this desk from this device' : 'Erase all data'),
        PA.demo && !synced() ? PA.demo.button() : null,
        picker),
      PA.readOnly ? null : PA.note('“Save backup” makes one file with all data and attached files, locked with a passphrase. Keep it somewhere other than this device. A plain backup is not locked.'),
      daily);
  };

  // A quiet monthly reminder for a desk's first page. Null when not needed.
  PA.backupNudge = function () {
    if (PA.readOnly) return null; // backups are made on an owner device
    const ui = PA.ui.data;
    if (!ui.loaded) { if (!ui.loading) { ui.loading = true; refresh(); } return null; }
    const days = ui.lastBackupDays;
    if (days != null && days < 30) return null;
    if (days == null && !Object.keys(st().data.files || {}).length && !(st().data.meta && st().data.meta.setupDone)) return null;
    return h('p', { class: 'note backup-nudge' },
      days == null ? 'No full backup yet. ' : 'Last full backup: ' + days + ' days ago. ',
      PA.link('settings', 'Save one in Settings'), '.');
  };
})();
