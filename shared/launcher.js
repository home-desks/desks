// The launcher page (site/index.html): register its small service worker so
// "All desks" also opens offline. Off on localhost unless the URL has ?sw=1.
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  const local = (['127.0.0.1', '[::1]'].includes(location.hostname) || /(^|\.)localhost$/.test(location.hostname));
  if (local && !new URLSearchParams(location.search).has('sw')) return;
  // Trusted Types policy, as in pwa.js: only this one worker.
  const only = (path) => { if (path !== 'sw.js') throw new TypeError('Not a worker of this app: ' + path); return path; };
  const policy = window.trustedTypes && window.trustedTypes.createPolicy
    ? window.trustedTypes.createPolicy('desk-sw', { createScriptURL: only })
    : { createScriptURL: only };
  navigator.serviceWorker.register(policy.createScriptURL('sw.js')).catch((e) => console.warn('Service worker not registered:', e));
})();
