import { useEffect, useMemo, useRef, useState } from "react";
import { Command, ExternalLink, Search, X } from "lucide-react";

export interface PaletteAction {
  id: string;
  group: string;
  label: string;
  shortcut?: string;
  external?: boolean;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}

export function CommandPalette({ open, onClose, actions }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      openerRef.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (openerRef.current) {
      openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].onRun();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TapeShop Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-20"
    >
      <button
        type="button"
        aria-label="Close command palette backdrop"
        onClick={onClose}
        className="fixed inset-0 border-0 p-0"
        style={{ backgroundColor: "color-mix(in oklch, var(--surface-canvas) 75%, transparent)" }}
      />
      <div className="panel-surface relative z-10 w-full max-w-lg overflow-hidden">
        <div
          className="flex items-center gap-2 border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Jump to studio, X Layer 196 explorer, testnet checkout…"
            aria-label="Filter commands"
            className="w-full rounded bg-transparent px-2 py-1 text-sm"
            style={{ color: "var(--text-primary)" }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="btn-secondary min-h-8 min-w-8 p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul role="listbox" aria-label="Commands" className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm" style={{ color: "var(--text-secondary)" }}>
              No matching commands.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      item.onRun();
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-start text-sm"
                    style={{
                      backgroundColor: selected ? "var(--surface-accent-tint)" : "transparent",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="tabular-mono text-xs uppercase"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {item.group}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                      {item.shortcut && (
                        <kbd className="tabular-mono rounded border px-1.5 py-0.5">{item.shortcut}</kbd>
                      )}
                      {item.external && <ExternalLink className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div
          className="flex items-center justify-between border-t px-4 py-2 text-xs"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <span className="flex items-center gap-1.5">
            <Command className="h-3.5 w-3.5" />
            Navigate with ↑ ↓ and Enter
          </span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
