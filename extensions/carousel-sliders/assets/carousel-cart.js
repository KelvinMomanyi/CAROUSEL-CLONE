import { addProduct } from './product-slideshow-cart.js';

document.addEventListener('submit', async event => {
  const form = event.target;
  if (event.defaultPrevented || !form.matches?.('[data-carousel-cart-form]')) return;
  const root = form.closest('[data-carousel-root]');
  const button = event.submitter || form.querySelector('button[type="submit"]');
  if (!root || !button) return;
  event.preventDefault();
  if (button.disabled) return;
  const data = new FormData(form);
  if (!data.get('id')) return;
  button.disabled = true;
  await addProduct(root, form, button, data);
});
