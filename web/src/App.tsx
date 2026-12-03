import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { Command, PlusCircle, Wallet } from "lucide-react";
import { BrandMark } from "./components/BrandMark.tsx";
import { CommandPalette, type PaletteAction } from "./components/CommandPalette.tsx";
import { PlazaExplorer } from "./components/PlazaExplorer.tsx";
import { ShopStudio } from "./components/ShopStudio.tsx";
import { TestnetCheckout } from "./components/TestnetCheckout.tsx";
import {
  connectXLayerTestnetWallet,
  loadTestnetDeployment,
  switchOrAddXLayerTestnet,
  type TestnetDeployment,
} from "./lib/xlayer.ts";

export function App() {
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [deployment, setDeployment] = useState<TestnetDeployment | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [refreshCounter, setRefreshCounter] = useState(0);

  useEffect(() => {
    loadTestnetDeployment().then(setDeployment);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function handleConnect() {
    setWalletError(null);
    try {
      const addr = await connectXLayerTestnetWallet();
      setWalletAddress(addr);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Wallet connection failed");
    }
  }

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      {
        id: "jump-studio",
        group: "Navigate",
        label: "Jump to DeWEB Shop Compiler",
        shortcut: "#studio",
        onRun: () => document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" }),
      },
      {
        id: "jump-plaza",
        group: "Navigate",
        label: "Jump to X Layer 196 Plaza Explorer",
        shortcut: "#plaza",
        onRun: () => document.getElementById("plaza")?.scrollIntoView({ behavior: "smooth" }),
      },
      {
        id: "jump-checkout",
        group: "Navigate",
        label: "Jump to X Layer 1952 Live Checkout",
        shortcut: "#checkout",
        onRun: () => document.getElementById("checkout")?.scrollIntoView({ behavior: "smooth" }),
      },
      {
        id: "add-xlayer-1952",
        group: "Wallet",
        label: "Add / Switch X Layer Testnet (Chain 1952)",
        shortcut: "0x7A0",
        onRun: () => {
          switchOrAddXLayerTestnet().catch((err) =>
            setWalletError(err instanceof Error ? err.message : "Network switch failed")
          );
        },
      },
      {
        id: "open-oklink",
        group: "Explorer",
        label: "Open OKLink X Layer Explorer",
        external: true,
        onRun: () => window.open("https://www.oklink.com/xlayer", "_blank", "noopener,noreferrer"),
      },
      {
        id: "open-faucet",
        group: "Faucet",
        label: "Open OKX X Layer Testnet Faucet",
        external: true,
        onRun: () => window.open("https://www.okx.com/xlayer/faucet", "_blank", "noopener,noreferrer"),
      },
    ],
    []
  );

  return (
    <div className="min-h-dvh">
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in oklch, var(--surface-canvas) 88%, transparent)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span style={{ color: "var(--accent-primary)" }}>
              <BrandMark size={30} />
            </span>
            <div>
              <h1 className="text-base font-bold tracking-tight">TapeShop</h1>
              <p className="tabular-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                X Layer DeWEB Mini-Shops · Mainnet 196 &amp; Testnet 1952
              </p>
            </div>
          </div>

          <nav aria-label="Primary sections" className="hidden items-center gap-2 md:flex">
            <a href="#studio" className="btn-secondary min-h-9 px-3 text-xs">
              1 · Shop Compiler
            </a>
            <a href="#plaza" className="btn-secondary min-h-9 px-3 text-xs">
              2 · Mainnet 196 Plaza
            </a>
            <a href="#checkout" className="btn-secondary min-h-9 px-3 text-xs">
              3 · Testnet 1952 Checkout
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchOrAddXLayerTestnet().catch(() => undefined)}
              className="btn-secondary min-h-10 px-3 text-xs"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add X Layer 1952
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="btn-secondary min-h-10 px-3 text-xs"
            >
              <Command className="h-3.5 w-3.5" />
              <span>⌘K</span>
            </button>
            <button
              type="button"
              onClick={handleConnect}
              className="btn-primary min-h-10 px-3.5 text-xs"
            >
              <Wallet className="h-3.5 w-3.5" />
              {walletAddress
                ? `${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`
                : "Connect Wallet"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6">
        {walletError && (
          <div
            role="alert"
            className="rounded-lg border px-4 py-3 text-xs"
            style={{
              backgroundColor: "var(--surface-danger-tint)",
              color: "var(--text-danger)",
              borderColor: "var(--text-danger)",
            }}
          >
            {walletError}
          </div>
        )}

        <section className="panel-surface flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="max-w-2xl">
            <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
              OKX X Layer TapeOut Accelerate · TapeKit Appendix A + B.5
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight">
              Launch Serverless Mini-Shops for TapeTape Plaza in One Click
            </h2>
            <p className="mt-1.5 text-sm" style={{ color: "var(--text-secondary)" }}>
              Compile single-file storefronts verified with SHA-256 and zero off-chain dependencies,
              inspect live DeWEB containers across 478 TapeOut processors on X Layer Mainnet (`196`),
              and accept non-custodial OKB checkout (`1.5%` protocol fee) on X Layer Testnet (`1952`).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="card-surface px-3 py-2.5">
              <p style={{ color: "var(--text-secondary)" }}>Single-File Cap</p>
              <p className="tabular-mono text-sm font-semibold">65,536 B</p>
            </div>
            <div className="card-surface px-3 py-2.5">
              <p style={{ color: "var(--text-secondary)" }}>Protocol Fee</p>
              <p className="tabular-mono text-sm font-semibold" style={{ color: "var(--accent-primary)" }}>
                1.5% (150 bps)
              </p>
            </div>
          </div>
        </section>

        <ShopStudio
          walletAddress={walletAddress}
          deployment={deployment}
          onPublished={() => setRefreshCounter((c) => c + 1)}
        />

        <PlazaExplorer />

        <TestnetCheckout
          walletAddress={walletAddress}
          deployment={deployment}
          refreshTrigger={refreshCounter}
        />
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={paletteActions}
      />
    </div>
  );
}
