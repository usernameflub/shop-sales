// Shop Sales — content script, runs on every page whose URL contains /products/.
// Checks whether the page is a Shopify product page and hands its product ID to the background worker.

(() => {
  let lastHref = null;

  async function findProduct() {
    if (location.hostname === 'shop.com') {
      const m = location.pathname.match(/^\/products\/(\d+)/);
      return m ? { id: m[1] } : null;
    }
    const m = location.pathname.match(/^(.*?\/products\/[^/?#]+)/);
    if (!m) return null;
    // Every Shopify storefront answers /products/<handle>.js with the product as JSON.
    try {
      const r = await fetch(m[1] + '.js', { headers: { Accept: 'application/json' } });
      if (!r.ok) return null;
      const p = await r.json();
      if (!p || !p.id || !Array.isArray(p.variants)) return null;
      return { id: String(p.id) };
    } catch (e) {
      return null; // not a Shopify store
    }
  }

  async function check() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    const product = await findProduct();
    chrome.runtime.sendMessage(product ? { type: 'product', product } : { type: 'none' }).catch(() => {});
  }

  check();
  // stores that switch products without a full page load
  setInterval(check, 1500);
})();
