# Shop Sales — see Shop's sales figure on any Shopify product page

*[Version française](README.fr.md)*

A small Chrome extension. Open a product page on any Shopify store, and the extension's toolbar icon shows what the **Shop app** says about that product's sales over the last 30 days, for example **`100+`**. You don't need to look the product up on shop.com yourself.

It was made at [tern](https://in.tern.et), a small clothing brand, to keep an eye on how other independent brands' drops are doing. All the examples below use tern's own store.

---

## Why

Shop (shop.com, Shopify's shopping app) shows a demand pill on popular products: *"100+ bought last month"*. The figure is public, but you only see it on Shop. Getting it for a product you're looking at on a brand's own site takes several steps: copy the product name, search Shop, find the right store, open the product.

The extension does those steps for you, in the background, and puts the result on the icon.

## What the icon shows

| Badge | Meaning |
|---|---|
| **`10+`**, **`50+`**, **`100+`**, **`1K+`** (black) | Shop's tier for the last 30 days. `100+` means *at least* 100 sold. |
| **`–`** (grey) | The product is on Shop, but Shop shows no sales figure for it (too few sales, or a new product). |
| **`?`** (grey) | Shop asked for a verification. Click the icon: the popup reads Shop the long way. |
| *(nothing)* | This isn't a Shopify product page, or the product isn't on Shop. |

Clicking the icon opens a popup with the product, the tier, Shop's own wording, a button to open the product on Shop, and **your previous readings** of that product, one per day, so you can watch a tier move from `50+` to `100+` during a drop.

> **The figure is a tier, not a count.** Shop rounds down to a bucket (10, 50, 100, 1,000…). A product showing `100+` has sold at least 100, and possibly far more. The extension only reports what Shop says; it never estimates.

## Install

The extension isn't on the Chrome Web Store. Load it from this repository:

1. Download the code: **Code → Download ZIP**, and unzip it (or `git clone` the repo).
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the folder that contains `manifest.json`.
5. Pin the icon: click the puzzle piece in the toolbar, then the pin next to *Shop Sales*.

To update later, replace the folder's contents (or `git pull`) and click the reload arrow on the extension's card in `chrome://extensions`.

Optional: set a keyboard shortcut for the popup at `chrome://extensions/shortcuts`.

The interface follows Chrome's language: French if Chrome is in French, English otherwise.

## How it works, step by step

Here's the whole path, using tern's **R4 Messenger Bag Lilac** as the example.

```mermaid
sequenceDiagram
    participant Page as in.tern.et (product page)
    participant CS as content.js
    participant BG as background.js
    participant Shop as shop.com

    Page->>CS: URL contains /products/
    CS->>Page: GET /products/r4-messenger-bag-lilac.js
    Page-->>CS: { "id": 16060947464523, "variants": [...] }
    CS->>BG: product 16060947464523
    BG->>Shop: GET /products/16060947464523
    Shop-->>BG: product page HTML
    BG->>BG: read approximateQuantitySoldLast30Days
    BG->>BG: show the tier on the icon
```

### 1. Spot a Shopify product page

The content script (`content.js`) only runs on pages whose URL contains `/products/`. On tern's store:

```
https://in.tern.et/products/r4-messenger-bag-lilac
```

Every Shopify storefront answers the same URL with `.js` added, and returns the product as JSON:

```
https://in.tern.et/products/r4-messenger-bag-lilac.js
→ { "id": 16060947464523, "handle": "r4-messenger-bag-lilac", "title": "R4 MESSENGER BAG LILAC", "variants": [...] }
```

If that request returns JSON with an `id` and `variants`, the page is a Shopify product page. On any other site the request fails or returns HTML, and the script stops there. This works with language prefixes too (`/fr-fr/products/…`) and with collection URLs (`/collections/…/products/…`).

### 2. Find the product on Shop

The ID in a Shopify store is the same ID Shop uses. So no search is needed:

```
https://shop.com/products/16060947464523
→ redirects to https://shop.com/products/16060947464523/r4-messenger-bag-lilac
```

### 3. Read the figure

The background worker (`background.js`) fetches that Shop page and looks for two things in its HTML:

- **`approximateQuantitySoldLast30Days`**, in the data Shop embeds in the page. It looks like `"approximateQuantitySoldLast30Days",N`, where `N` is the tier (10, 50, 100…). That number becomes the badge (`N+`).
- **The demand pill**, `data-testid="product-demand-pill"`, for Shop's own wording (*"N+ bought last month"*, in Shop's language). It doesn't always come through in the first chunk of HTML, so the popup only shows it when it's there.

### 4. When Shop says no

Shop sometimes answers automated requests with a verification page (HTTP 429). In that case:

- the **automatic** check stops and shows **`?`** on the icon. It never opens a tab on its own;
- **clicking the icon** lets the popup load the Shop page in a background tab, read it once rendered, and close the tab.

### 5. Cache and history

- Each product is read **at most once every 6 hours**, however many times you open its page. This keeps the load on Shop minimal.
- Each successful reading is stored as one line per product per day, kept for 60 days, in Chrome's local extension storage. That's where the popup's *Previous readings* list comes from.

## Permissions and privacy

| Permission | Why |
|---|---|
| Content script on `https://*/*products/*` | To notice product pages without a click. It only asks the **current site** for its own product JSON. |
| `https://shop.com/*` | To read the product's Shop page. |
| `activeTab`, `scripting` | For the popup to read the product on the page you're on when you click. |
| `storage` | For the 6-hour cache and the reading history. |

- The only places the extension sends requests to are the **store you're visiting** and **shop.com**. No analytics, no server of its own, no third party.
- Requests to shop.com are the same ones your browser makes when you open the page yourself. They carry your normal shop.com cookies, like any page you visit.
- Nothing leaves your browser: the history stays in Chrome's local storage. Removing the extension deletes it.

When you install it, Chrome warns that the extension can "read and change data on all websites". That warning comes from the `/products/` content script, which needs to run on any store you might visit.

## Limits

- **Tiers only.** Shop gives a bucket, not a number.
- **Only products listed on Shop.** A store that doesn't sell through Shop, or a product hidden from it, shows nothing.
- **Shop's markup can change.** The figure comes from Shop's page, not from an official API. If Shop renames `approximateQuantitySoldLast30Days` or the pill's `data-testid`, update the two regular expressions in `parseShopHtml()` in `background.js`.
- **Headless stores** (Hydrogen and other custom storefronts) don't always answer `/products/<handle>.js`. On those, nothing shows up.
- **Chrome and Chromium browsers only** (Chrome, Arc, Brave, Edge). Manifest V3.

## Files

```
manifest.json        Extension manifest (Manifest V3)
background.js        Reads Shop, cache, history, icon badge
content.js           Spots Shopify product pages
popup.html/.css/.js  The window opened by clicking the icon
_locales/en, fr      Interface text, English and French
icons/               Toolbar icons
```

No build step, no dependencies. Edit a file, then click reload in `chrome://extensions`.

## Contributing

Issues and pull requests are welcome, especially:

- when Shop changes its page and the figure stops showing up (please include the product URL);
- translations: copy `_locales/en/messages.json` into a new folder named after the [language code](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales).

## Disclaimer

An independent project, not affiliated with, endorsed by or supported by Shopify. "Shopify" and "Shop" are trademarks of Shopify Inc. The extension reads public pages at a human pace (one Shop request per product per 6 hours at most). Use it with the same restraint.

## License

[MIT](LICENSE)
