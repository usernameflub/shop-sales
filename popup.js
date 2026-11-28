// Shop Sales — the popup opened by clicking the toolbar icon.
// The tier is already on the icon; the popup shows the details, past readings and a link to Shop.
// Shop itself is read by the background worker (background.js).

const $ = (id) => document.getElementById(id);
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs);

document.documentElement.lang = chrome.i18n.getUILanguage();
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);

function showStatus(text) {
  $('status').textContent = text;
  $('status').hidden = false;
  $('result').hidden = true;
}

// Runs inside the tab's page: finds the Shopify product being shown.
async function readShopifyProduct() {
  const shop = (window.Shopify && window.Shopify.shop) || null;
  const meta = window.ShopifyAnalytics && window.ShopifyAnalytics.meta && window.ShopifyAnalytics.meta.product;
  const match = location.pathname.match(/^(.*?\/products\/[^/?#]+)/);
  let id = meta && meta.id ? String(meta.id) : null;
  let title = null;
  if (match) {
    try {
      const r = await fetch(match[1] + '.js', { headers: { Accept: 'application/json' } });
      if (r.ok) {
        const p = await r.json();
        id = String(p.id);
        title = p.title;
      }
    } catch (e) { /* keep what we have */ }
  }
  return { shop, id, title, onProduct: Boolean(match), host: location.hostname };
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(chrome.i18n.getUILanguage());
}

function render(product, data, previous) {
  $('status').hidden = true;
  $('result').hidden = false;

  const pageTitle = data.pageTitle || '';
  const shopName = product.title && pageTitle.includes(product.title)
    ? pageTitle.replace(product.title, '').replace(/\s*-\s*Shop$/, '').trim()
    : (product.shop || product.host || '');
  $('shop').textContent = shopName;
  $('title').textContent = product.title || pageTitle.replace(/\s*-\s*Shop$/, '');

  if (data.sold !== null) {
    $('sold').textContent = `${data.sold}+`;
    $('soldLabel').textContent = t('soldLast30');
  } else {
    $('sold').textContent = '—';
    $('soldLabel').textContent = t('noFigure');
  }
  $('pill').hidden = !data.pill;
  $('pill').textContent = data.pill ? t('onShop', data.pill) : '';

  $('open').onclick = () => chrome.tabs.create({ url: data.url });

  if (previous.length) {
    $('history').hidden = false;
    $('historyList').innerHTML = '';
    for (const r of previous.slice(0, 6)) {
      const li = document.createElement('li');
      li.innerHTML = `<span>${formatDate(r.date)}</span><span>${r.sold === null ? '—' : r.sold + '+'}</span>`;
      $('historyList').appendChild(li);
    }
  }
}

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) return showStatus(t('openProductPage'));

  let product;
  const onShopCom = tab.url.match(/^https:\/\/shop\.com\/products\/(\d+)/);
  if (onShopCom) {
    product = { id: onShopCom[1], title: null, shop: null, host: 'shop.com' };
  } else {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: readShopifyProduct,
      });
      product = result;
    } catch (e) {
      return showStatus(t('cannotRead'));
    }
    if (!product.id) {
      return showStatus(product.onProduct || product.shop
        ? t('shopifyNoProduct')
        : t('notShopifyProduct'));
    }
  }

  showStatus(t('readingShop'));
  const res = await chrome.runtime.sendMessage({ type: 'lookup', id: product.id, tabId: tab.id });
  if (!res || res.error) return showStatus(t('shopNoAnswer'));
  const { data, previous } = res;

  if (data.notOnShop) return showStatus(t('notOnShop'));
  if (data.blocked) {
    showStatus(t('shopCheck'));
    const b = document.createElement('button');
    b.textContent = t('openOnShop');
    b.onclick = () => chrome.tabs.create({ url: data.url });
    $('app').appendChild(b);
    return;
  }
  render(product, data, previous);
}

main();
