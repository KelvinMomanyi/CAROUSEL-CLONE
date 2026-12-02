export function startAutoplay(slideshow, delay, signal) {
  const options = { signal };
  const toggle = slideshow.querySelector('[data-autoplay-toggle]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let hovered = window.matchMedia('(hover: hover)').matches && slideshow.matches(':hover');
  let visible = !window.IntersectionObserver;
  let paused = false;
  let timer;
  let observer;

  function schedule() {
    clearTimeout(timer);
    if (signal.aborted) return;
    if (toggle) {
      toggle.hidden = reducedMotion.matches;
      toggle.setAttribute('aria-pressed', String(!paused));
    }
    if (paused || hovered || !visible || reducedMotion.matches || document.hidden ||
        slideshow.contains(document.activeElement)) return;
    timer = setTimeout(() => slideshow.step(1), delay);
  }

  if (window.IntersectionObserver) {
    observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(slideshow.section);
  }
  slideshow.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    schedule();
  }, options);
  slideshow.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    schedule();
  }, options);
  slideshow.addEventListener('focusin', schedule, options);
  slideshow.addEventListener('focusout', () => queueMicrotask(schedule), options);
  document.addEventListener('visibilitychange', schedule, options);
  reducedMotion.addEventListener('change', schedule, options);
  toggle?.addEventListener('click', () => {
    paused = !paused;
    schedule();
  }, options);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    observer?.disconnect();
  }, { once: true });

  schedule();
  return schedule;
}
