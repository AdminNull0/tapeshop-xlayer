import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  auditDeWebHtml,
  compileDeWebShop,
  DEWEB_MAX_SINGLE_FILE_BYTES,
  okbToWeiString,
} from "../src/index.ts";

const VALID_CONFIG = {
  slug: "pixel-vault",
  title: "Pixel Vault Merch & Keys",
  tagline: "Zero-server digital drops on X Layer DeWEB",
  merchantAddress: "0x1111111111111111111111111111111111111111",
  checkoutContract: "0x2222222222222222222222222222222222222222",
  chainId: 1952,
  shopId: 1,
  products: [
    {
      sku: "KEY-01",
      title: "DeWEB Builder Starter Pack",
      description: "Encrypted archive + source license",
      priceOkb: "0.025",
      deliveryNote: "On-chain receipt unlock",
    },
    {
      sku: "PASS-02",
      title: "Founders Guild Pass",
      description: "Priority access inside TapeTape Plaza",
      priceOkb: "0.1",
      deliveryNote: "Instant NFT & receipt proof",
    },
  ],
};

test("compileDeWebShop emits compliant single-file HTML matching node crypto SHA-256", async () => {
  const bundle = await compileDeWebShop(VALID_CONFIG);
  assert.equal(bundle.audit.compliant, true);
  assert.deepEqual(bundle.audit.violations, []);
  assert.ok(bundle.byteSize > 1500 && bundle.byteSize < 12000);

  const expectedSha = crypto
    .createHash("sha256")
    .update(Buffer.from(bundle.html, "utf8"))
    .digest("hex");
  assert.equal(bundle.sha256, expectedSha);
  assert.doesNotMatch(bundle.html, /https?:\/\//i);
  assert.match(bundle.html, /0x9979c009/);
});

test("compileDeWebShop escapes HTML/XSS payloads in shop title and product fields", async () => {
  const bundle = await compileDeWebShop({
    ...VALID_CONFIG,
    title: 'Shop <script>alert("xss")</script>',
    products: [
      {
        sku: "XSS-1",
        title: '<img src=x onerror="steal()">',
        description: "Safe & sound \"quoted\"",
        priceOkb: "0.01",
        deliveryNote: "Receipt",
      },
    ],
  });

  assert.equal(bundle.audit.compliant, true);
  assert.doesNotMatch(bundle.html, /<script>alert/);
  assert.doesNotMatch(bundle.html, /<img src=x/);
  assert.match(bundle.html, /&lt;script&gt;alert/);
});

test("auditDeWebHtml rejects external CDN scripts, oversized payloads, eval, and BOM", async () => {
  const external = await auditDeWebHtml(
    '<html><head><script src="https://cdn.example.com/a.js"></script></head></html>'
  );
  assert.equal(external.compliant, false);
  assert.ok(external.violations.some((v) => v.startsWith("zero-offchain:")));

  const evalHtml = await auditDeWebHtml("<script>eval('1+1')</script>");
  assert.equal(evalHtml.compliant, false);
  assert.ok(evalHtml.violations.some((v) => v.startsWith("no-dynamic-eval:")));

  const oversized = await auditDeWebHtml("a".repeat(DEWEB_MAX_SINGLE_FILE_BYTES + 1));
  assert.equal(oversized.compliant, false);
  assert.ok(oversized.violations.some((v) => v.startsWith("size-cap:")));

  const withBom = await auditDeWebHtml("\uFEFF<html><body>hi</body></html>");
  assert.equal(withBom.compliant, false);
  assert.ok(withBom.violations.some((v) => v.startsWith("utf8-no-bom:")));
});

test("okbToWeiString converts exact decimals without floating point error", () => {
  assert.equal(okbToWeiString("0.025"), "25000000000000000");
  assert.equal(okbToWeiString("1.5"), "1500000000000000000");
  assert.throws(() => okbToWeiString("0"));
  assert.throws(() => okbToWeiString("-1"));
});

test("compileDeWebShop rejects invalid slugs, addresses, or empty product arrays", async () => {
  await assert.rejects(() =>
    compileDeWebShop({ ...VALID_CONFIG, slug: "INVALID SLUG!" })
  );
  await assert.rejects(() =>
    compileDeWebShop({ ...VALID_CONFIG, merchantAddress: "0x1234" })
  );
  await assert.rejects(() =>
    compileDeWebShop({ ...VALID_CONFIG, products: [] })
  );
});
