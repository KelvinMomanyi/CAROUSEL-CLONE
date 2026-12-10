(function () {
  if (window.Shopify && window.Shopify.designMode) return;
  if (window.__carouselAnalytics) return;

  var queue = [];
  var timer = null;
  var seen = new WeakSet();
  var observer = null;
  var endpoint = '/apps/carousel/analytics';
  var flushDelay = 15000;
  var consentRevision = 0;

  function analyticsAllowed() {
    return window.Shopify?.customerPrivacy?.analyticsProcessingAllowed?.() === true;
  }

  function discardPending() {
    window.clearTimeout(timer);
    timer = null;
    queue.length = 0;
  }

  function rootFor(el) {
    return el && el.closest ? el.closest('[data-carousel-root]') : null;
  }

  function placement(root) {
    var block = root.dataset.carouselBlockId;
    return { blockName: root.dataset.carouselLayout, placementId: block ? `${window.Shopify?.theme?.id || 'theme'}:${block}` : '' };
  }

  function eventId() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return null; // Older browsers still work; the server supplies their IDs.
  }

  function schedule() {
    if (timer === null) timer = window.setTimeout(flush, flushDelay);
  }

  function track(type, data) {
    if (!analyticsAllowed()) return;
    queue.push({
      id: eventId(), type: type,
      surface: window.Shopify?.theme?.role === 'main' && !window.Shopify?.previewMode &&
        !new URLSearchParams(window.location.search || '').has('preview_theme_id') ? 'live' : 'preview',
      blockName: (data.blockName || 'unknown').slice(0, 64),
      placementId: (data.placementId || '').slice(0, 180),
      productId: (data.productId || '').slice(0, 128),
      variantId: (data.variantId || '').slice(0, 128),
      pageUrl: window.location.pathname.slice(0, 512)
    });
    if (queue.length >= 50) flush();
    else schedule();
  }

  function deliver(batch, exiting, retried, revision) {
    if (revision !== consentRevision || !analyticsAllowed()) return;
    var body = JSON.stringify({ events: batch });
    try {
      if (exiting && navigator.sendBeacon &&
          navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }))) return;
      window.fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: body, keepalive: true
      }).then(function (response) {
        if (!response.ok && (response.status === 429 || response.status >= 500)) {
          throw new Error('Analytics temporarily unavailable');
        }
      }).catch(function () {
        // Stable IDs make one retry safe, without double-counting or retry storms.
        if (!exiting && !retried && batch.every(function (event) { return event.id; })) {
          window.setTimeout(function () { deliver(batch, false, true, revision); }, 5000);
        }
      });
    } catch (e) {
      // Analytics must never interrupt storefront interactions.
    }
  }

  function flush(exiting) {
    if (!analyticsAllowed()) {
      discardPending();
      return;
    }
    window.clearTimeout(timer);
    timer = null;
    while (queue.length) deliver(queue.splice(0, 50), exiting === true, false, consentRevision);
  }

  function observe(scope) {
    if (!observer || !scope || !analyticsAllowed()) return;
    var roots = [];
    if (scope.matches && scope.matches('[data-carousel-root]')) roots.push(scope);
    if (scope.querySelectorAll) scope.querySelectorAll('[data-carousel-root]').forEach(function (root) {
      roots.push(root);
    });
    roots.forEach(function (root) { if (!seen.has(root)) observer.observe(root); });
  }

  if (window.IntersectionObserver) {
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!analyticsAllowed() || !entry.isIntersecting || seen.has(entry.target)) return;
        seen.add(entry.target);
        track('impression', placement(entry.target));
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.3 });
  }

  document.addEventListener('click', function (event) {
    var target = event.target && event.target.closest
      ? event.target.closest('a[data-product-id],a[data-product-url],a[href*="/products/"]') : null;
    var root = rootFor(target);
    if (target && root) track('click', {
      ...placement(root), productId: target.closest('[data-product-id]')?.dataset.productId || ''
    });
  }, true);
  document.addEventListener('carousel:cart-added', function (event) {
    var root = rootFor(event.target);
    if (!root) return;
    track('cart_added', { ...placement(root), ...event.detail });
  }, true);
  document.addEventListener('shopify:section:load', function (event) { observe(event.target); });
  document.addEventListener('carousel:content-ready', function (event) { observe(event.target); });
  document.addEventListener('visitorConsentCollected', function () {
    if (analyticsAllowed()) {
      observe(document);
    } else {
      consentRevision++;
      discardPending();
      observer?.disconnect();
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(true);
  });
  window.addEventListener('pagehide', function () { flush(true); });
  window.__carouselAnalytics = { track: track, flush: flush, observe: observe };
  function initialize() {
    if (window.Shopify?.customerPrivacy) {
      observe(document);
    } else {
      window.Shopify?.loadFeatures?.([{ name: 'consent-tracking-api', version: '1.0' }], function (error) {
        if (!error) observe(document);
      });
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else initialize();
})();
