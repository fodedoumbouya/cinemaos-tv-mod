/* CinemaOS TV remote navigation — TizenBrew userscript.
 * Arrows move a focus ring between clickable items, OK clicks,
 * Return goes back, media keys control the video. */
(function () {
  'use strict';
  if (window.__cosNav) return;
  window.__cosNav = true;

  var K = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13,
    BACK: 10009, ESC: 27,
    PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412
  };
  var SELECTOR = [
    'a[href]', 'button', 'input:not([type=hidden])', 'select', 'textarea',
    'video', '[role=button]', '[role=link]', '[role=tab]', '[role=menuitem]',
    '[role=option]', '[role=switch]', '[role=checkbox]',
    '[tabindex]:not([tabindex="-1"])', '[onclick]'
  ].join(',');

  // ---------- focus ring style ----------
  var css = document.createElement('style');
  css.textContent =
    '.cos-focus{outline:4px solid #e50914 !important;outline-offset:3px !important;' +
    'box-shadow:0 0 0 8px rgba(229,9,20,.35) !important;border-radius:8px;' +
    'transform:scale(1.04);transition:transform .12s ease;position:relative;z-index:5}' +
    '#cos-toast{position:fixed;left:50%;bottom:60px;transform:translateX(-50%);' +
    'background:rgba(0,0,0,.85);color:#fff;font:28px sans-serif;padding:14px 28px;' +
    'border-radius:12px;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s}';
  (document.head || document.documentElement).appendChild(css);

  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'cos-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 1500);
  }

  // ---------- helpers ----------
  var current = null;

  function visible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    if (el.disabled || el.getAttribute('aria-hidden') === 'true') return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false;
    if (r.bottom < -2000 || r.top > innerHeight + 4000) return false;
    // skip items covered by something else (e.g. behind a modal)
    var cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
    var cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
    if (r.top >= 0 && r.bottom <= innerHeight) {
      var top = document.elementFromPoint(cx, cy);
      if (top && top !== el && !el.contains(top) && !top.contains(el)) return false;
    }
    return true;
  }

  function candidates() {
    var all = document.querySelectorAll(SELECTOR), out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      // prefer the outermost clickable (avoid a link inside a button card twice)
      var p = el.parentElement && el.parentElement.closest(SELECTOR);
      if (p && p !== document.body && el.tagName !== 'INPUT' && el.tagName !== 'VIDEO') continue;
      if (visible(el)) out.push(el);
    }
    return out;
  }

  function isText(el) {
    if (!el) return false;
    var t = el.tagName;
    return t === 'TEXTAREA' || el.isContentEditable ||
      (t === 'INPUT' && !/^(button|submit|checkbox|radio|range|reset|image|file|color)$/i.test(el.type));
  }

  function setFocus(el) {
    if (current && current !== el) current.classList.remove('cos-focus');
    current = el;
    if (!el) return;
    el.classList.add('cos-focus');
    try { el.focus({ preventScroll: true }); } catch (e) {}
    var r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > innerHeight - 80 || r.left < 0 || r.right > innerWidth) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    }
  }

  function firstItem() {
    var list = candidates();
    list.sort(function (a, b) {
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      var va = ra.top >= 0 ? 0 : 1, vb = rb.top >= 0 ? 0 : 1;
      return va - vb || (ra.top - rb.top) || (ra.left - rb.left);
    });
    return list[0] || null;
  }

  // ---------- spatial move ----------
  function move(dir) {
    if (!current || !document.contains(current) || !visible(current)) {
      setFocus(firstItem());
      return;
    }
    var from = current.getBoundingClientRect();
    var fx = from.left + from.width / 2, fy = from.top + from.height / 2;
    var best = null, bestScore = Infinity, list = candidates();
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === current || current.contains(el) || el.contains(current)) continue;
      var r = el.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var main, cross, overlap;
      if (dir === K.RIGHT) { if (r.left < from.right - 4) continue; main = r.left - from.right; cross = Math.abs(y - fy); overlap = r.top < from.bottom && r.bottom > from.top; }
      if (dir === K.LEFT)  { if (r.right > from.left + 4) continue; main = from.left - r.right; cross = Math.abs(y - fy); overlap = r.top < from.bottom && r.bottom > from.top; }
      if (dir === K.DOWN)  { if (r.top < from.bottom - 4) continue; main = r.top - from.bottom; cross = Math.abs(x - fx); overlap = r.left < from.right && r.right > from.left; }
      if (dir === K.UP)    { if (r.bottom > from.top + 4) continue; main = from.top - r.bottom; cross = Math.abs(x - fx); overlap = r.left < from.right && r.right > from.left; }
      var score = Math.max(main, 0) + cross * (overlap ? 0.5 : 3);
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) {
      setFocus(best);
    } else {
      // nothing in that direction: scroll the page or the row
      var step = (dir === K.UP || dir === K.LEFT) ? -1 : 1;
      if (dir === K.UP || dir === K.DOWN) scrollBy({ top: step * innerHeight * 0.5, behavior: 'smooth' });
      else {
        var row = scrollParent(current, 'x');
        if (row) row.scrollBy({ left: step * row.clientWidth * 0.6, behavior: 'smooth' });
      }
    }
  }

  function scrollParent(el, axis) {
    for (var p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
      var s = getComputedStyle(p);
      var o = axis === 'x' ? s.overflowX : s.overflowY;
      if (/(auto|scroll)/.test(o) &&
          (axis === 'x' ? p.scrollWidth > p.clientWidth : p.scrollHeight > p.clientHeight)) return p;
    }
    return null;
  }

  // ---------- video ----------
  function video() {
    var vs = document.querySelectorAll('video'), best = null;
    for (var i = 0; i < vs.length; i++) {
      var r = vs[i].getBoundingClientRect();
      if (r.width * r.height > 0 && (!best || !vs[i].paused)) best = vs[i];
    }
    return best;
  }
  function playerActive() {
    var v = video();
    if (!v) return null;
    var r = v.getBoundingClientRect();
    return (document.fullscreenElement || r.width >= innerWidth * 0.8) ? v : null;
  }
  function seek(v, sec) {
    v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + sec));
    toast((sec > 0 ? '+' : '') + sec + 's');
  }

  // ---------- back / exit ----------
  var lastBack = 0;
  function back() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    var esc = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true });
    document.dispatchEvent(esc); // lets the site close modals
    var atHome = location.pathname === '/' || location.pathname === '';
    if (!atHome && history.length > 1) { history.back(); return; }
    var now = Date.now();
    if (now - lastBack < 2000) {
      try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); }
    } else {
      lastBack = now;
      toast('Press Return again to exit');
    }
  }

  // ---------- keys ----------
  window.addEventListener('keydown', function (e) {
    var k = e.keyCode, typing = isText(document.activeElement);

    if (typing) {
      if (k === K.BACK || k === K.ESC) { document.activeElement.blur(); stop(e); return; }
      if (k === K.UP || k === K.DOWN) { document.activeElement.blur(); move(k); stop(e); return; }
      return; // let the TV keyboard / arrows work inside the field
    }

    var v = playerActive();
    if (v) {
      if (k === K.LEFT)  { seek(v, -10); stop(e); return; }
      if (k === K.RIGHT) { seek(v, 10); stop(e); return; }
      if (k === K.ENTER) { v.paused ? v.play() : v.pause(); stop(e); return; }
    }

    var mv = video();
    switch (k) {
      case K.LEFT: case K.RIGHT: case K.UP: case K.DOWN:
        move(k); stop(e); return;
      case K.ENTER:
        if (current && document.contains(current)) {
          if (current.tagName === 'VIDEO') { current.paused ? current.play() : current.pause(); }
          else if (isText(current)) { current.focus(); current.click(); }
          else current.click();
        } else setFocus(firstItem());
        stop(e); return;
      case K.BACK:
        back(); stop(e); return;
      case K.PLAYPAUSE: if (mv) mv.paused ? mv.play() : mv.pause(); stop(e); return;
      case K.PLAY: if (mv) mv.play(); stop(e); return;
      case K.PAUSE: case K.STOP: if (mv) mv.pause(); stop(e); return;
      case K.FF: if (mv) seek(mv, 30); stop(e); return;
      case K.RW: if (mv) seek(mv, -30); stop(e); return;
    }
  }, true);

  function stop(e) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }

  // ---------- keep focus valid as the SPA changes ----------
  var lastUrl = location.href, pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    setTimeout(function () {
      pending = false;
      if (location.href !== lastUrl) { lastUrl = location.href; setFocus(firstItem()); return; }
      if (!current || !document.contains(current) || !visible(current)) setFocus(firstItem());
    }, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });

  function start() { setFocus(firstItem()); toast('Remote navigation on'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 800); });
  else setTimeout(start, 800);
})();
