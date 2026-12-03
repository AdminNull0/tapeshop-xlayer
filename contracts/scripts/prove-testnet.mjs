import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  defineChain,
  http,
  parseEther,
  toHex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { compileDeWebShop } from "../../packages/tapeshop-compiler/src/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(contractsDir, ".env") });

const depPath = path.join(contractsDir, "deployments", "xlayer-testnet.json");
const deployment = JSON.parse(fs.readFileSync(depPath, "utf8"));
const pk = process.env.DEPLOYER_PRIVATE_KEY;
if (!pk) throw new Error("Missing DEPLOYER_PRIVATE_KEY");

const xlayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [deployment.rpcUrl] } },
});

const account = privateKeyToAccount(pk);
const publicClient = createPublicClient({ chain: xlayerTestnet, transport: http(deployment.rpcUrl) });
const walletClient = createWalletClient({ account, chain: xlayerTestnet, transport: http(deployment.rpcUrl) });

function loadAbi(name) {
  const p = path.join(contractsDir, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
  return JSON.parse(fs.readFileSync(p, "utf8")).abi;
}

const storeAbi = loadAbi("TapeDeWebSiteStore");
const checkoutAbi = loadAbi("TapeShopCheckout");
const storeAddr = deployment.contracts.TapeDeWebSiteStore.address;
const checkoutAddr = deployment.contracts.TapeShopCheckout.address;

async function waitTx(hash) {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  await new Promise((r) => setTimeout(r, 1500));
  return receipt;
}

// 1. Register shop #1 (unique slug)
const slug = `tapeshop-genesis-${Date.now().toString().slice(-4)}`;
const regHash = await walletClient.writeContract({
  address: checkoutAddr,
  abi: checkoutAbi,
  functionName: "registerShop",
  args: [slug, "TapeShop Genesis Store", `${slug}.tape`, account.address],
});
const regReceipt = await waitTx(regHash);

let shopId = 0n;
for (const log of regReceipt.logs) {
  try {
    const parsed = decodeEventLog({ abi: checkoutAbi, data: log.data, topics: log.topics });
    if (parsed.eventName === "ShopRegistered") {
      shopId = parsed.args.shopId;
      break;
    }
  } catch {
    // Ignore non-matching log
  }
}
if (shopId <= 0n) {
  throw new Error(`Failed to decode ShopRegistered shopId from ${regHash}`);
}
console.log("Registered shopId:", shopId.toString(), "tx:", regHash);

// 2. Compile real DeWEB HTML and publish to TapeDeWebSiteStore
const bundle = await compileDeWebShop({
  slug,
  title: "TapeShop Genesis Store",
  tagline: "Zero-server digital kits on X Layer DeWEB",
  merchantAddress: account.address,
  checkoutContract: checkoutAddr,
  chainId: 1952,
  shopId: Number(shopId),
  tapeAlias: `${slug}.tape`,
  products: [
    {
      sku: "KIT-01",
      title: "TAP-10 DeWEB Starter Kit",
      description: "Self-contained HTML storefront blueprint & verifier",
      priceOkb: "0.001",
      deliveryNote: "Verified on-chain receipt unlock",
    },
  ],
});

const fileTx = await walletClient.writeContract({
  address: storeAddr,
  abi: storeAbi,
  functionName: "setFile",
  args: ["index.html", "text/html; charset=utf-8", toHex(Buffer.from(bundle.html, "utf8")), `0x${bundle.sha256}`],
});
await waitTx(fileTx);
console.log("Published DeWEB index.html tx:", fileTx);

// 3. Add item
const fulfillHash = "0x" + crypto.createHash("sha256").update("KIT-01-UNLOCK").digest("hex");
const priceWei = parseEther("0.001");
const itemTx = await walletClient.writeContract({
  address: checkoutAddr,
  abi: checkoutAbi,
  functionName: "addItem",
  args: [shopId, "KIT-01", "TAP-10 DeWEB Starter Kit", priceWei, fulfillHash, 25],
});
await waitTx(itemTx);
console.log("Added item KIT-01 tx:", itemTx);

// 4. Execute real buyItem + withdrawEarnings
const buyTx = await walletClient.writeContract({
  address: checkoutAddr,
  abi: checkoutAbi,
  functionName: "buyItem",
  args: [shopId, 1n],
  value: priceWei,
});
await waitTx(buyTx);
console.log("Executed buyItem tx:", buyTx);

const withdrawTx = await walletClient.writeContract({
  address: checkoutAddr,
  abi: checkoutAbi,
  functionName: "withdrawEarnings",
});
await waitTx(withdrawTx);
console.log("Executed withdrawEarnings tx:", withdrawTx);

deployment.proofs = {
  slug,
  shopId: Number(shopId),
  dewebSha256: bundle.sha256,
  dewebByteSize: bundle.byteSize,
  registerShopTx: regHash,
  publishDeWebTx: fileTx,
  addItemTx: itemTx,
  buyItemTx: buyTx,
  withdrawEarningsTx: withdrawTx,
};

for (const rel of [
  path.join(contractsDir, "deployments", "xlayer-testnet.json"),
  path.resolve(contractsDir, "..", "web", "public", "deployments", "xlayer-testnet.json"),
]) {
  fs.writeFileSync(rel, JSON.stringify(deployment, null, 2), "utf8");
}
console.log("All 5 E2E X Layer Testnet proof txs completed:", deployment.proofs);
