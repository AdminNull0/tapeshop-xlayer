import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createPublicClient, createWalletClient, defineChain, formatEther, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(contractsDir, ".env") });

const rpcUrl = process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech";
const pk = process.env.DEPLOYER_PRIVATE_KEY;
if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
  throw new Error("Missing valid DEPLOYER_PRIVATE_KEY in contracts/.env (run npm run gen:deployer)");
}

const xlayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});

const account = privateKeyToAccount(pk);
const publicClient = createPublicClient({ chain: xlayerTestnet, transport: http(rpcUrl) });
const walletClient = createWalletClient({ account, chain: xlayerTestnet, transport: http(rpcUrl) });

const bal = await publicClient.getBalance({ address: account.address });
console.log(`Deployer ${account.address} balance on X Layer Testnet (1952): ${formatEther(bal)} OKB`);
if (bal === 0n) {
  throw new Error(`Deployer ${account.address} has 0 OKB. Fund via https://www.okx.com/xlayer/faucet`);
}

function loadArtifact(contractName) {
  const artPath = path.join(
    contractsDir,
    "artifacts",
    "contracts",
    `${contractName}.sol`,
    `${contractName}.json`
  );
  return JSON.parse(fs.readFileSync(artPath, "utf8"));
}

const storeArt = loadArtifact("TapeDeWebSiteStore");
const checkoutArt = loadArtifact("TapeShopCheckout");

const storeHash = await walletClient.deployContract({
  abi: storeArt.abi,
  bytecode: storeArt.bytecode,
});
const storeReceipt = await publicClient.waitForTransactionReceipt({ hash: storeHash });
console.log("TapeDeWebSiteStore deployed:", storeReceipt.contractAddress, "tx:", storeHash);

const checkoutHash = await walletClient.deployContract({
  abi: checkoutArt.abi,
  bytecode: checkoutArt.bytecode,
});
const checkoutReceipt = await publicClient.waitForTransactionReceipt({ hash: checkoutHash });
console.log("TapeShopCheckout deployed:", checkoutReceipt.contractAddress, "tx:", checkoutHash);

const outPayload = {
  chainId: 1952,
  network: "X Layer Testnet",
  rpcUrl,
  explorerUrl: "https://www.oklink.com/xlayer-test",
  deployer: account.address,
  deployedAt: new Date().toISOString(),
  contracts: {
    TapeDeWebSiteStore: {
      address: storeReceipt.contractAddress,
      deployTx: storeHash,
    },
    TapeShopCheckout: {
      address: checkoutReceipt.contractAddress,
      deployTx: checkoutHash,
    },
  },
  proofs: {},
};

const outDirs = [
  path.join(contractsDir, "deployments"),
  path.resolve(contractsDir, "..", "web", "public", "deployments"),
];
for (const d of outDirs) {
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "xlayer-testnet.json"), JSON.stringify(outPayload, null, 2), "utf8");
}
console.log("Saved deployments/xlayer-testnet.json");
