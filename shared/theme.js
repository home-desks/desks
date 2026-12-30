// Applies the saved theme and text size before the page paints. Kept per device.
// Theme: auto | light | dark. Text size: normal | large | larger.
// Also stops the page when another site shows it in a frame: this is the first script on
// every page, and a <meta> CSP cannot forbid framing.
(function () {
  'use strict';
  var KEY = 'pa-theme';
  var TEXT_KEY = 'pa-text-size';
  var root = document.documentElement;
  if (window.top && window.top !== window.self) {
    window.stop(); // nothing after this script is loaded or run
    var note = document.createElement('body');
    note.textContent = 'This page only works on its own, not inside another page.';
    root.replaceChildren(note);
    return;
  }
  function read(k, fallback) {
    try { return localStorage.getItem(k) || fallback; } catch (e) { return fallback; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* private mode */ }
  }
  function apply(mode) {
    if (mode === 'light' || mode === 'dark') root.setAttribute('data-theme', mode);
    else root.removeAttribute('data-theme');
  }
  function applyText(size) {
    if (size === 'large' || size === 'larger') root.setAttribute('data-text', size);
    else root.removeAttribute('data-text');
  }
  window.PATheme = {
    get: function () { return read(KEY, 'auto'); },
    set: function (mode) { write(KEY, mode); apply(mode); },
    getText: function () { return read(TEXT_KEY, 'normal'); },
    setText: function (size) { write(TEXT_KEY, size); applyText(size); },
  };
  apply(window.PATheme.get());
  applyText(window.PATheme.getText());
})();
