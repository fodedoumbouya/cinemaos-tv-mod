/* CinemaOS TV — TizenBrew userscript
 * Self-update: on every start the script checks GitHub for a newer version.
 * If one exists it is saved on the TV and the page reloads to use it. */
var COS_VERSION = '1.8.0';
// main = cinemaos page, frame = any iframe inside it, none = TizenBrew menu etc.
var COS_ROLE = (function () {
  var top = true;
  try { top = window.top === window; } catch (e) { top = false; }
  if (!top) return 'frame';
  return /(^|\.)cinemaos\./i.test(location.hostname) ? 'main' : 'none';
})();
(function () {
  'use strict';
  function newer(a, b) {
    a = String(a).split('.'); b = String(b).split('.');
    for (var i = 0; i < 3; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; }
    return false;
  }
  window.__cosNewer = newer;
  if (COS_ROLE !== 'main' || window.__cosTV || window.__cosLoader) return;
  window.__cosLoader = true;
  try {
    var c = JSON.parse(localStorage.getItem('cosCore') || 'null');
    if (c && c.code && newer(c.v, COS_VERSION) && localStorage.getItem('cosEvalBlocked') !== c.v) {
      window.__cosLoader = false;
      try { (0, eval)(c.code); }
      catch (e) { localStorage.setItem('cosEvalBlocked', c.v); window.__cosTV = false; }
      window.__cosLoader = true;
    }
  } catch (e) {}
})();

/* Core (v1.x)
 * 1. Ad blocker: runs at document start, drops ad scripts/iframes/requests,
 *    blocks pop-ups and pop-under redirects, hides ad boxes.
 * 2. Speed: removes GPU-heavy effects (backdrop blur) that are slow on TVs.
 * 3. Remote navigation: arrows move a focus ring, OK clicks, Return goes back,
 *    media keys control the video. */
(function () {
  'use strict';
  if (COS_ROLE !== 'main' || window.__cosTV) return;
  window.__cosTV = true;

  /* ======================= 1. AD BLOCKER ======================= */
  // Green key toggles the ad blocker (for testing if it breaks the site).
  var AD_OFF = false;
  try { AD_OFF = localStorage.getItem('cosAdOff') === '1'; } catch (e) {}

  /* ---------- crash log (kept in localStorage, survives a crash) ---------- */
  var LOGK = 'cosLog', PREVK = 'cosLogPrev';
  var session = Date.now();
  try { // keep the last session's log for the Yellow panel
    var old = localStorage.getItem(LOGK);
    if (old) localStorage.setItem(PREVK, old);
    localStorage.setItem(LOGK, '[]');
  } catch (e) {}
  function L(msg) {
    try {
      var a = JSON.parse(localStorage.getItem(LOGK) || '[]');
      var sec = ((Date.now() - session) / 1000).toFixed(1);
      a.push(sec + 's ' + String(msg).slice(0, 160));
      if (a.length > 70) a = a.slice(-70);
      localStorage.setItem(LOGK, JSON.stringify(a));
    } catch (e) {}
  }
  window.__cosLog = L;
  L('start v' + COS_VERSION + ' ' + location.pathname);
  window.addEventListener('error', function (e) {
    if (e.target && e.target !== window) {
      var t = e.target;
      if (t.tagName === 'VIDEO' || t.tagName === 'SOURCE') L('VIDEO-ERR ' + ((t.error && t.error.code) || '') + ' ' + (t.currentSrc || t.src || '').slice(0, 80));
      return;
    }
    L('ERR ' + (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno);
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason; L('REJECT ' + ((r && (r.message || r.name)) || r));
  });
  window.addEventListener('pagehide', function () { L('pagehide ' + location.pathname); });
  document.addEventListener('visibilitychange', function () { L('visibility ' + document.visibilityState); });
  ['pushState', 'replaceState'].forEach(function (fn) {
    var o = history[fn];
    history[fn] = function (st, ti, url) { if (url) L(fn + ' ' + String(url).slice(0, 80)); return o.apply(this, arguments); };
  });
  // window.close() quits the whole TV app: block it and log who asked.
  try {
    var oClose = window.close;
    window.close = function () { L('BLOCKED window.close ' + (new Error().stack || '').split('\n').slice(1, 3).join(' ').slice(0, 120)); };
  } catch (e) {}
  // memory + video every 3 s (last value only)
  setInterval(function () {
    var m = performance.memory, v = document.querySelector('video'), s = 'tick';
    if (m) s += ' heap ' + Math.round(m.usedJSHeapSize / 1048576) + '/' + Math.round(m.jsHeapSizeLimit / 1048576) + 'MB';
    s += ' nodes ' + document.getElementsByTagName('*').length + ' iframes ' + document.getElementsByTagName('iframe').length;
    if (v) s += ' video ' + v.videoWidth + 'x' + v.videoHeight + ' rs' + v.readyState + ' t' + Math.round(v.currentTime);
    try {
      var a = JSON.parse(localStorage.getItem(LOGK) || '[]');
      if (a.length && a[a.length - 1].indexOf('s tick') > -1) a.pop();
      localStorage.setItem(LOGK, JSON.stringify(a));
    } catch (e) {}
    L(s);
  }, 3000);
  document.addEventListener('loadstart', function (e) { if (e.target.tagName === 'VIDEO') L('video loadstart ' + (e.target.currentSrc || '').slice(0, 90)); }, true);
  document.addEventListener('playing', function (e) { if (e.target.tagName === 'VIDEO') L('video playing ' + e.target.videoWidth + 'x' + e.target.videoHeight); }, true);

  // TV: the player starts with a 4K MP4 (3840x2160, 25 Mbps), which crashes the TV
  // browser. Default to 1080p unless a quality was already chosen in the player.
  try {
    var PK = 'cinemaos-player-prefs';
    var pr = JSON.parse(localStorage.getItem(PK) || '{}') || {};
    if (pr.quality === undefined || pr.quality === null) {
      pr.quality = '1'; // 0 = 4K, 1 = 1080p, 2 = 720p ...
      localStorage.setItem(PK, JSON.stringify(pr));
    }
  } catch (e) {}
  var AD_RE = new RegExp([
    'doubleclick', 'googlesyndication', 'googletagservices', 'googletagmanager',
    'google-analytics', 'adservice\\.google', 'pagead', 'adnxs', 'adsrvr',
    'taboola', 'outbrain', 'mgid', 'revcontent', 'popads', 'popcash',
    'propellerads', 'propu\\.sh', 'onclick(a|ads|perf)', 'adsterra', 'adsco\\.re',
    'exoclick', 'exosrv', 'juicyads', 'hilltopads', 'trafficjunky', 'clickadu',
    'monetag', 'a-ads\\.com', 'adcash', 'admaven', 'ad-maven', 'galaksion',
    'richpush', 'pushame', 'push-?(notif|ad)', 'highperformanceformat',
    'profitablecpm', 'effectivegatecpm', 'cpmrevenuegate', 'displayvertising',
    'acscdn', 'dtscout', 'bebi\\.com', 'aclib', 'adblock-?detect', 'disable-?devtool',
    'histats', 'yandex\\.ru/metrika', 'mc\\.yandex', 'hotjar', 'clarity\\.ms',
    'amazon-adsystem', 'criteo', 'pubmatic', 'rubiconproject', 'openx\\.net',
    'smartadserver', 'zedo', 'adform', 'yieldmo', 'adskeeper', 'vidoomy',
    '/ads?/', '/adserver', '/prebid', 'prebid\\.js', '/pop(under|up)'
  ].join('|'), 'i');

  function isAd(url) {
    if (!url) return false;
    url = String(url);
    if (url.indexOf('cinemaos') !== -1 && !/\/(ads?|pop)/i.test(url)) return false;
    return AD_RE.test(url);
  }
  function hostOf(url) {
    var m = /^(?:https?:)?\/\/([^\/?#:]+)/i.exec(String(url));
    return m ? m[1].toLowerCase() : '';
  }
  // Cheap domain endings that rotating ad networks use (afgodscarpe, flagcreole.rest, *.cfd ...).
  var SPAM_HOST = /\.(cfd|cyou|rest|sbs|click|icu|buzz|lol|quest|bond|autos|boats|homes|yachts|beauty|hair|makeup|skin|monster|cam|pics|mom|motorcycles)$/i;
  function isSpam(url) { return !!url && SPAM_HOST.test(hostOf(url)); }
  // Hosts a page script may come from; any other external <script> is checked harder.
  var SCRIPT_OK = /(^|\.)(cinemaos\.live|cloudflare\.com|cloudflareinsights\.com|jsdelivr\.net|unpkg\.com|googleapis\.com|gstatic\.com|jquery\.com|jwpcdn\.com|jwplayer\.com|plyr\.io|zencdn\.net|hlsjs\.video-dev\.org|youtube\.com|ytimg\.com|vimeo\.com|vimeocdn\.com)$/i;
  function adScript(n) {
    var src = n.getAttribute('src') || n.src || '';
    if (!src || /^(data|blob):/i.test(src)) return false;
    var h = hostOf(src);
    if (!h) return false; // same-site relative path
    if (SCRIPT_OK.test(h)) return false;
    // Unknown host: block when it looks like an ad loader.
    return n.getAttribute('data-cfasync') === 'false' ||
      /^\/[A-Za-z0-9_-]{8,}\/\d{3,}/.test(src.replace(/^(?:https?:)?\/\/[^\/]+/i, '')) ||
      SPAM_HOST.test(h) || COS_ROLE === 'main';
  }

  if (!AD_OFF) {
  // Drop ad <script>/<iframe>/<img> before they are added to the page.
  function blockedNode(n) {
    if (!n || n.nodeType !== 1) return false;
    var t = n.tagName;
    if (t !== 'SCRIPT' && t !== 'IFRAME' && t !== 'IMG' && t !== 'LINK') return false;
    if (t === 'SCRIPT' && adScript(n)) { try { console.log('[cosTV] blocked script', n.src); } catch (e) {} return true; }
    return isAd(n.src || n.href || n.getAttribute('src') || n.getAttribute('href'));
  }
  // Replace a built-in function but keep it looking native
  // (Cloudflare's bot check rejects pages with visibly changed built-ins).
  var srcOf = new WeakMap(), oToString = Function.prototype.toString;
  function mask(fake, orig) {
    srcOf.set(fake, orig);
    try { Object.defineProperty(fake, 'name', { value: orig.name, configurable: true }); } catch (e) {}
    try { Object.defineProperty(fake, 'length', { value: orig.length, configurable: true }); } catch (e) {}
    return fake;
  }
  var tsFake = function toString() { return oToString.call(srcOf.get(this) || this); };
  mask(tsFake, oToString);
  Object.defineProperty(Function.prototype, 'toString', { value: tsFake, writable: true, configurable: true, enumerable: false });
  function patch(obj, name, make) {
    if (!obj) return;
    var d = Object.getOwnPropertyDescriptor(obj, name);
    if (!d || typeof d.value !== 'function') return;
    var fake = mask(make(d.value), d.value);
    Object.defineProperty(obj, name, { value: fake, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable });
  }

  ['appendChild', 'insertBefore', 'replaceChild'].forEach(function (fn) {
    patch(Node.prototype, fn, function (orig) {
      return function (node) {
        if (blockedNode(node)) return node;
        return orig.apply(this, arguments);
      };
    });
  });
  ['append', 'prepend', 'after', 'before'].forEach(function (fn) {
    patch(Element.prototype, fn, function (orig) {
      return function () {
        var args = Array.prototype.filter.call(arguments, function (n) { return !blockedNode(n); });
        return orig.apply(this, args);
      };
    });
  });

  // Block ad network requests.
  patch(window, 'fetch', function (orig) {
    return function (input) {
      var u = typeof input === 'string' ? input : (input && input.url);
      if (isAd(u)) return Promise.resolve(new Response('', { status: 204 }));
      return orig.apply(this, arguments);
    };
  });
  patch(XMLHttpRequest.prototype, 'open', function (orig) {
    return function (m, u) {
      if (isAd(u)) arguments[1] = 'data:,';
      return orig.apply(this, arguments);
    };
  });
  patch(Navigator.prototype, 'sendBeacon', function (orig) {
    return function (u) { return isAd(u) ? true : orig.apply(this, arguments); };
  });

  // Block pop-ups and pop-unders.
  var fakeWin = { closed: true, focus: function () {}, close: function () {}, blur: function () {},
    postMessage: function () {}, location: { href: '', replace: function () {}, assign: function () {} },
    document: { write: function () {}, close: function () {} } };
  patch(window, 'open', function (orig) {
    return function (u) { return (u && !/cinemaos/i.test(String(u))) ? fakeWin : orig.apply(this, arguments); };
  });
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.href || '';
    var external = href.indexOf(location.host) === -1 && /^https?:/i.test(href);
    if ((a.target === '_blank' && external) || isAd(href)) {
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);

  }

  // Hide ad boxes + remove slow GPU effects.
  var AD_CSS =
    'ins.adsbygoogle,[id^="div-gpt-ad"],[id*="google_ads"],[class*="adsbygoogle"],' +
    '[id^="ad-"],[id^="ads-"],[class^="ad-"],[class*=" ad-"],[class*="-ad-"],' +
    '[class*="banner-ad"],[class*="ad-banner"],[class*="ad-container"],[class*="adContainer"],' +
    '[id*="popunder"],[class*="popunder"],[aria-label="Advertisement"],' +
    'div[data-ad],div[data-ad-slot]' +
    '{display:none!important;visibility:hidden!important;height:0!important}' +
    '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
    '.cos-focus{outline:4px solid #e50914!important;outline-offset:3px!important;' +
    'box-shadow:0 0 0 8px rgba(229,9,20,.4)!important;border-radius:8px}' +
    '#cos-toast{position:fixed;left:50%;bottom:60px;transform:translateX(-50%);' +
    'background:rgba(0,0,0,.85);color:#fff;font:28px sans-serif;padding:14px 28px;' +
    'border-radius:12px;z-index:2147483647;pointer-events:none;display:none}';
  function addCSS() {
    var s = document.createElement('style');
    s.id = 'cos-style';
    s.textContent = AD_OFF ? AD_CSS.slice(AD_CSS.indexOf('*,*::before')) : AD_CSS;
    var root = document.head || document.documentElement;
    if (!root) { setTimeout(addCSS, 10); return; } // script can start before <html> exists
    if (document.getElementById('cos-style')) return;
    root.appendChild(s);
  }
  addCSS();

  // Sweep any ad iframes/scripts that got in another way.
  function sweep(root) {
    var list = (root || document).querySelectorAll('iframe,script[src]');
    for (var i = 0; i < list.length; i++) {
      if (isAd(list[i].src)) list[i].remove();
    }
  }

  /* ---------- scam / overlay ad remover ---------- */
  // Fake "Confirm you're not a robot – scan the QR code" and similar lures.
  var SCAM_PHRASES = ["scan the qr", "qr-code with", "qr code with", "you're not a robot",
    "you are not a robot", "not a robot", "click allow", "press allow", "tap allow", "i am 18"];
  var LOWER = "translate(., 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')";
  var SCAM_XPATH = '//body//text()[' + SCAM_PHRASES.map(function (p) {
    return 'contains(' + LOWER + ', "' + p + '")';
  }).join(' or ') + ']';
  var SAFE_SRC = /cinemaos|tmdb\.org|themoviedb|^data:|^blob:|^about:|^\/|^javascript:/i;

  // Highest ancestor (or self) that floats over the page.
  function floatingRoot(el) {
    var found = null;
    for (var p = el; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      var s = getComputedStyle(p);
      if (s.position === 'fixed' || (s.position === 'absolute' && (+s.zIndex || 0) >= 100)) found = p;
    }
    return found;
  }
  function isAppRoot(el) {
    return el === document.body || el.id === 'root' || el.id === '__next' ||
      !!el.querySelector('#root,#__next,main,nav');
  }
  function kill(el, why) {
    if (!el || isAppRoot(el)) return false;
    el.remove();
    if (current && !current.isConnected) current = null;
    try { console.log('[cosTV] removed overlay:', why); } catch (e) {}
    return true;
  }

  // Ad layers that are added straight under <html> (outside <body>), e.g.
  // <div data-shb="1" style="position:fixed;z-index:2147483647"> with a srcdoc iframe
  // ("Confirm you're not a robot", "I am 18 / Exit", "Skip Ad").
  var AD_SRCDOC = /\$G\$|\[\[OUT_URL\]\]|id="jsEditor"|data-onopen=/;
  function killStrays() {
    if (AD_OFF || !document.documentElement) return;
    var kids = document.documentElement.children;
    for (var i = kids.length - 1; i >= 0; i--) {
      var t = kids[i].tagName;
      if (t !== 'HEAD' && t !== 'BODY') { kids[i].remove(); try { console.log('[cosTV] removed <html> stray', t); } catch (e) {} }
    }
    var marked = document.querySelectorAll('[data-shb]');
    for (var j = 0; j < marked.length; j++) marked[j].remove();
    var f = document.querySelectorAll('iframe[srcdoc]');
    for (var k = 0; k < f.length; k++) {
      if (!AD_SRCDOC.test(f[k].getAttribute('srcdoc') || '')) continue;
      var top = f[k];
      while (top.parentElement && top.parentElement !== document.body && top.parentElement !== document.documentElement) top = top.parentElement;
      kill(isAppRoot(top) ? f[k] : top, 'srcdoc ad');
    }
  }
  function watchStrays() {
    if (AD_OFF) return;
    if (!document.documentElement) { setTimeout(watchStrays, 10); return; }
    killStrays();
    new MutationObserver(killStrays).observe(document.documentElement, { childList: true });
  }
  watchStrays();

  function killOverlays() {
    killStrays();
    if (!document.body || AD_OFF) return;
    // 1) by text
    try {
      var res = document.evaluate(SCAM_XPATH, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (var i = 0; i < res.snapshotLength; i++) {
        var t = res.snapshotItem(i).parentElement;
        if (!t || !t.isConnected) continue;
        var root = floatingRoot(t);
        if (!root) { // no floating parent: take a few levels up, but not the app
          root = t;
          for (var n = 0; n < 4 && root.parentElement && !isAppRoot(root.parentElement); n++) root = root.parentElement;
        }
        kill(root, 'scam text');
      }
    } catch (e) {}
    // 2) external images that float over the page (banner ads)
    var imgs = document.getElementsByTagName('img');
    for (var j = imgs.length - 1; j >= 0; j--) {
      var m = imgs[j], src = m.getAttribute('src') || '';
      if (!src || SAFE_SRC.test(src)) continue;
      var fr = floatingRoot(m);
      if (fr && !isAppRoot(fr) && !fr.querySelector('iframe,video') &&
          !fr.matches('header,nav,[role=navigation]') &&
          fr.querySelectorAll('a[href]').length <= 4) kill(fr, 'floating img ' + src.slice(0, 80));
    }
    // 3) iframes only when the host is a known ad network (players are never touched)
    var ifr = document.getElementsByTagName('iframe');
    for (var q = ifr.length - 1; q >= 0; q--) {
      if (isAd(ifr[q].getAttribute('src'))) kill(floatingRoot(ifr[q]) || ifr[q], 'ad iframe');
    }
  }

  // Red key: remove whatever floats at the screen centre (manual fallback).
  window.addEventListener('message', function (e) {
    if (AD_OFF || !e.data || e.data.cosKill !== true) return;
    var f = document.getElementsByTagName('iframe');
    for (var i = 0; i < f.length; i++) {
      if (f[i].contentWindow === e.source) {
        var root = floatingRoot(f[i]);
        if (!root || isAppRoot(root) || root.querySelector('video')) root = f[i];
        kill(root, 'scam frame ' + (f[i].src || '').slice(0, 80));
        return;
      }
    }
  });

  // Yellow key: show what is on screen (photo it and send it to fix ad rules).
  function describe(el) {
    if (!el || el.nodeType !== 1) return '';
    var cs = getComputedStyle(el), r = el.getBoundingClientRect();
    var d = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
      (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
    d += ' [' + cs.position + ' z' + cs.zIndex + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ']';
    if (el.shadowRoot) d += ' SHADOW';
    var src = el.getAttribute('src') || el.getAttribute('href');
    if (src) d += ' ' + src.slice(0, 90);
    return d;
  }
  function inspect() {
    var box = document.getElementById('cos-inspect');
    if (box) { box.remove(); return; }
    var lines = ['v' + COS_VERSION + '  ' + location.href.slice(0, 80)];
    try {
      var prev = JSON.parse(localStorage.getItem('cosLogPrev') || '[]');
      lines.push('--- LAST SESSION LOG (before this start):');
      prev.slice(-22).forEach(function (l) { lines.push(l); });
    } catch (e) {}
    lines.push('--- at centre:');
    var stack = document.elementsFromPoint(innerWidth / 2, innerHeight / 2).slice(0, 6);
    stack.forEach(function (el) {
      lines.push(describe(el));
      var fr = floatingRoot(el);
      if (fr && fr !== el) lines.push('   floating root: ' + describe(fr));
    });
    lines.push('--- iframes:');
    var f = document.getElementsByTagName('iframe');
    for (var i = 0; i < f.length && i < 8; i++) lines.push(describe(f[i]));
    lines.push('--- body children:');
    var kids = document.body.children;
    for (var j = 0; j < kids.length && j < 10; j++) lines.push(describe(kids[j]));
    box = document.createElement('pre');
    box.id = 'cos-inspect';
    box.style.cssText = 'position:fixed;left:20px;top:20px;right:20px;z-index:2147483647;margin:0;' +
      'background:rgba(0,0,0,.92);color:#0f0;font:18px/1.35 monospace;padding:16px;white-space:pre-wrap;pointer-events:none';
    box.textContent = lines.join('\n') + '\n(Yellow = close)';
    document.body.appendChild(box);
  }

  function killAtCenter() {
    var el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    var fr = el && floatingRoot(el);
    if (fr && kill(fr, 'red key')) toast('Overlay removed');
    else toast('Nothing to remove');
  }

  /* ===================== 2. REMOTE NAVIGATION ===================== */
  var K = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
    PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412, RED: 403, GREEN: 404, YELLOW: 405
  };
  var SELECTOR = 'a[href],button,input:not([type=hidden]),select,textarea,video,' +
    '[role=button],[role=link],[role=tab],[role=menuitem],[role=option],' +
    '[role=switch],[role=checkbox],[tabindex]:not([tabindex="-1"]),[onclick]';
  var hasCheckVis = typeof Element.prototype.checkVisibility === 'function';
  var current = null;

  var toastEl, toastTimer;
  function toast(msg) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'cos-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.display = 'none'; }, 1400);
  }

  // Cheap visibility test: rect first, then one native check.
  function shown(el, r) {
    if (el.disabled) return false;
    if (r.width < 4 || r.height < 4) return false;
    if (hasCheckVis) return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    var s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  }

  // Not covered by something else (only used on the final pick).
  function onTop(el, r) {
    if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return true;
    var t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !t || t === el || el.contains(t) || t.contains(el);
  }

  // Collect items near the screen only (fast on long pages).
  function items() {
    var all = document.querySelectorAll(SELECTOR), out = [];
    var minY = -innerHeight * 1.5, maxY = innerHeight * 2.5;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.tagName !== 'INPUT' && el.tagName !== 'VIDEO') {
        var p = el.parentElement && el.parentElement.closest(SELECTOR);
        if (p && p !== document.body) continue; // keep outer card only
      }
      var r = el.getBoundingClientRect();
      if (r.bottom < minY || r.top > maxY) continue;
      if (!shown(el, r)) continue;
      out.push({ el: el, r: r });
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
    if (r.top < 90 || r.bottom > innerHeight - 90 || r.left < 0 || r.right > innerWidth) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'auto' });
    }
  }

  function valid(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 3 && r.height > 3;
  }

  function firstItem() {
    var list = items(), best = null, bs = Infinity;
    for (var i = 0; i < list.length; i++) {
      var r = list[i].r;
      if (r.top < 0 || r.top > innerHeight) continue;
      var s = r.top * 2 + r.left;
      if (s < bs && onTop(list[i].el, r)) { bs = s; best = list[i].el; }
    }
    return best || (list[0] && list[0].el) || null;
  }

  function move(dir) {
    if (!valid(current)) { setFocus(firstItem()); return; }
    var f = current.getBoundingClientRect();
    var fx = f.left + f.width / 2, fy = f.top + f.height / 2;
    var list = items(), scored = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i].el, r = list[i].r;
      if (el === current || current.contains(el) || el.contains(current)) continue;
      var main, cross, ov;
      if (dir === K.RIGHT) { if (r.left < f.right - 4) continue; main = r.left - f.right; cross = Math.abs(r.top + r.height / 2 - fy); ov = r.top < f.bottom && r.bottom > f.top; }
      else if (dir === K.LEFT) { if (r.right > f.left + 4) continue; main = f.left - r.right; cross = Math.abs(r.top + r.height / 2 - fy); ov = r.top < f.bottom && r.bottom > f.top; }
      else if (dir === K.DOWN) { if (r.top < f.bottom - 4) continue; main = r.top - f.bottom; cross = Math.abs(r.left + r.width / 2 - fx); ov = r.left < f.right && r.right > f.left; }
      else { if (r.bottom > f.top + 4) continue; main = f.top - r.bottom; cross = Math.abs(r.left + r.width / 2 - fx); ov = r.left < f.right && r.right > f.left; }
      scored.push({ el: el, r: r, s: Math.max(main, 0) + cross * (ov ? 0.5 : 3) });
    }
    scored.sort(function (a, b) { return a.s - b.s; });
    for (var j = 0; j < scored.length && j < 6; j++) {
      if (onTop(scored[j].el, scored[j].r)) { setFocus(scored[j].el); return; }
    }
    // Nothing that way: scroll the page or the row.
    var step = (dir === K.UP || dir === K.LEFT) ? -1 : 1;
    if (dir === K.UP || dir === K.DOWN) window.scrollBy(0, step * innerHeight * 0.5);
    else {
      var row = scrollParentX(current);
      if (row) row.scrollLeft += step * row.clientWidth * 0.6;
    }
  }

  function scrollParentX(el) {
    for (var p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p.scrollWidth > p.clientWidth + 8 && /(auto|scroll)/.test(getComputedStyle(p).overflowX)) return p;
    }
    return null;
  }

  /* ---------- video ---------- */
  function video() {
    var vs = document.getElementsByTagName('video'), best = null;
    for (var i = 0; i < vs.length; i++) {
      if (vs[i].offsetWidth && (!best || !vs[i].paused)) best = vs[i];
    }
    return best;
  }
  function playerActive() {
    var v = video();
    if (!v) return null;
    return (document.fullscreenElement || v.offsetWidth >= innerWidth * 0.8) ? v : null;
  }
  function seek(v, sec) {
    v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + sec));
    toast((sec > 0 ? '+' : '') + sec + 's');
  }
  function toggle(v) { if (v.paused) v.play(); else v.pause(); }

  /* ---------- back / exit ---------- */
  var lastBack = 0;
  function back() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    var atHome = location.pathname === '/' || location.pathname === '';
    if (!atHome && history.length > 1) { history.back(); return; }
    var now = Date.now();
    if (now - lastBack < 2000) {
      try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); }
    } else { lastBack = now; toast('Press Return again to exit'); }
  }

  /* ---------- keys ---------- */
  function stop(e) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }

  window.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (isText(document.activeElement)) {
      if (k === K.BACK || k === K.ESC) { document.activeElement.blur(); stop(e); }
      else if (k === K.UP || k === K.DOWN) { document.activeElement.blur(); move(k); stop(e); }
      return;
    }
    var v = playerActive();
    if (v) {
      if (k === K.LEFT) { seek(v, -10); stop(e); return; }
      if (k === K.RIGHT) { seek(v, 10); stop(e); return; }
      if (k === K.ENTER) { toggle(v); stop(e); return; }
    }
    var mv;
    switch (k) {
      case K.LEFT: case K.RIGHT: case K.UP: case K.DOWN:
        move(k); stop(e); return;
      case K.ENTER:
        if (valid(current)) {
          if (current.tagName === 'VIDEO') toggle(current);
          else { if (isText(current)) current.focus(); current.click(); }
        } else setFocus(firstItem());
        stop(e); return;
      case K.BACK: back(); stop(e); return;
      case K.RED: killAtCenter(); stop(e); return;
      case K.YELLOW: inspect(); stop(e); return;
      case K.GREEN:
        try { if (AD_OFF) localStorage.removeItem('cosAdOff'); else localStorage.setItem('cosAdOff', '1'); } catch (x) {}
        toast(AD_OFF ? 'Ad blocker ON — reloading' : 'Ad blocker OFF — reloading');
        setTimeout(function () { location.reload(); }, 700); stop(e); return;
      case K.PLAYPAUSE: if ((mv = video())) toggle(mv); stop(e); return;
      case K.PLAY: if ((mv = video())) mv.play(); stop(e); return;
      case K.PAUSE: case K.STOP: if ((mv = video())) mv.pause(); stop(e); return;
      case K.FF: if ((mv = video())) seek(mv, 30); stop(e); return;
      case K.RW: if ((mv = video())) seek(mv, -30); stop(e); return;
    }
  }, true);

  /* ---------- start + keep focus valid in the SPA ---------- */
  function start() {
    if (!document.getElementById('cos-style')) addCSS();
    sweep();
    var lastUrl = location.href, timer = 0;
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var a = muts[i].addedNodes;
        for (var j = 0; j < a.length; j++) {
          var n = a[j];
          if (!AD_OFF && n.nodeType === 1 && (n.tagName === 'IFRAME' || n.tagName === 'SCRIPT') && isAd(n.src)) n.remove();
        }
      }
      if (timer) return;
      timer = setTimeout(function () {
        timer = 0;
        killOverlays();
        if (location.href !== lastUrl) { lastUrl = location.href; setFocus(firstItem()); }
        else if (!valid(current)) setFocus(firstItem());
      }, 350);
    }).observe(document.body, { childList: true, subtree: true });
    killOverlays();
    setInterval(killOverlays, 2000); // catches ads that only change styles/attributes
    setTimeout(function () { setFocus(firstItem()); toast(AD_OFF ? 'Navigation on — ad blocker OFF (Green = on)' : 'Remote navigation on'); }, 600);
  }
  if (document.body && document.readyState !== 'loading') start();
  else document.addEventListener('DOMContentLoaded', start);
})();


/* ---------- self-update (runs once per page) ---------- */
(function () {
  'use strict';
  if (COS_ROLE !== 'main' || window.__cosUpd) return;
  window.__cosUpd = true;
  var RAW = 'https://raw.githubusercontent.com/fodedoumbouya/cinemaos-tv-mod/master/';
  var newer = window.__cosNewer;
  function running() {
    try { var c = JSON.parse(localStorage.getItem('cosCore') || 'null');
      if (c && newer(c.v, COS_VERSION) && localStorage.getItem('cosEvalBlocked') !== c.v) return c.v; } catch (e) {}
    return COS_VERSION;
  }
  function busy() { // never reload while a video plays
    var v = document.getElementsByTagName('video');
    for (var i = 0; i < v.length; i++) if (!v[i].paused) return true;
    return /\/(watch|play|player)/i.test(location.pathname);
  }
  function check() {
    fetch(RAW + 'package.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (pkg) {
        var cur = running();
        if (!newer(pkg.version, cur)) return;
        return fetch(RAW + 'dist/userScript.js?t=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { return r.text(); })
          .then(function (code) {
            if (code.indexOf("COS_VERSION = '" + pkg.version + "'") === -1) return; // half-published
            localStorage.setItem('cosCore', JSON.stringify({ v: pkg.version, code: code }));
            if (localStorage.getItem('cosReloadedFor') === pkg.version) return;
            localStorage.setItem('cosReloadedFor', pkg.version);
            (function wait() {
              if (busy()) return setTimeout(wait, 30000);
              location.reload();
            })();
          });
      })
      .catch(function () {});
  }
  setTimeout(check, 5000);
})();


/* ---------- inside iframes: find scam ads and ask the page to remove them ---------- */
(function () {
  'use strict';
  if (COS_ROLE !== 'frame' || window.__cosFrame) return;
  window.__cosFrame = true;
  try { if (localStorage.getItem('cosAdOff') === '1') return; } catch (e) {}
  var RE = /scan the qr|qr[- ]?code with|not a robot|click allow|press allow|tap allow|i am 18|skip ad/i;
  var n = 0;
  var t = setInterval(function () {
    if (++n > 60) clearInterval(t);
    var b = document.body;
    if (!b || !RE.test(b.innerText || '')) return;
    clearInterval(t);
    try { parent.postMessage({ cosKill: true }, '*'); } catch (e) {}
    try { top.postMessage({ cosKill: true }, '*'); } catch (e) {}
    document.documentElement.style.cssText = 'display:none!important';
  }, 500);
})();
