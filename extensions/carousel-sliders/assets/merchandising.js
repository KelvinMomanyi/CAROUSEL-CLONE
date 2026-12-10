(() => {
  const relatedTag = 'carousel-related';
  if (customElements.get(relatedTag)) return;

  customElements.define(relatedTag, class extends HTMLElement {
    connectedCallback() {
      if (!this.dataset.url || this.controller) return;
      this.controller = new AbortController();
      const { signal } = this.controller;
      fetch(this.dataset.url, { signal })
        .then(response => response.ok ? response.text() : '')
        .then(html => {
          if (signal.aborted || !html) return;
          const document = new DOMParser().parseFromString(html, 'text/html');
          const section = document.getElementById(this.id)?.querySelector('[data-carousel-root]');
          if (!section) return;
          this.replaceChildren(section);
          section.dispatchEvent(new CustomEvent('carousel:content-ready', { bubbles: true }));
        }).catch(() => {});
    }

    disconnectedCallback() {
      this.controller?.abort();
      this.controller = null;
    }
  });

})();
