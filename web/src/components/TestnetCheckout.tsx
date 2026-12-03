import { useCallback, useEffect, useState } from "react";
import { formatEther, type Address } from "viem";
import { ExternalLink, Receipt, RefreshCw, ShoppingBag, Wallet } from "lucide-react";
import {
  CHECKOUT_ABI,
  makeWalletClient,
  SITE_STORE_ABI,
  testnetClient,
  type TestnetDeployment,
} from "../lib/xlayer.ts";

interface OnChainShop {
  id: bigint;
  merchant: Address;
  siteContainer: Address;
  slug: string;
  title: string;
  tapeAlias: string;
  active: boolean;
  totalSalesCount: bigint;
  totalVolumeWei: bigint;
  items: Array<{
    id: bigint;
    sku: string;
    title: string;
    priceWei: bigint;
    stock: number;
    sold: number;
    active: boolean;
  }>;
}

interface OnChainReceipt {
  id: bigint;
  shopId: bigint;
  itemId: bigint;
  paidWei: bigint;
  protocolFeeWei: bigint;
  merchantNetWei: bigint;
  fulfillmentHash: string;
}

interface TestnetCheckoutProps {
  walletAddress: Address | null;
  deployment: TestnetDeployment | null;
  refreshTrigger: number;
}

export function TestnetCheckout({
  walletAddress,
  deployment,
  refreshTrigger,
}: TestnetCheckoutProps) {
  const [shops, setShops] = useState<OnChainShop[]>([]);
  const [receipts, setReceipts] = useState<OnChainReceipt[]>([]);
  const [merchantPendingWei, setMerchantPendingWei] = useState<bigint>(0n);
  const [containerCount, setContainerCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [txMsg, setTxMsg] = useState<string | null>(null);
  const [buyingKey, setBuyingKey] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    if (!deployment) return;
    setLoading(true);
    try {
      const chkAddr = deployment.contracts.TapeShopCheckout.address;
      const storeAddr = deployment.contracts.TapeDeWebSiteStore.address;

      const [rawShops, cCount] = await Promise.all([
        testnetClient.readContract({
          address: chkAddr,
          abi: CHECKOUT_ABI,
          functionName: "getShops",
          args: [0n, 20n],
        }),
        testnetClient.readContract({
          address: storeAddr,
          abi: SITE_STORE_ABI,
          functionName: "containerCount",
        }),
      ]);

      setContainerCount(Number(cCount));

      const hydrated = await Promise.all(
        rawShops.map(async (s) => {
          const items = await testnetClient.readContract({
            address: chkAddr,
            abi: CHECKOUT_ABI,
            functionName: "getShopItems",
            args: [s.id, 0n, 20n],
          });
          return {
            ...s,
            items: items.map((it) => ({
              id: it.id,
              sku: it.sku,
              title: it.title,
              priceWei: it.priceWei,
              stock: Number(it.stock),
              sold: Number(it.sold),
              active: it.active,
            })),
          };
        })
      );
      setShops(hydrated);

      if (walletAddress) {
        const [rec, bal] = await Promise.all([
          testnetClient.readContract({
            address: chkAddr,
            abi: CHECKOUT_ABI,
            functionName: "getBuyerReceipts",
            args: [walletAddress, 0n, 20n],
          }),
          testnetClient.readContract({
            address: chkAddr,
            abi: CHECKOUT_ABI,
            functionName: "merchantBalances",
            args: [walletAddress],
          }),
        ]);
        setReceipts([...rec]);
        setMerchantPendingWei(bal);
      }
    } catch (err) {
      setTxMsg(err instanceof Error ? err.message : "Failed to load X Layer 1952 state");
    } finally {
      setLoading(false);
    }
  }, [deployment, walletAddress]);

  useEffect(() => {
    loadState();
  }, [loadState, refreshTrigger]);

  async function handleBuy(shopId: bigint, itemId: bigint, priceWei: bigint) {
    if (!walletAddress || !deployment) {
      setTxMsg("Connect an EVM wallet on X Layer Testnet (1952) to execute purchase.");
      return;
    }
    const key = `${shopId}-${itemId}`;
    setBuyingKey(key);
    setTxMsg(null);
    try {
      const wc = makeWalletClient(walletAddress);
      const hash = await wc.writeContract({
        address: deployment.contracts.TapeShopCheckout.address,
        abi: CHECKOUT_ABI,
        functionName: "buyItem",
        args: [shopId, itemId],
        value: priceWei,
      });
      await testnetClient.waitForTransactionReceipt({ hash });
      setTxMsg(`Purchased! On-chain OKB receipt recorded. Tx: ${hash}`);
      await loadState();
    } catch (err) {
      setTxMsg(err instanceof Error ? err.message : "Purchase reverted or cancelled");
    } finally {
      setBuyingKey(null);
    }
  }

  async function handleWithdraw() {
    if (!walletAddress || !deployment) return;
    setTxMsg(null);
    try {
      const wc = makeWalletClient(walletAddress);
      const hash = await wc.writeContract({
        address: deployment.contracts.TapeShopCheckout.address,
        abi: CHECKOUT_ABI,
        functionName: "withdrawEarnings",
      });
      await testnetClient.waitForTransactionReceipt({ hash });
      setTxMsg(`Withdrew earnings to ${walletAddress}. Tx: ${hash}`);
      await loadState();
    } catch (err) {
      setTxMsg(err instanceof Error ? err.message : "Withdraw failed");
    }
  }

  return (
    <section id="checkout" className="panel-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
            X Layer Testnet · Chain 1952
          </p>
          <h2 className="text-lg font-semibold">Live Storefront Directory &amp; Pull-Payment Checkout</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {deployment && (
            <span className="tabular-mono rounded border px-2.5 py-1 text-xs" style={{ color: "var(--text-secondary)" }}>
              DeWEB Containers: {containerCount} · Shops: {shops.length}
            </span>
          )}
          <button
            type="button"
            onClick={loadState}
            disabled={loading || !deployment}
            className="btn-secondary min-h-9 px-3 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Chain 1952
          </button>
        </div>
      </div>

      {!deployment ? (
        <div className="card-surface p-5 text-sm">
          <p className="font-medium">Awaiting X Layer Testnet (`1952`) Contract Deployment</p>
          <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            Contracts are compiled and verified locally (`Hardhat` test suite passing). Once the Testnet
            deployer receives free faucet OKB and runs <code>npm run deploy:testnet &amp;&amp; npm run prove:testnet</code>,
            live shops, receipts, and on-chain DeWEB bundles appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
            <div className="tabular-mono grid gap-0.5">
              <span>TapeDeWebSiteStore: {deployment.contracts.TapeDeWebSiteStore.address}</span>
              <span>TapeShopCheckout: {deployment.contracts.TapeShopCheckout.address}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {walletAddress && merchantPendingWei > 0n && (
                <button type="button" onClick={handleWithdraw} className="btn-primary min-h-9 px-3 text-xs">
                  <Wallet className="h-3.5 w-3.5" />
                  Withdraw {formatEther(merchantPendingWei)} OKB
                </button>
              )}
              <a
                href={`${deployment.explorerUrl}/address/${deployment.contracts.TapeShopCheckout.address}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary min-h-9 px-3 text-xs"
              >
                OKLink Explorer
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {txMsg && (
            <p className="tabular-mono rounded-lg border p-3 text-xs break-all" style={{ color: "var(--text-secondary)" }}>
              {txMsg}
            </p>
          )}

          {shops.length === 0 ? (
            <div className="card-surface p-4 text-xs" style={{ color: "var(--text-secondary)" }}>
              No storefronts registered on this deployment yet. Use the DeWEB Shop Compiler above to publish the first store.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {shops.map((shop) => (
                <div key={shop.id.toString()} className="card-surface grid gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="tabular-mono text-xs" style={{ color: "var(--accent-primary)" }}>
                        #{shop.id.toString()} · {shop.tapeAlias}
                      </p>
                      <h3 className="text-base font-semibold">{shop.title}</h3>
                    </div>
                    <span className="tabular-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                      {shop.totalSalesCount.toString()} sales · {formatEther(shop.totalVolumeWei)} OKB
                    </span>
                  </div>

                  <div className="grid gap-2">
                    {shop.items.map((item) => {
                      const key = `${shop.id}-${item.id}`;
                      return (
                        <div
                          key={item.id.toString()}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                          style={{
                            backgroundColor: "var(--surface-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div>
                            <p className="font-medium">
                              {item.title}{" "}
                              <span className="tabular-mono" style={{ color: "var(--text-secondary)" }}>
                                ({item.sku})
                              </span>
                            </p>
                            <p className="tabular-mono" style={{ color: "var(--accent-primary)" }}>
                              {formatEther(item.priceWei)} OKB ·{" "}
                              {item.stock === 0 ? "Unlimited" : `${item.sold}/${item.stock} sold`}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!shop.active || !item.active || buyingKey === key}
                            onClick={() => handleBuy(shop.id, item.id, item.priceWei)}
                            className="btn-primary min-h-9 px-3 text-xs"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            {buyingKey === key ? "Signing…" : "Buy OKB"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {walletAddress && receipts.length > 0 && (
            <div className="card-surface grid gap-2 p-4 text-xs">
              <p className="flex items-center gap-1.5 font-semibold">
                <Receipt className="h-4 w-4" style={{ color: "var(--text-ok)" }} />
                Your Verified Buyer Receipts ({receipts.length})
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-start">
                  <thead>
                    <tr style={{ color: "var(--text-secondary)" }}>
                      <th scope="col" className="py-1.5 pe-3 text-start">Receipt</th>
                      <th scope="col" className="py-1.5 pe-3 text-start">Shop / Item</th>
                      <th scope="col" className="py-1.5 pe-3 text-start">Paid</th>
                      <th scope="col" className="py-1.5 pe-3 text-start">Fee (1.5%)</th>
                      <th scope="col" className="py-1.5 text-start">Fulfillment SHA-256</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((r) => (
                      <tr key={r.id.toString()} className="border-t" style={{ borderColor: "var(--border-subtle)" }}>
                        <td className="tabular-mono py-1.5 pe-3">#{r.id.toString()}</td>
                        <td className="tabular-mono py-1.5 pe-3">
                          Shop {r.shopId.toString()} / Item {r.itemId.toString()}
                        </td>
                        <td className="tabular-mono py-1.5 pe-3">{formatEther(r.paidWei)} OKB</td>
                        <td className="tabular-mono py-1.5 pe-3">{formatEther(r.protocolFeeWei)} OKB</td>
                        <td className="tabular-mono py-1.5">{r.fulfillmentHash.slice(0, 14)}…</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
