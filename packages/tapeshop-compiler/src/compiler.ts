import { auditDeWebHtml } from "./auditor.ts";
import type { CompiledShopBundle, ShopConfig } from "./types.ts";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const DECIMAL_RE = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;

/** Escape text for safe HTML element content and quoted attributes. */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Convert decimal OKB string (up to 18 decimals) into wei string without floating-point loss. */
export function okbToWeiString(amount: string): string {
  const trimmed = amount.trim();
  if (!DECIMAL_RE.test(trimmed)) {
    throw new Error(`Invalid OKB amount "${amount}"`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  const padded = (frac + "0".repeat(18)).slice(0, 18);
  const wei = BigInt(whole) * 10n ** 18n + BigInt(padded);
  if (wei <= 0n) {
    throw new Error("Product price must be greater than 0 OKB");
  }
  return wei.toString();
}

function validateConfig(config: ShopConfig): void {
  if (!SLUG_RE.test(config.slug)) {
    throw new Error("Slug must be 2–32 lowercase alphanumeric/hyphen characters");
  }
  if (!config.title.trim() || config.title.trim().length > 64) {
    throw new Error("Shop title must be 1–64 characters");
  }
  if (!ADDRESS_RE.test(config.merchantAddress)) {
    throw new Error("Merchant address must be a valid 0x EVM address");
  }
  if (!ADDRESS_RE.test(config.checkoutContract)) {
    throw new Error("Checkout contract must be a valid 0x EVM address");
  }
  if (!Number.isInteger(config.chainId) || config.chainId <= 0) {
    throw new Error("Chain ID must be a positive integer");
  }
  if (!config.products.length || config.products.length > 6) {
    throw new Error("Shop must contain between 1 and 6 products");
  }
  for (const p of config.products) {
    if (!p.sku.trim() || !p.title.trim()) {
      throw new Error("Every product requires a non-empty SKU and title");
    }
    okbToWeiString(p.priceOkb);
  }
}

/**
 * Compile a zero-server, TapeKit-compliant single-file HTML storefront for X Layer DeWEB
 * and TapeTape Plaza WebViews. Supports native `window.tape` (TapeHost) & `window.ethereum`
 * checkout against `TapeShopCheckout.buyItem(uint256,uint256)`.
 */
export async function compileDeWebShop(
  config: ShopConfig
): Promise<CompiledShopBundle> {
  validateConfig(config);

  const shopId = Number.isInteger(config.shopId) && (config.shopId ?? 0) > 0 ? config.shopId! : 1;
  const alias = config.tapeAlias?.trim() || `${config.slug}.tape`;
  const titleEsc = escapeHtml(config.title.trim());
  const taglineEsc = escapeHtml(config.tagline.trim() || "Serverless On-Chain Storefront");
  const aliasEsc = escapeHtml(alias);
  const merchantEsc = escapeHtml(config.merchantAddress);
  const checkoutEsc = escapeHtml(config.checkoutContract);
  const chainHex = `0x${config.chainId.toString(16)}`;

  const productCards = config.products
    .map((prod, idx) => {
      const itemId = idx + 1;
      const priceWei = okbToWeiString(prod.priceOkb);
      const priceHex = `0x${BigInt(priceWei).toString(16)}`;
      return `<article class="card">
  <div class="card-head">
    <span class="sku">${escapeHtml(prod.sku.trim())}</span>
    <span class="price">${escapeHtml(prod.priceOkb.trim())} OKB</span>
  </div>
  <h2>${escapeHtml(prod.title.trim())}</h2>
  <p class="desc">${escapeHtml(prod.description.trim())}</p>
  <p class="delivery">Delivery: ${escapeHtml(prod.deliveryNote.trim() || "Instant on-chain receipt")}</p>
  <button type="button" class="buy-btn" data-item="${itemId}" data-price="${priceHex}" data-label="${escapeHtml(prod.title.trim())}">Buy with OKB</button>
</article>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titleEsc} — X Layer DeWEB Shop</title>
<style>
:root{color-scheme:dark;--bg:oklch(0.14 0.01 255);--panel:oklch(0.18 0.012 255);--border:oklch(0.29 0.015 255);--fg:oklch(0.95 0.008 90);--muted:oklch(0.72 0.015 255);--accent:oklch(0.75 0.16 58);--accent-ink:oklch(0.14 0.02 58);--ok:oklch(0.74 0.15 155)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;line-height:1.5;padding-block:1.5rem;padding-inline:1rem}
.wrap{max-inline-size:48rem;margin-inline:auto}
.hero{background:var(--panel);border:1px solid var(--border);border-radius:14px;padding-block:1.25rem;padding-inline:1.25rem;margin-block-end:1rem}
.badge-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-block-end:.6rem;font-size:.75rem;color:var(--muted)}
.pill{border:1px solid var(--border);border-radius:999px;padding-block:.15rem;padding-inline:.6rem;font-variant-numeric:tabular-nums}
h1{margin:0;font-size:1.35rem;letter-spacing:-.02em}
.sub{margin-block:.35rem 0;color:var(--muted);font-size:.9rem}
.meta{font-family:ui-monospace,monospace;font-size:.75rem;color:var(--muted);word-break:break-all;margin-block-start:.5rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(14.5rem,1fr));gap:.85rem}
.card{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding-block:1rem;padding-inline:1rem;display:flex;flex-direction:column;gap:.5rem}
.card-head{display:flex;justify-content:space-between;align-items:center;gap:.5rem}
.sku{font-family:ui-monospace,monospace;font-size:.72rem;color:var(--muted)}
.price{font-variant-numeric:tabular-nums;font-weight:700;color:var(--accent);font-size:.95rem}
h2{margin:0;font-size:1.02rem}
.desc{margin:0;color:var(--muted);font-size:.86rem;flex:1}
.delivery{margin:0;font-size:.76rem;color:var(--ok)}
.buy-btn{min-block-size:2.75rem;border:0;border-radius:8px;background:var(--accent);color:var(--accent-ink);font-weight:700;cursor:pointer;padding-inline:1rem;transition:transform .12s ease,opacity .12s ease}
.buy-btn:hover{opacity:.92}
.buy-btn:active{transform:scale(.98)}
.buy-btn:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.status{margin-block-start:1rem;padding-block:.75rem;padding-inline:1rem;border-radius:10px;border:1px solid var(--border);background:var(--panel);font-family:ui-monospace,monospace;font-size:.8rem;min-block-size:2.75rem;word-break:break-all}
</style>
</head>
<body>
<main class="wrap">
  <header class="hero">
    <div class="badge-row">
      <svg width="20" height="20" viewBox="0 0 32 32" role="img" aria-label="TapeShop">
        <title>TapeShop</title>
        <rect x="2" y="2" width="28" height="28" rx="6" fill="none" stroke="currentColor" stroke-width="2.5"/>
        <path d="M9 12h14l-1.5 11h-11z" fill="currentColor"/>
      </svg>
      <span class="pill">${aliasEsc}</span>
      <span class="pill">Chain ${config.chainId}</span>
      <span class="pill">0% Server · 1.5% Protocol Fee</span>
    </div>
    <h1>${titleEsc}</h1>
    <p class="sub">${taglineEsc}</p>
    <p class="meta">Merchant: ${merchantEsc} · Checkout: ${checkoutEsc}</p>
  </header>
  <section class="grid" aria-label="Products">
${productCards}
  </section>
  <div id="status" class="status" role="status" aria-live="polite">Ready — connect TapeHost or OKX Wallet on X Layer (${config.chainId}) to purchase.</div>
</main>
<script>
(function(){
  var CONTRACT="${checkoutEsc}";
  var SHOP_ID=${shopId};
  var CHAIN="${chainHex}";
  var statusEl=document.getElementById("status");
  function setStatus(msg){if(statusEl){statusEl.textContent=msg;}}
  function pad64(n){return BigInt(n).toString(16).padStart(64,"0");}
  function encodeBuyItem(sId,iId){return "0x9979c009"+pad64(sId)+pad64(iId);}
  async function buy(itemId,priceHex,label){
    var provider=(window.tape&&window.tape.ethereum)||window.ethereum;
    if(!provider){setStatus("No wallet detected. Open inside TapeTape Plaza or OKX Wallet.");return;}
    try{
      setStatus("Requesting wallet signature for "+label+"...");
      var accts=await provider.request({method:"eth_requestAccounts"});
      var chainId=await provider.request({method:"eth_chainId"});
      if(String(chainId).toLowerCase()!==CHAIN){
        await provider.request({method:"wallet_switchEthereumChain",params:[{chainId:CHAIN}]});
      }
      var tx=await provider.request({
        method:"eth_sendTransaction",
        params:[{from:accts[0],to:CONTRACT,value:priceHex,data:encodeBuyItem(SHOP_ID,itemId)}]
      });
      setStatus("Submitted on X Layer! Tx: "+tx);
    }catch(err){
      setStatus("Cancelled or reverted: "+(err&&err.message?err.message:String(err)));
    }
  }
  var btns=document.querySelectorAll(".buy-btn");
  for(var i=0;i<btns.length;i++){
    btns[i].addEventListener("click",function(e){
      var b=e.currentTarget;
      buy(b.getAttribute("data-item"),b.getAttribute("data-price"),b.getAttribute("data-label"));
    });
  }
})();
</script>
</body>
</html>`;

  const audit = await auditDeWebHtml(html);
  const manifestJson = JSON.stringify(
    {
      schema: "tapeshop.deweb/v1",
      slug: config.slug,
      alias,
      chainId: config.chainId,
      shopId,
      merchantAddress: config.merchantAddress,
      checkoutContract: config.checkoutContract,
      entry: "index.html",
      sha256: audit.sha256,
      byteSize: audit.byteSize,
      items: config.products.map((p, idx) => ({
        itemId: idx + 1,
        sku: p.sku,
        title: p.title,
        priceOkb: p.priceOkb,
        priceWei: okbToWeiString(p.priceOkb),
      })),
    },
    null,
    2
  );

  return {
    html,
    sha256: audit.sha256,
    byteSize: audit.byteSize,
    audit,
    manifestJson,
  };
}
