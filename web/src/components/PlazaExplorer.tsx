import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, FileCheck2, RefreshCw, Search } from "lucide-react";
import {
  fetchMainnetTapeOutSnapshot,
  inspectMainnetContainer,
  TAPEOUT_MAINNET_CONTRACTS,
  type InspectedContainer,
  type MainnetSnapshot,
} from "../lib/xlayer.ts";

export function PlazaExplorer() {
  const [snapshot, setSnapshot] = useState<MainnetSnapshot | null>(null);
  const [loadingSnap, setLoadingSnap] = useState(true);
  const [snapError, setSnapError] = useState<string | null>(null);

  const [cpuIndex, setCpuIndex] = useState(0);
  const [tokenId, setTokenId] = useState(2);
  const [inspected, setInspected] = useState<InspectedContainer | null>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  async function refreshMainnet() {
    setLoadingSnap(true);
    setSnapError(null);
    try {
      const data = await fetchMainnetTapeOutSnapshot();
      setSnapshot(data);
    } catch (err) {
      setSnapError(err instanceof Error ? err.message : "Failed to reach X Layer Mainnet 196 RPC");
    } finally {
      setLoadingSnap(false);
    }
  }

  async function runInspect(cIdx: number, tId: number) {
    setLoadingInspect(true);
    setInspectError(null);
    try {
      const res = await inspectMainnetContainer(cIdx, tId);
      setInspected(res);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : "Container inspection failed");
    } finally {
      setLoadingInspect(false);
    }
  }

  useEffect(() => {
    refreshMainnet();
    runInspect(0, 2);
  }, []);

  return (
    <section id="plaza" className="grid gap-5 lg:grid-cols-12">
      <div className="panel-surface p-5 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
              X Layer Mainnet · Chain 196
            </p>
            <h2 className="text-lg font-semibold">Live TapeOut Protocol Telemetry</h2>
          </div>
          <button
            type="button"
            onClick={refreshMainnet}
            disabled={loadingSnap}
            className="btn-secondary min-h-9 px-3 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {snapError && (
          <div className="rounded-lg border p-3 text-xs" style={{ color: "var(--text-danger)" }}>
            {snapError}
          </div>
        )}

        {snapshot && (
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="card-surface p-3">
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Block Height</p>
                <p className="tabular-mono text-base font-semibold">#{snapshot.blockNumber}</p>
              </div>
              <div className="card-surface p-3">
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Live CPUs</p>
                <p className="tabular-mono text-base font-semibold" style={{ color: "var(--accent-primary)" }}>
                  {snapshot.cpuCount}
                </p>
              </div>
              <div className="card-surface p-3">
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Domain Fee</p>
                <p className="tabular-mono text-base font-semibold">{snapshot.monthlyFeeOkb} OKB</p>
              </div>
            </div>

            <div className="card-surface p-3 text-xs">
              <p className="mb-1 font-medium" style={{ color: "var(--text-secondary)" }}>
                Verified Mainnet Contracts (`196`)
              </p>
              <p className="tabular-mono break-all">Factory: {TAPEOUT_MAINNET_CONTRACTS.processorFactory}</p>
              <p className="tabular-mono break-all">SiteRegistry: {TAPEOUT_MAINNET_CONTRACTS.siteRegistry}</p>
              <p className="tabular-mono break-all">Opener: {TAPEOUT_MAINNET_CONTRACTS.containerOpener}</p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                Genesis Processors (`cpuAt(0..7)`)
              </p>
              <div className="grid gap-1.5">
                {snapshot.cpus.map((c) => (
                  <button
                    key={c.index}
                    type="button"
                    onClick={() => {
                      setCpuIndex(c.index);
                      runInspect(c.index, tokenId);
                    }}
                    className="card-surface flex items-center justify-between gap-2 px-3 py-2 text-start text-xs"
                    style={{
                      borderColor:
                        cpuIndex === c.index ? "var(--accent-primary)" : "var(--border-subtle)",
                    }}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Cpu className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
                      #{c.index} · {c.name}
                    </span>
                    <span className="tabular-mono" style={{ color: "var(--text-secondary)" }}>
                      {c.address.slice(0, 8)}…{c.address.slice(-6)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="panel-surface p-5 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="tabular-mono text-xs uppercase tracking-wider" style={{ color: "var(--accent-primary)" }}>
              TAP-10 Direct Chain Verification
            </p>
            <h2 className="text-lg font-semibold">ERC-6551 DeWEB Container Inspector</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCpuIndex(0);
                setTokenId(1);
                runInspect(0, 1);
              }}
              className="btn-secondary min-h-8 px-2.5 text-xs"
            >
              CPU #0 · #1 (`taperelay`)
            </button>
            <button
              type="button"
              onClick={() => {
                setCpuIndex(0);
                setTokenId(2);
                runInspect(0, 2);
              }}
              className="btn-secondary min-h-8 px-2.5 text-xs"
            >
              CPU #0 · #2 (`index.html`)
            </button>
          </div>
        </div>

        <form
          className="mb-4 grid gap-2 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            runInspect(cpuIndex, tokenId);
          }}
        >
          <label className="grid gap-1 text-xs">
            <span style={{ color: "var(--text-secondary)" }}>CPU Index</span>
            <input
              type="number"
              min={0}
              className="field-input tabular-mono"
              value={cpuIndex}
              onChange={(e) => setCpuIndex(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
          <label className="grid gap-1 text-xs">
            <span style={{ color: "var(--text-secondary)" }}>Circuit #ID</span>
            <input
              type="number"
              min={1}
              className="field-input tabular-mono"
              value={tokenId}
              onChange={(e) => setTokenId(Math.max(1, Number(e.target.value) || 1))}
            />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={loadingInspect} className="btn-primary w-full">
              <Search className="h-4 w-4" />
              {loadingInspect ? "Reading Chain…" : "Verify On-Chain"}
            </button>
          </div>
        </form>

        {inspectError && (
          <div className="rounded-lg border p-3 text-xs" style={{ color: "var(--text-danger)" }}>
            {inspectError}
          </div>
        )}

        {inspected && (
          <div className="grid gap-3">
            <div className="card-surface grid gap-1.5 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span style={{ color: "var(--text-secondary)" }}>Deterministic ERC-6551 Container</span>
                <span
                  className="tabular-mono rounded-full px-2 py-0.5 font-medium"
                  style={{
                    backgroundColor: inspected.live ? "var(--surface-ok-tint)" : "var(--surface-accent-tint)",
                    color: inspected.live ? "var(--text-ok)" : "var(--accent-primary)",
                  }}
                >
                  opened={String(inspected.opened)} · live={String(inspected.live)}
                </span>
              </div>
              <code className="tabular-mono break-all">{inspected.container}</code>
              <p className="tabular-mono" style={{ color: "var(--text-secondary)" }}>
                Stored Paths ({inspected.paths.length}): {inspected.paths.join(", ") || "None"}
              </p>
            </div>

            {inspected.firstFile ? (
              <div className="card-surface grid gap-2 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <FileCheck2 className="h-4 w-4" style={{ color: "var(--text-ok)" }} />
                    {inspected.firstFile.path} ({inspected.firstFile.size} bytes ·{" "}
                    {inspected.firstFile.contentType})
                  </span>
                  <span
                    className="tabular-mono inline-flex items-center gap-1 rounded-full px-2 py-0.5"
                    style={{
                      backgroundColor: inspected.firstFile.shaMatch
                        ? "var(--surface-ok-tint)"
                        : "var(--surface-danger-tint)",
                      color: inspected.firstFile.shaMatch
                        ? "var(--text-ok)"
                        : "var(--text-danger)",
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {inspected.firstFile.shaMatch
                      ? "BYTE-FOR-BYTE SHA-256 VERIFIED"
                      : "SHA-256 MISMATCH"}
                  </span>
                </div>
                <p className="tabular-mono break-all" style={{ color: "var(--text-secondary)" }}>
                  On-Chain SHA-256: {inspected.firstFile.onChainSha256}
                </p>
                <p className="tabular-mono break-all" style={{ color: "var(--text-secondary)" }}>
                  Client SHA-256:   {inspected.firstFile.computedSha256}
                </p>
                <pre
                  className="tabular-mono max-h-48 overflow-auto rounded-lg border p-3 text-xs whitespace-pre-wrap"
                  style={{
                    backgroundColor: "var(--surface-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {inspected.firstFile.previewText}
                </pre>
              </div>
            ) : (
              <div className="card-surface p-4 text-xs" style={{ color: "var(--text-secondary)" }}>
                No DeWEB files stored in this circuit container yet.
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
