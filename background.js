// Shop Sales — background service worker.
// Receives the product found in a tab, reads its page on shop.com, and puts the sales tier on the icon.

const CACHE_MS = 6 * 60 * 60 * 1000; // Shop is read at most once every 6 hours per product

// ---------- reading Shop ----------

function decode(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function parseShopHtml(html) {
  const sold = html.match(/approximateQuantitySoldLast30Days\\*"\s*,\s*(\d+)/);
  const pill = html.match(/data-testid="product-demand-pill"[^>]*>\s*<p[^>]*>([^<]+)</);
  const title = html.match(/<title>([^<]*)<\/title>/);
  return {
    sold: sold ? Number(sold[1]) : null,
    pill: pill ? decode(pill[1].trim()) : null,
    pageTitle: title ? decode(title[1]) : null,
  };
}

function looksBlocked(status, parsed) {
  return status === 403 || status === 429 || /problème|problem/i.test(parsed.pageTitle || '');
}

async function fetchShop(id, allowTab) {
  const url = `https://shop.com/products/${id}`;
  const r = await fetch(url, { credentials: 'include' });
  const html = await r.text();
  const parsed = parseShopHtml(html);
  if (r.status === 404) return { notOnShop: true, url };
  if (looksBlocked(r.status, parsed)) {
    // Automatic checks never open a tab: only a click on the icon may.
    return allowTab ? readShopInBackgroundTab(url) : { blocked: true, url };
  }
  return { ...parsed, url: r.url || url };
}

// Fallback: Shop asked for a check. Load the page in a background tab, read it, close it.
async function readShopInBackgroundTab(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await waitForLoad(tab.id, 20000);
    for (let i = 0; i < 10; i++) {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => ({ html: document.documentElement.outerHTML, url: location.href }),
      });
      const parsed = parseShopHtml(result.html);
      if (parsed.sold !== null || parsed.pill || /- Shop$/.test(parsed.pageTitle || '')) {
        return { ...parsed, url: result.url };
      }
      await new Promise((res) => setTimeout(res, 800));
    }
    return { blocked: true, url };
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

function waitForLoad(tabId, timeout) {
  return new Promise((resolve) => {
    const done = () => { chrome.tabs.onUpdated.removeListener(listener); clearTimeout(timer); resolve(); };
    const listener = (id, info) => { if (id === tabId && info.status === 'complete') done(); };
    const timer = setTimeout(done, timeout);
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// ---------- cache and history ----------

async function getHistory(id) {
  const key = `p:${id}`;
  return (await chrome.storage.local.get(key))[key] || [];
}

// One reading per product per day, to see the tier move over time.
async function saveReading(id, sold) {
  const key = `p:${id}`;
  const today = new Date().toISOString().slice(0, 10);
  const list = (await getHistory(id)).filter((r) => r.date !== today);
  list.push({ date: today, sold });
  list.sort((a, b) => b.date.localeCompare(a.date));
  await chrome.storage.local.set({ [key]: list.slice(0, 60) });
}

async function lookup(id, { allowTab = false, force = false } = {}) {
  const key = `c:${id}`;
  const cached = (await chrome.storage.local.get(key))[key];
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  const data = await fetchShop(id, allowTab);
  if (!data.blocked) {
    await chrome.storage.local.set({ [key]: { at: Date.now(), data } });
    if (!data.notOnShop) await saveReading(id, data.sold);
  }
  return data;
}

// ---------- icon badge ----------

function badgeText(data) {
  if (!data || data.notOnShop) return '';
  if (data.blocked) return '?';
  if (data.sold === null) return '–';
  if (data.sold >= 1000) return `${Math.floor(data.sold / 1000)}K+`;
  return `${data.sold}+`;
}

async function setBadge(tabId, data) {
  const text = badgeText(data);
  try {
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: data && data.sold !== null && !data.blocked ? '#111111' : '#9a9a9a' });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
    await chrome.action.setTitle({
      tabId,
      title: data && data.sold !== null && !data.blocked
        ? chrome.i18n.getMessage('badgeTitle', [text])
        : chrome.i18n.getMessage('extName'),
    });
  } catch (e) { /* tab closed in the meantime */ }
}

// ---------- messages ----------

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'product' && sender.tab) {
    const tabId = sender.tab.id;
    lookup(msg.product.id)
      .then((data) => setBadge(tabId, data))
      .catch(() => setBadge(tabId, null));
    return false;
  }
  if (msg.type === 'none' && sender.tab) {
    setBadge(sender.tab.id, null);
    return false;
  }
  if (msg.type === 'lookup') {
    // asked by the popup after a click: the background-tab fallback is allowed
    (async () => {
      try {
        const data = await lookup(msg.id, { allowTab: true, force: msg.force });
        if (msg.tabId) await setBadge(msg.tabId, data);
        const today = new Date().toISOString().slice(0, 10);
        const previous = (await getHistory(msg.id)).filter((r) => r.date !== today);
        reply({ data, previous });
      } catch (e) {
        reply({ error: true });
      }
    })();
    return true;
  }
});

// New page in the tab: clear the previous page's badge.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading' && info.url) setBadge(tabId, null);
});
