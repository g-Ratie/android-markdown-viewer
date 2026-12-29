/**
 * WebView の中で動く表示用スクリプト。
 *
 * Hermes では関数の toString() でソースを取れないため、文字列として持つ。
 * ネイティブ側とは次のメッセージでやり取りする。
 *
 * WebView -> アプリ:
 *   { type: 'ready', total }
 *   { type: 'page', page, total }
 *   { type: 'progress', page, ratio }
 *   { type: 'tap' }
 *   { type: 'link', href }
 *   { type: 'image', src }   読めなかった画像。アプリ側で読めれば setImage で返す
 *
 * アプリ -> WebView (injectJavaScript):
 *   window.__reader.goTo(page)
 *   window.__reader.next() / prev()
 *   window.__reader.apply(viewConfig)
 *   window.__reader.setImage(src, dataUrl)
 */
export const READER_RUNTIME = String.raw`
(function () {
  'use strict';
  var init = window.__READER_INIT__ || { view: null, page: 0, ratio: 0 };
  var html = document.documentElement;
  var root = document.scrollingElement || html;
  var pages = Array.prototype.slice.call(document.querySelectorAll('.page'));
  var total = pages.length;
  var current = -1;
  var scrollTimer = null;
  var restoring = false;
  var moved = false;

  function post(message) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }
  }

  function maxScroll() {
    return Math.max(0, root.scrollHeight - root.clientHeight);
  }

  function getRatio() {
    var max = maxScroll();
    if (max <= 0) return 0;
    return Math.min(1, Math.max(0, root.scrollTop / max));
  }

  function setRatio(ratio) {
    var r = Math.min(1, Math.max(0, ratio || 0));
    root.scrollTop = r * maxScroll();
  }

  function reportProgress() {
    if (current < 0 || restoring) return;
    post({ type: 'progress', page: current, ratio: getRatio() });
  }

  function restore(ratio) {
    restoring = true;
    setRatio(ratio);
    requestAnimationFrame(function () {
      setRatio(ratio);
      requestAnimationFrame(function () {
        setRatio(ratio);
        restoring = false;
        reportProgress();
      });
    });
  }

  function show(index, ratio) {
    if (total === 0) return;
    var next = Math.min(total - 1, Math.max(0, index | 0));
    for (var i = 0; i < total; i++) {
      pages[i].classList.toggle('active', i === next);
    }
    current = next;
    post({ type: 'page', page: current, total: total });
    restore(ratio || 0);
  }

  function apply(view) {
    if (!view) return;
    var ratio = current >= 0 ? getRatio() : init.ratio;
    html.classList.toggle('gothic', view.font === 'gothic');
    html.classList.toggle('mincho', view.font !== 'gothic');
    var style = html.style;
    style.setProperty('--fs', view.size + 'px');
    if (view.lineHeight) style.setProperty('--lh', view.lineHeight);
    if (view.colors) {
      style.setProperty('--bg', view.colors.background);
      style.setProperty('--fg', view.colors.text);
      style.setProperty('--sub', view.colors.sub);
      style.setProperty('--accent', view.colors.accent);
    }
    if (current >= 0) restore(ratio);
  }

  window.addEventListener('scroll', function () {
    if (!restoring) moved = true;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(reportProgress, 180);
  }, { passive: true });

  window.addEventListener('resize', function () {
    if (current >= 0) restore(getRatio());
  });

  document.addEventListener('click', function (event) {
    var target = event.target;
    var nav = target && target.closest ? target.closest('[data-nav]') : null;
    if (nav) {
      event.preventDefault();
      if (nav.getAttribute('data-nav') === 'next') show(current + 1, 0);
      else show(current - 1, 1);
      return;
    }
    var link = target && target.closest ? target.closest('a') : null;
    if (link) {
      event.preventDefault();
      var jump = link.getAttribute('data-jump');
      if (jump) {
        show(Number(jump) - 1, 0);
        return;
      }
      var href = link.getAttribute('href');
      if (href && /^(https?:|mailto:)/i.test(href)) post({ type: 'link', href: href });
      return;
    }
    if (window.getSelection && String(window.getSelection()).length > 0) return;
    post({ type: 'tap' });
  });

  function requestImage(img) {
    var src = img.getAttribute('src');
    if (!src || src.indexOf('https:') !== 0) return;
    post({ type: 'image', src: src });
  }

  Array.prototype.forEach.call(document.images, function (img) {
    if (img.complete && img.naturalWidth === 0) requestImage(img);
    else img.addEventListener('error', function () { requestImage(img); }, { once: true });
  });

  window.__reader = {
    goTo: function (index) { show(index, 0); },
    next: function () { if (current < total - 1) show(current + 1, 0); },
    prev: function () { if (current > 0) show(current - 1, 0); },
    apply: apply,
    setImage: function (src, dataUrl) {
      Array.prototype.forEach.call(document.images, function (img) {
        if (img.getAttribute('src') === src) img.setAttribute('src', dataUrl);
      });
    },
    state: function () { return { page: current, total: total, ratio: getRatio() }; }
  };

  apply(init.view);
  post({ type: 'ready', total: total });
  show(init.page || 0, init.ratio || 0);
  if (document.fonts && document.fonts.ready) {
    var initialPage = current;
    document.fonts.ready.then(function () {
      if (!moved && current === initialPage) restore(init.ratio || 0);
    });
  }
})();
`;
