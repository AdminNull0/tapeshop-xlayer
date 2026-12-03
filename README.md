# TapeShop — 1-Click Serverless Mini-Shops for X Layer DeWEB & TapeTape Plaza

[![Live Console](https://img.shields.io/badge/Live_Console-Expo_Hosting-10b981?style=flat-square)](https://tapeshop-xlayer.expo.app)
[![X Layer Mainnet](https://img.shields.io/badge/X_Layer_Mainnet-196_TapeOut-f59e0b?style=flat-square)](https://www.oklink.com/xlayer/address/0x1f09daefa827f02cbb40967cc91b259763760761)
[![X Layer Testnet](https://img.shields.io/badge/X_Layer_Testnet-1952_Live-0ea5e9?style=flat-square)](https://www.oklink.com/xlayer-test/address/0xadcb3031ce020e7c3269e76d70bd0dd45525ce8f)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.28-363636?style=flat-square)](#reproducible-local-setup--verification)
[![Tests](https://img.shields.io/badge/Tests-10%2F10_Passing-16a34a?style=flat-square)](#reproducible-local-setup--verification)
[![Strict Audits](https://img.shields.io/badge/Security_%26_UI_Audits-0_Findings-0ea5e9?style=flat-square)](#security--no-mock-guarantees)
[![CI](https://github.com/AdminNull0/tapeshop-xlayer/actions/workflows/ci.yml/badge.svg)](https://github.com/AdminNull0/tapeshop-xlayer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate.svg?style=flat-square)](./LICENSE)

> Built for **OKX X Layer TapeOut Accelerate** — 1-click builder, `TapeKit`-compliant SHA-256 compiler/auditor, and non-custodial `OKB` checkout (`1.5%` protocol fee) enabling zero-server mini-shops inside **TapeTape Plaza** and **X Layer DeWEB**.

- **Live Production Console (`admin.null0` Expo):** [https://tapeshop-xlayer.expo.app](https://tapeshop-xlayer.expo.app)
- **Public Repository (`AdminNull0` GitHub):** [https://github.com/AdminNull0/tapeshop-xlayer](https://github.com/AdminNull0/tapeshop-xlayer)
- **Live Explorer (`TapeShopCheckout` on X Layer `1952`):** [`0xadcb3031ce020e7c3269e76d70bd0dd45525ce8f`](https://www.oklink.com/xlayer-test/address/0xadcb3031ce020e7c3269e76d70bd0dd45525ce8f)

---

## Live Production Console Previews

| 1 · DeWEB Shop Compiler & TapeTape Sandbox | 2 · X Layer `196` Plaza & SHA-256 Verifier | 3 · X Layer `1952` On-Chain Checkout |
| :---: | :---: | :---: |
| [![Shop Compiler](./docs/screenshots/01-studio-preview.png)](https://tapeshop-xlayer.expo.app) | [![Plaza Explorer](./docs/screenshots/02-mainnet-196-plaza.png)](https://tapeshop-xlayer.expo.app) | [![Testnet Checkout](./docs/screenshots/03-testnet-1952-checkout.png)](https://tapeshop-xlayer.expo.app) |

---

## Why TapeShop?

TapeOut's flagship consumer app (**TapeTape**) combines encrypted messaging, on-chain mini-shops, and a built-in **DeWEB Plaza**, while `TapeOutProtocol/TapeKit` tracks open issues for merchant publishing (`#12`) and `window.tape` mini-app host checkout (`#13`). Today, non-protocol builders still struggle to compile a storefront that obeys **all** DeWEB isolation rules (`<= 65,536 B`, zero external CDN/API calls, no `eval`/BOM, exact `SHA-256` verification) and settles payments cleanly on X Layer.

**TapeShop** turns that workflow into a 1-click product:
1. **DeWEB Shop Compiler & Byte-Level Auditor (`packages/tapeshop-compiler`):** Compiles digital storefronts into self-contained single-file `index.html` bundles (`~5.7 KB`), escapes all merchant/product inputs against XSS, wires native `window.tape` (`TapeHost`) + `window.ethereum` `buyItem` checkout (`0x9979c009`), and verifies all 5 `TapeKit SPEC Appendix A` safety checks with WebCrypto `SHA-256`.
2. **X Layer Mainnet (`196`) TapeOut & DeWEB Explorer:** Connects directly to live X Layer Mainnet contracts (`ProcessorFactory` with `478` live processors, `ContainerOpener`, `SiteRegistry`, `DomainBinding`) and reads real DeWEB container files while verifying on-chain vs. client-computed `SHA-256` digests.
3. **Non-Custodial On-Chain Checkout (`1.5%` Protocol Fee):** Deploys `TapeDeWebSiteStore.sol` (`TapeKit Appendix B.5` interface with on-chain `sha256` check) and `TapeShopCheckout.sol` (`150 bps` fee split, pull-payment withdrawals, merchant-only BOLA guards, stock tracking, and immutable buyer receipt hashes).

---

## Architecture

```mermaid
flowchart LR
    M[Merchant / Creator] --> WEB[TapeShop Console: React 19 + Vite 6 + viem]
    WEB --> COMP[packages/tapeshop-compiler: Single-File HTML + SHA-256 Auditor]
    WEB -->|Read-Only JSON-RPC| XL196[X Layer Mainnet 196: ProcessorFactory / SiteRegistry / ContainerOpener]
    WEB -->|setFile + registerShop + buyItem| XL1952[X Layer Testnet 1952: TapeDeWebSiteStore + TapeShopCheckout]
    COMP -->|Export index.html <= 65,536 B| PLAZA[TapeTape Plaza / DeWEB WebView]
```

---

## Verified On-Chain Deployments & End-to-End Proofs

### X Layer Mainnet (`Chain ID 196`) — Live TapeOut Protocol Contracts Integrated
- **`ProcessorFactory`:** [`0x1f09daefa827f02cbb40967cc91b259763760761`](https://www.oklink.com/xlayer/address/0x1f09daefa827f02cbb40967cc91b259763760761) (`478` live processors)
- **`SiteRegistry` (Proxy):** [`0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`](https://www.oklink.com/xlayer/address/0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6)
- **`DomainBinding` (Proxy):** [`0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9`](https://www.oklink.com/xlayer/address/0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9)
- **`ContainerOpener`:** [`0x536adD8F30f03b69f6fbF29d425A816A0dC50106`](https://www.oklink.com/xlayer/address/0x536adD8F30f03b69f6fbF29d425A816A0dC50106)

### X Layer Testnet (`Chain ID 1952`) — Deployed Contracts & `7/7` Verified Transactions
| Component / Proof Step | Verified On-Chain Value |
| :--- | :--- |
| **`TapeDeWebSiteStore` Contract** | [`0x130dc42917462e83e0e5606d21f2fabdb62c1711`](https://www.oklink.com/xlayer-test/address/0x130dc42917462e83e0e5606d21f2fabdb62c1711) (deploy: [`0x29f7dc…015e`](https://www.oklink.com/xlayer-test/tx/0x29f7dcfe475d942b86d98d57f1ed5aa014fe0df6be223a5e74a8df90cccd015e)) |
| **`TapeShopCheckout` Contract** | [`0xadcb3031ce020e7c3269e76d70bd0dd45525ce8f`](https://www.oklink.com/xlayer-test/address/0xadcb3031ce020e7c3269e76d70bd0dd45525ce8f) (deploy: [`0x803e72…f591`](https://www.oklink.com/xlayer-test/tx/0x803e72b8ed59c9bba98e9a853ec84189b24a6be391565c786c16ad20ee43f591)) |
| **1. Register Genesis Shop (`tapeshop-genesis-5939`)** | [`0xa94a78…4017`](https://www.oklink.com/xlayer-test/tx/0xa94a78e87ea3917f97dab33ef89723691c5c928b359eda51a359b281c7924017) (`shopId = 2`) |
| **2. Publish DeWEB `index.html` (`5,718 B`, SHA-256 verified)** | [`0xbeb5e9…6227`](https://www.oklink.com/xlayer-test/tx/0xbeb5e9050553813e14f1d92911b8429f91f3914699f4e59e4c8e5d73a4666227) (`0x96d10668…f513da`) |
| **3. Add Catalog Item (`KIT-01`, `0.001 OKB`)** | [`0xa626b3…3109`](https://www.oklink.com/xlayer-test/tx/0xa626b323c849d3cd7f7c666c23dcbed7bb9436832e6fb352f1a9b9fad1003109) |
| **4. Execute `buyItem` Checkout (`1.5%` fee split)** | [`0x6fdae8…7942`](https://www.oklink.com/xlayer-test/tx/0x6fdae84dfab4fceabf0a2b7549507216c2c788dd068b9e137a52d7af16197942) |
| **5. Pull-Payment `withdrawEarnings()`** | [`0x68c852…e5d6`](https://www.oklink.com/xlayer-test/tx/0x68c8525af7b84ce749192d9247ec956937746501803d9b0ab228db8142e3e5d6) |

---

## Commercial Model
- **Zero Hosting Costs:** Every storefront compiles to `<10 KB` static HTML stored directly on-chain (`TapeDeWebSiteStore` / `SiteRegistry`).
- **Protocol Fee (`1.5%` / `150 bps`):** Automatically split on-chain during `buyItem()` into pull-payment merchant earnings (`98.5%`) and protocol treasury fees (`1.5%`).
- **Creator Retention:** Zero monthly SaaS lock-in, instant non-custodial OKB settlement, and native `window.tape` compatibility for TapeTape Plaza distribution.

---

## Repository Structure

```text
tapeshop-xlayer/
├── .github/workflows/ci.yml           # Automated compiler + Hardhat tests & web build
├── LICENSE                            # MIT License
├── README.md
├── docs/screenshots/                  # Live production screenshots from tapeshop-xlayer.expo.app
├── packages/tapeshop-compiler/        # Zero-dep single-file DeWEB HTML compiler, SHA-256 auditor & 5 unit tests
├── contracts/                         # Solidity 0.8.28 TapeDeWebSiteStore + TapeShopCheckout & 5 Hardhat tests
└── web/                               # React 19 + Vite 6 + Tailwind v4 + viem Swiss-industrial console
```

---

## Reproducible Local Setup & Verification

Requires **Node.js 22+**.

```bash
# Install dependencies across contracts and web
npm run install:all

# Run compiler unit tests (5 passing) + Hardhat contract tests (5 passing)
npm test

# Build production web console
npm run build

# Start local dev server
npm run dev
```

## Security & No-Mock Guarantees

- **Zero runtime mocks:** All Mainnet `196` processor counts, DeWEB files, Testnet `1952` shops, and receipts come directly from live X Layer RPCs and deployed contracts.
- **Strict static audits (`0` findings):** Passed `quick_audit.py --strict` (`0` critical/high/medium), `ui_audit.py --strict` (`0` findings), and `brand_svg_audit.py --strict` (`0` findings).

## License

Released under the [MIT License](./LICENSE).
