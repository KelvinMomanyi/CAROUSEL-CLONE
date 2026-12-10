function cartSections() {
  // Dawn exposes its cart sections on the active drawer or notification.
  const drawer = document.querySelector('cart-drawer, cart-notification');
  const dawn = typeof drawer?.getSectionsToRender === 'function' ? drawer : null;
  const badge = document.getElementById('cart-icon-bubble');
  // Horizon themes such as Tinker identify their cart sections on each component.
  const horizon = Boolean(document.querySelector('cart-icon'));
  const ids = new Set(dawn?.getSectionsToRender().map(section => section.id));
  if (badge) ids.add('cart-icon-bubble');
  if (horizon) {
    for (const component of document.querySelectorAll('cart-items-component[data-section-id]')) {
      if (component.dataset.sectionId) ids.add(component.dataset.sectionId);
    }
  }
  return { dawn, badge, horizon, ids: [...ids].slice(0, 5) };
}

async function updateThemeCart(theme, product, root, button, source) {
  const { dawn, badge, horizon, ids } = theme;
  let updated = false;
  if (dawn && ids.every(id => product.sections?.[id])) {
    dawn.setActiveElement?.(button);
    dawn.renderContents(product);
    updated = true;
  } else if (badge && product.sections?.['cart-icon-bubble']) {
    const html = new DOMParser().parseFromString(product.sections['cart-icon-bubble'], 'text/html');
    const content = html.querySelector('.shopify-section');
    if (content) {
      badge.innerHTML = content.innerHTML;
      updated = true;
    }
  }

  if (horizon) {
    const response = await fetch(`${root}cart.js`);
    if (!response.ok) throw new Error('Unable to refresh the cart.');
    const cart = await response.json();
    source.dispatchEvent(new CustomEvent('cart:update', {
      bubbles: true,
      detail: {
        resource: cart,
        sourceId: source.id,
        data: { source: 'carousel-product-slideshow', itemCount: cart.item_count, sections: product.sections },
      },
    }));
    updated = true;
  }
  return updated;
}

export async function addProduct(slideshow, form, button, body) {
  const root = window.Shopify?.routes?.root || '/';
  const label = form.querySelector('[data-button-label]');
  let message = form.querySelector('[data-product-message]') || form.closest('[data-slide]')?.querySelector('[data-product-message]');
  const selectedVariant = form.elements.namedItem('id');
  const variantId = body.get('id');
  const settings = slideshow.dataset;
  const errorLabel = settings.errorLabel || 'Unable to add this item.';
  const setMessage = text => {
    if (!message) {
      message = document.createElement('small');
      message.setAttribute('role', 'status');
      form.append(message);
    }
    message.textContent = text;
  };
  const theme = cartSections();
  if (theme.ids.length) {
    body.set('sections', theme.ids.join(','));
    body.set('sections_url', window.location.pathname);
  }

  button.setAttribute('aria-busy', 'true');
  if (label) label.textContent = settings.addingLabel || 'Adding…';
  let added = false;
  try {
    const response = await fetch(`${root}cart/add.js`, {
      method: 'POST', headers: { Accept: 'application/json' }, body,
    });
    const product = await response.json();
    if (!response.ok) {
      setMessage(product.description || product.message || errorLabel);
      return;
    }
    added = true;
    form.dispatchEvent(new CustomEvent('carousel:cart-added', { bubbles: true, detail: {
      productId: String(product.product_id || ''), variantId: String(product.variant_id || variantId || ''),
    } }));
    if (label) label.textContent = settings.addedLabel || 'Added';
    setMessage(settings.addedLabel || 'Added to cart');
    const updated = await updateThemeCart(theme, product, root, button, slideshow);
    slideshow.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true, detail: { product } }));
    if (!updated) window.location.assign(`${root}cart`);
  } catch {
    if (added) window.location.assign(`${root}cart`);
    else setMessage(errorLabel);
  } finally {
    button.removeAttribute('aria-busy');
    const reset = () => {
      if (selectedVariant?.tagName !== 'SELECT' && selectedVariant?.value !== variantId) return;
      button.disabled = false;
      if (label) label.textContent = button.dataset.defaultLabel || label.textContent;
    };
    if (added) window.setTimeout(reset, 1600);
    else reset();
  }
}
