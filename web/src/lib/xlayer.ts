import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  formatEther,
  http,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import { sha256Hex } from "@tapeshop/compiler";

export const XLAYER_MAINNET_RPC = "https://rpc.xlayer.tech";
export const XLAYER_TESTNET_RPC = "https://testrpc.xlayer.tech";

export const TAPEOUT_MAINNET_CONTRACTS = {
  processorFactory: "0x1f09daefa827f02cbb40967cc91b259763760761" as Address,
  siteRegistry: "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6" as Address,
  domainBinding: "0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9" as Address,
  containerOpener: "0x536adD8F30f03b69f6fbF29d425A816A0dC50106" as Address,
} as const;

export const xlayerMainnet = defineChain({
  id: 196,
  name: "X Layer Mainnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [XLAYER_MAINNET_RPC] } },
  blockExplorers: {
    default: { name: "OKLink", url: "https://www.oklink.com/xlayer" },
  },
});

export const xlayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [XLAYER_TESTNET_RPC] } },
  blockExplorers: {
    default: { name: "OKLink Testnet", url: "https://www.oklink.com/xlayer-test" },
  },
});

export const mainnetClient = createPublicClient({
  chain: xlayerMainnet,
  transport: http(XLAYER_MAINNET_RPC, { timeout: 10_000 }),
});

export const testnetClient = createPublicClient({
  chain: xlayerTestnet,
  transport: http(XLAYER_TESTNET_RPC, { timeout: 10_000 }),
});

const FACTORY_ABI = parseAbi([
  "function cpuCount() view returns (uint256)",
  "function cpuAt(uint256 i) view returns (address)",
]);

const PROCESSOR_ABI = parseAbi([
  "function name() view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
]);

const OPENER_ABI = parseAbi([
  "function accountOf(address circuits, uint256 tokenId) view returns (address)",
  "function isOpened(address circuits, uint256 tokenId) view returns (bool)",
]);

const DOMAIN_BINDING_ABI = parseAbi([
  "function monthlyFee() view returns (uint256)",
  "function isContainerLive(address container) view returns (bool)",
]);

export const SITE_STORE_ABI = parseAbi([
  "function setFile(string path, string contentType, bytes content, bytes32 declaredSha256)",
  "function fileInfo(address container, string path) view returns (uint32 size, string contentType, bytes32 sha256Hash, uint40 updatedAt, uint256 chunkCount)",
  "function read(address container, string path) view returns (bytes)",
  "function pathCount(address container) view returns (uint256)",
  "function pathsRange(address container, uint256 from, uint256 n) view returns (string[])",
  "function containerCount() view returns (uint256)",
  "function getContainers(uint256 offset, uint256 limit) view returns (address[])",
]);

export const CHECKOUT_ABI = parseAbi([
  "function PROTOCOL_FEE_BPS() view returns (uint256)",
  "function nextShopId() view returns (uint256)",
  "function accruedProtocolFees() view returns (uint256)",
  "function merchantBalances(address merchant) view returns (uint256)",
  "function registerShop(string slug, string title, string tapeAlias, address siteContainer) returns (uint256 shopId)",
  "function addItem(uint256 shopId, string sku, string title, uint256 priceWei, bytes32 fulfillmentHash, uint32 stock) returns (uint256 itemId)",
  "function buyItem(uint256 shopId, uint256 itemId) payable returns (uint256 receiptId)",
  "function withdrawEarnings()",
  "function getShops(uint256 offset, uint256 limit) view returns ((uint256 id, address merchant, address siteContainer, string slug, string title, string tapeAlias, bool active, uint64 createdAt, uint256 totalSalesCount, uint256 totalVolumeWei)[])",
  "function getShopItems(uint256 shopId, uint256 offset, uint256 limit) view returns ((uint256 id, uint256 shopId, string sku, string title, uint256 priceWei, bytes32 fulfillmentHash, uint32 stock, uint32 sold, bool active)[])",
  "function getBuyerReceipts(address buyer, uint256 offset, uint256 limit) view returns ((uint256 id, uint256 shopId, uint256 itemId, address buyer, address merchant, uint256 paidWei, uint256 protocolFeeWei, uint256 merchantNetWei, bytes32 fulfillmentHash, uint64 timestamp)[])",
]);

export interface MainnetSnapshot {
  blockNumber: string;
  latencyMs: number;
  cpuCount: number;
  monthlyFeeOkb: string;
  cpus: Array<{ index: number; address: Address; name: string }>;
}

export interface InspectedContainer {
  cpuIndex: number;
  cpuAddress: Address;
  tokenId: number;
  container: Address;
  opened: boolean;
  live: boolean;
  paths: string[];
  firstFile?: {
    path: string;
    size: number;
    contentType: string;
    onChainSha256: string;
    computedSha256: string;
    shaMatch: boolean;
    previewText: string;
  };
}

export interface TestnetDeployment {
  chainId: number;
  network: string;
  rpcUrl: string;
  explorerUrl: string;
  deployer: Address;
  deployedAt: string;
  contracts: {
    TapeDeWebSiteStore: { address: Address; deployTx: Hex };
    TapeShopCheckout: { address: Address; deployTx: Hex };
  };
  proofs?: Record<string, string | number>;
}

export async function fetchMainnetTapeOutSnapshot(): Promise<MainnetSnapshot> {
  const t0 = performance.now();
  const [blockNumber, cpuCountRaw, monthlyFeeRaw] = await Promise.all([
    mainnetClient.getBlockNumber(),
    mainnetClient.readContract({
      address: TAPEOUT_MAINNET_CONTRACTS.processorFactory,
      abi: FACTORY_ABI,
      functionName: "cpuCount",
    }),
    mainnetClient.readContract({
      address: TAPEOUT_MAINNET_CONTRACTS.domainBinding,
      abi: DOMAIN_BINDING_ABI,
      functionName: "monthlyFee",
    }),
  ]);

  const cpuCount = Number(cpuCountRaw);
  const sampleCount = Math.min(cpuCount, 8);
  const cpus = await Promise.all(
    Array.from({ length: sampleCount }, async (_, index) => {
      const address = await mainnetClient.readContract({
        address: TAPEOUT_MAINNET_CONTRACTS.processorFactory,
        abi: FACTORY_ABI,
        functionName: "cpuAt",
        args: [BigInt(index)],
      });
      let name = `CPU #${index}`;
      try {
        name = await mainnetClient.readContract({
          address,
          abi: PROCESSOR_ABI,
          functionName: "name",
        });
      } catch {
        // Keep index fallback if processor omits ERC721Metadata name()
      }
      return { index, address, name };
    })
  );

  return {
    blockNumber: blockNumber.toString(),
    latencyMs: Math.round(performance.now() - t0),
    cpuCount,
    monthlyFeeOkb: formatEther(monthlyFeeRaw),
    cpus,
  };
}

export async function inspectMainnetContainer(
  cpuIndex: number,
  tokenId: number
): Promise<InspectedContainer> {
  const cpuAddress = await mainnetClient.readContract({
    address: TAPEOUT_MAINNET_CONTRACTS.processorFactory,
    abi: FACTORY_ABI,
    functionName: "cpuAt",
    args: [BigInt(cpuIndex)],
  });

  const container = await mainnetClient.readContract({
    address: TAPEOUT_MAINNET_CONTRACTS.containerOpener,
    abi: OPENER_ABI,
    functionName: "accountOf",
    args: [cpuAddress, BigInt(tokenId)],
  });

  const [opened, live, pCountRaw] = await Promise.all([
    mainnetClient.readContract({
      address: TAPEOUT_MAINNET_CONTRACTS.containerOpener,
      abi: OPENER_ABI,
      functionName: "isOpened",
      args: [cpuAddress, BigInt(tokenId)],
    }),
    mainnetClient.readContract({
      address: TAPEOUT_MAINNET_CONTRACTS.domainBinding,
      abi: DOMAIN_BINDING_ABI,
      functionName: "isContainerLive",
      args: [container],
    }),
    mainnetClient.readContract({
      address: TAPEOUT_MAINNET_CONTRACTS.siteRegistry,
      abi: SITE_STORE_ABI,
      functionName: "pathCount",
      args: [container],
    }),
  ]);

  const pCount = Number(pCountRaw);
  const paths =
    pCount > 0
      ? ([
          ...(await mainnetClient.readContract({
            address: TAPEOUT_MAINNET_CONTRACTS.siteRegistry,
            abi: SITE_STORE_ABI,
            functionName: "pathsRange",
            args: [container, 0n, BigInt(Math.min(pCount, 20))],
          })),
        ] as string[])
      : [];

  let firstFile: InspectedContainer["firstFile"];
  if (paths.length > 0) {
    const filePath = paths[0];
    const [info, rawHex] = await Promise.all([
      mainnetClient.readContract({
        address: TAPEOUT_MAINNET_CONTRACTS.siteRegistry,
        abi: SITE_STORE_ABI,
        functionName: "fileInfo",
        args: [container, filePath],
      }),
      mainnetClient.readContract({
        address: TAPEOUT_MAINNET_CONTRACTS.siteRegistry,
        abi: SITE_STORE_ABI,
        functionName: "read",
        args: [container, filePath],
      }),
    ]);

    const rawBytes = hexToUint8Array(rawHex);
    const computed = `0x${await sha256Hex(rawBytes)}`;
    const onChainSha = info[2].toLowerCase();
    const text = new TextDecoder().decode(rawBytes);

    firstFile = {
      path: filePath,
      size: Number(info[0]),
      contentType: info[1],
      onChainSha256: onChainSha,
      computedSha256: computed.toLowerCase(),
      shaMatch: onChainSha === computed.toLowerCase(),
      previewText: text.slice(0, 800),
    };
  }

  return {
    cpuIndex,
    cpuAddress,
    tokenId,
    container,
    opened,
    live,
    paths,
    firstFile,
  };
}

export function hexToUint8Array(hex: Hex): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function loadTestnetDeployment(): Promise<TestnetDeployment | null> {
  try {
    const res = await fetch("/deployments/xlayer-testnet.json");
    if (!res.ok) return null;
    const data = (await res.json()) as TestnetDeployment;
    if (!data?.contracts?.TapeShopCheckout?.address) return null;
    return data;
  } catch {
    return null;
  }
}

export function getInjectedEthereum(): any {
  const w = window as unknown as {
    tape?: { ethereum?: any };
    ethereum?: any;
  };
  return w.tape?.ethereum ?? w.ethereum ?? null;
}

export async function connectXLayerTestnetWallet(): Promise<Address> {
  const eth = getInjectedEthereum();
  if (!eth) {
    throw new Error("No EVM wallet detected. Install OKX Wallet or open inside TapeTape.");
  }
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
  if (!accounts.length) throw new Error("No wallet account authorized");
  await switchOrAddXLayerTestnet(eth);
  return accounts[0];
}

export async function switchOrAddXLayerTestnet(ethArg?: any): Promise<void> {
  const eth = ethArg ?? getInjectedEthereum();
  if (!eth) throw new Error("No EVM wallet detected.");
  const targetHex = "0x7a0"; // 1952
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: targetHex }],
    });
  } catch {
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: targetHex,
          chainName: "X Layer Testnet",
          nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
          rpcUrls: [XLAYER_TESTNET_RPC],
          blockExplorerUrls: ["https://www.oklink.com/xlayer-test"],
        },
      ],
    });
  }
}

export function makeWalletClient(account: Address) {
  const eth = getInjectedEthereum();
  if (!eth) throw new Error("No EVM wallet detected");
  return createWalletClient({
    account,
    chain: xlayerTestnet,
    transport: custom(eth),
  });
}
