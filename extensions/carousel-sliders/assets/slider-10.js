(function () {
  const selector = '.slider-10-root';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function init(root) {
    if (!root || root.dataset.slider10Ready === 'true') return;
    const slide = root.querySelector('#slide-' + CSS.escape(root.dataset.blockId || ''));
    const next = root.querySelector('#next-' + CSS.escape(root.dataset.blockId || ''));
    const previous = root.querySelector('#prev-' + CSS.escape(root.dataset.blockId || ''));
    if (!slide || !next || !previous) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let autoplayTimer;
    let hovering = false;
    let editorSelected = false;

    function stopAutoplay() { window.clearTimeout(autoplayTimer); }
    function queueAutoplay() {
      stopAutoplay();
      if (hovering || editorSelected || root.contains(document.activeElement) || document.hidden || reduceMotion.matches || slide.children.length < 2 || !root.isConnected) return;
      autoplayTimer = window.setTimeout(function () { next.click(); }, 5000);
    }
    function move(direction) {
      const items = slide.querySelectorAll('.item');
      if (items.length < 2) return;
      if (direction > 0) slide.appendChild(items[0]);
      else slide.prepend(items[items.length - 1]);
      queueAutoplay();
    }

    next.addEventListener('click', function () { move(1); }, { signal });
    previous.addEventListener('click', function () { move(-1); }, { signal });
    root.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-url]');
      if (button && root.contains(button)) window.location.assign(button.dataset.url);
    }, { signal });
    root.addEventListener('mouseenter', function () { hovering = true; queueAutoplay(); }, { signal });
    root.addEventListener('mouseleave', function () { hovering = false; queueAutoplay(); }, { signal });
    root.addEventListener('focusin', queueAutoplay, { signal });
    root.addEventListener('focusout', function (event) {
      if (!root.contains(event.relatedTarget)) {
        window.requestAnimationFrame(function () {
          if (!signal.aborted) queueAutoplay();
        });
      }
    }, { signal });
    document.addEventListener('visibilitychange', queueAutoplay, { signal });
    reduceMotion.addEventListener('change', queueAutoplay, { signal });

    next.hidden = slide.children.length < 2;
    previous.hidden = slide.children.length < 2;
    root.__carouselPause = function () { editorSelected = true; queueAutoplay(); };
    root.__carouselResume = function () { editorSelected = false; queueAutoplay(); };
    root.__carouselRefresh = queueAutoplay;
    root.__carouselDestroy = function () {
      stopAutoplay();
      controller.abort();
      delete root.dataset.slider10Ready;
      delete root.__carouselPause;
      delete root.__carouselResume;
      delete root.__carouselRefresh;
      delete root.__carouselDestroy;
    };
    root.dataset.slider10Ready = 'true';
    queueAutoplay();
  }

  function roots(scope) { const result = []; if (scope?.matches?.(selector)) result.push(scope); scope?.querySelectorAll?.(selector).forEach(function (root) { result.push(root); }); return result; }
  function initAll(scope) { roots(scope || document).forEach(init); }
  function destroyAll(scope) { roots(scope).forEach(function (root) { root.__carouselDestroy?.(); }); }
  function call(event, method) { event.target?.closest?.(selector)?.[method]?.(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { initAll(document); }, { once: true }); else initAll(document);
  document.addEventListener('shopify:section:load', function (event) { initAll(event.target); });
  document.addEventListener('shopify:section:unload', function (event) { destroyAll(event.target); });
  document.addEventListener('shopify:section:reorder', function (event) { roots(event.target).forEach(function (root) { root.__carouselRefresh?.(); }); });
  document.addEventListener('shopify:block:select', function (event) { call(event, '__carouselPause'); });
  document.addEventListener('shopify:block:deselect', function (event) { call(event, '__carouselResume'); });
})();

