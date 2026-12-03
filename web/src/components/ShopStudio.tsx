import { useEffect, useState } from "react";
import {
  compileDeWebShop,
  type CompiledShopBundle,
  type ShopProduct,
} from "@tapeshop/compiler";
import {
  CheckCircle2,
  Download,
  Monitor,
  Plus,
  ShieldAlert,
  Smartphone,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { parseEther, toHex, type Address } from "viem";
import {
  CHECKOUT_ABI,
  makeWalletClient,
  SITE_STORE_ABI,
  testnetClient,
  type TestnetDeployment,
} from "../lib/xlayer.ts";

interface ShopStudioProps {
  walletAddress: Address | null;
  deployment: TestnetDeployment | null;
  onPublished: () => void;
}

const DEFAULT_PRODUCTS: ShopProduct[] = [
  {
    sku: "TAP-KIT-01",
    title: "DeWEB Builder Starter Pack",
    description: "Self-contained HTML blueprint + SHA-256 verification kit",
    priceOkb: "0.005",
    deliveryNote: "Unlocked via on-chain receipt hash",
  },
  {
    sku: "GUILD-PASS",
    title: "TapeTape Plaza Creator Pass",
    description: "Lifetime membership inside merchant encrypted group",
    priceOkb: "0.02",
    deliveryNote: "Instant wallet-signed access proof",
  },
];

export function ShopStudio({
  walletAddress,
  deployment,
  onPublished,
}: ShopStudioProps) {
  const [slug, setSlug] = useState("neon-atelier");
  const [title, setTitle] = useState("Neon Atelier Digital Drops");
  const [tagline, setTagline] = useState(
    "Serverless mini-shop compiled for TapeTape Plaza & X Layer DeWEB"
  );
  const [products, setProducts] = useState<ShopProduct[]>(DEFAULT_PRODUCTS);
  const [viewportMode, setViewportMode] = useState<"mobile" | "desktop">("mobile");
  const [bundle, setBundle] = useState<CompiledShopBundle | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [txBusy, setTxBusy] = useState(false);
  const [txStatus, setTxStatus] = useState<string | null>(null);

  const merchantAddr =
    walletAddress ??
    deployment?.deployer ??
    "0x1111111111111111111111111111111111111111";
  const checkoutAddr =
    deployment?.contracts.TapeShopCheckout.address ??
    "0x2222222222222222222222222222222222222222";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await compileDeWebShop({
          slug,
          title,
          tagline,
          merchantAddress: merchantAddr,
          checkoutContract: checkoutAddr,
          chainId: 1952,
          shopId: 1,
          tapeAlias: `${slug}.tape`,
          products,
        });
        if (!cancelled) {
          setBundle(res);
          setCompileError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setBundle(null);
          setCompileError(err instanceof Error ? err.message : "Compile error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, title, tagline, products, merchantAddr, checkoutAddr]);

  function updateProduct(idx: number, patch: Partial<ShopProduct>) {
    setProducts((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  function addProduct() {
    if (products.length >= 6) return;
    setProducts((prev) => [
      ...prev,
      {
        sku: `ITEM-0${prev.length + 1}`,
        title: `Digital Drop #${prev.length + 1}`,
        description: "Delivered directly with X Layer receipt proof",
        priceOkb: "0.01",
        deliveryNote: "Instant on-chain unlock",
      },
    ]);
  }

  function removeProduct(idx: number) {
    if (products.length <= 1) return;
    setProducts((prev) => prev.filter((_, i) => i !== idx));
  }

  function downloadBundle() {
    if (!bundle) return;
    const blob = new Blob([bundle.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-deweb.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function publishToXLayerTestnet() {
    if (!bundle) return;
    if (!walletAddress) {
      setTxStatus("Connect an EVM wallet first (top-end button) to publish on X Layer 1952.");
      return;
    }
    if (!deployment) {
      setTxStatus("Deploy contracts to X Layer Testnet (1952) first via contracts/scripts/deploy-testnet.mjs.");
      return;
    }

    setTxBusy(true);
    setTxStatus("Step 1/3: Publishing single-file DeWEB HTML to TapeDeWebSiteStore…");
    try {
      const wc = makeWalletClient(walletAddress);
      const storeAddr = deployment.contracts.TapeDeWebSiteStore.address;
      const chkAddr = deployment.contracts.TapeShopCheckout.address;

      const bytes = new TextEncoder().encode(bundle.html);
      const hexContent = toHex(bytes);
      const fileTx = await wc.writeContract({
        address: storeAddr,
        abi: SITE_STORE_ABI,
        functionName: "setFile",
        args: ["index.html", "text/html; charset=utf-8", hexContent, `0x${bundle.sha256}`],
      });
      await testnetClient.waitForTransactionReceipt({ hash: fileTx });

      setTxStatus("Step 2/3: Registering storefront in TapeShopCheckout…");
      const uniqueSlug = `${slug}-${Date.now().toString().slice(-3)}`.slice(0, 32);
      const regTx = await wc.writeContract({
        address: chkAddr,
        abi: CHECKOUT_ABI,
        functionName: "registerShop",
        args: [uniqueSlug, title.trim(), `${uniqueSlug}.tape`, walletAddress],
      });
      await testnetClient.waitForTransactionReceipt({ hash: regTx });

      const nextId = await testnetClient.readContract({
        address: chkAddr,
        abi: CHECKOUT_ABI,
        functionName: "nextShopId",
      });
      const newShopId = nextId - 1n;

      setTxStatus(`Step 3/3: Adding ${products[0].sku} to Shop #${newShopId.toString()}…`);
      const itemTx = await wc.writeContract({
        address: chkAddr,
        abi: CHECKOUT_ABI,
        functionName: "addItem",
        args: [
          newShopId,
          products[0].sku.trim(),
          products[0].title.trim(),
          parseEther(products[0].priceOkb.trim()),
          `0x${bundle.sha256}`,
          0,
        ],
      });
      await testnetClient.waitForTransactionReceipt({ hash: itemTx });

      setTxStatus(
        `Published Shop #${newShopId.toString()} (${uniqueSlug}.tape) on X Layer 1952! File tx: ${fileTx}`
      );
      onPublished();
    } catch (err) {
      setTxStatus(
        `Publish failed: ${err instanceof Error ? err.message : "Transaction rejected"}`
      );
    } finally {
      setTxBusy(false);
    }
  }

  return (
    <section id="studio" className="grid gap-5 lg:grid-cols-12">
      <div className="panel-surface p-5 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
              1 · DeWEB Shop Compiler
            </p>
            <h2 className="text-lg font-semibold">Build Zero-Server Mini-Shop</h2>
          </div>
          <span className="tabular-mono rounded border px-2 py-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            1.5% Protocol Fee
          </span>
        </div>

        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>DeWEB Slug</span>
              <input
                className="field-input tabular-mono"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="neon-atelier"
              />
            </label>
            <label className="grid gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Store Title</span>
              <input
                className="field-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Store Title"
              />
            </label>
          </div>

          <label className="grid gap-1 text-xs">
            <span style={{ color: "var(--text-secondary)" }}>Tagline</span>
            <input
              className="field-input"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </label>

          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              Catalog Items ({products.length}/6)
            </span>
            <button
              type="button"
              onClick={addProduct}
              disabled={products.length >= 6}
              className="btn-secondary min-h-9 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </button>
          </div>

          <div className="grid gap-3">
            {products.map((prod, idx) => (
              <div key={idx} className="card-surface grid gap-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-mono text-xs" style={{ color: "var(--accent-primary)" }}>
                    Item #{idx + 1}
                  </span>
                  {products.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeProduct(idx)}
                      aria-label={`Remove item ${idx + 1}`}
                      className="btn-secondary min-h-7 min-w-7 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    className="field-input tabular-mono text-xs"
                    value={prod.sku}
                    onChange={(e) => updateProduct(idx, { sku: e.target.value })}
                    placeholder="SKU"
                    aria-label={`Item ${idx + 1} SKU`}
                  />
                  <input
                    className="field-input tabular-mono text-xs"
                    value={prod.priceOkb}
                    onChange={(e) => updateProduct(idx, { priceOkb: e.target.value })}
                    placeholder="0.01"
                    aria-label={`Item ${idx + 1} Price OKB`}
                  />
                </div>
                <input
                  className="field-input text-xs"
                  value={prod.title}
                  onChange={(e) => updateProduct(idx, { title: e.target.value })}
                  placeholder="Product name"
                  aria-label={`Item ${idx + 1} Title`}
                />
                <input
                  className="field-input text-xs"
                  value={prod.description}
                  onChange={(e) => updateProduct(idx, { description: e.target.value })}
                  placeholder="Short description"
                  aria-label={`Item ${idx + 1} Description`}
                />
              </div>
            ))}
          </div>

          {compileError && (
            <div
              role="alert"
              className="rounded-lg border p-3 text-xs"
              style={{
                backgroundColor: "var(--surface-danger-tint)",
                color: "var(--text-danger)",
                borderColor: "var(--text-danger)",
              }}
            >
              {compileError}
            </div>
          )}

          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadBundle}
              disabled={!bundle}
              className="btn-secondary flex-1"
            >
              <Download className="h-4 w-4" />
              Export DeWEB HTML
            </button>
            <button
              type="button"
              onClick={publishToXLayerTestnet}
              disabled={!bundle || txBusy}
              className="btn-primary flex-1"
            >
              <UploadCloud className="h-4 w-4" />
              {txBusy ? "Publishing…" : "Publish on X Layer 1952"}
            </button>
          </div>

          {txStatus && (
            <p
              className="tabular-mono rounded-lg border p-3 text-xs break-all"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {txStatus}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:col-span-7">
        <div className="panel-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
                2 · Sandboxed TapeTape Plaza Preview
              </p>
              <h2 className="text-lg font-semibold">
                {slug}.tape · {bundle ? `${bundle.byteSize.toLocaleString()} B` : "—"}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewportMode("mobile")}
                className={viewportMode === "mobile" ? "btn-primary min-h-9 px-3 text-xs" : "btn-secondary min-h-9 px-3 text-xs"}
              >
                <Smartphone className="h-3.5 w-3.5" />
                TapeTape Mobile
              </button>
              <button
                type="button"
                onClick={() => setViewportMode("desktop")}
                className={viewportMode === "desktop" ? "btn-primary min-h-9 px-3 text-xs" : "btn-secondary min-h-9 px-3 text-xs"}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
            </div>
          </div>

          <div
            className="flex justify-center rounded-xl border p-3"
            style={{ backgroundColor: "var(--surface-canvas)", borderColor: "var(--border-subtle)" }}
          >
            {bundle ? (
              <iframe
                title="Compiled DeWEB Mini-Shop Preview"
                sandbox="allow-scripts"
                srcDoc={bundle.html}
                className="rounded-lg border transition-opacity duration-150"
                style={{
                  inlineSize: viewportMode === "mobile" ? "23.5rem" : "100%",
                  blockSize: "27rem",
                  borderColor: "var(--border-subtle)",
                }}
              />
            ) : (
              <div className="flex h-64 items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
                Fix input validation errors above to preview compiled bundle.
              </div>
            )}
          </div>
        </div>

        <div className="panel-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              TapeKit SPEC Appendix A · Byte-Level Compliance Audit
            </h3>
            {bundle && (
              <span
                className="tabular-mono inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: bundle.audit.compliant ? "var(--surface-ok-tint)" : "var(--surface-danger-tint)",
                  color: bundle.audit.compliant ? "var(--text-ok)" : "var(--text-danger)",
                }}
              >
                {bundle.audit.compliant ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {bundle.audit.compliant ? "COMPLIANT · 0 EXTERNAL REQS" : "VIOLATION"}
              </span>
            )}
          </div>

          {bundle && (
            <div className="grid gap-2">
              <div className="card-surface flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <span style={{ color: "var(--text-secondary)" }}>On-Chain SHA-256 Digest</span>
                <code className="tabular-mono break-all" style={{ color: "var(--accent-primary)" }}>
                  0x{bundle.sha256}
                </code>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {bundle.audit.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="card-surface flex items-start gap-2 p-2.5 text-xs"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: chk.passed ? "var(--text-ok)" : "var(--text-danger)" }}
                    />
                    <div>
                      <p className="font-medium">{chk.label}</p>
                      <p style={{ color: "var(--text-secondary)" }}>{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
