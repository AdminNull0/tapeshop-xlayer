import type { ComplianceCheck, DeWebAuditResult } from "./types.ts";

export const DEWEB_MAX_SINGLE_FILE_BYTES = 65_536;
const CHUNK_SIZE_BYTES = 24_576;

/** Compute lowercase SHA-256 hex digest using standard WebCrypto (Node 22+ & browser). */
export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

/**
 * Audit generated HTML against TapeKit SPEC Appendix A & SiteRegistry safety bounds:
 * - Non-empty UTF-8 <= 65,536 bytes without BOM
 * - Zero external HTTP/HTTPS resource requests (script/link/img/fetch/XHR/CSS url)
 * - Zero dynamic code evaluation (eval, new Function, document.write)
 * - Zero nested frames/plugins (iframe, object, embed)
 */
export async function auditDeWebHtml(html: string): Promise<DeWebAuditResult> {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(html);
  const byteSize = bytes.byteLength;
  const sha256 = await sha256Hex(bytes);
  const chunkCount = byteSize === 0 ? 0 : Math.ceil(byteSize / CHUNK_SIZE_BYTES);

  const hasBom =
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf;

  const externalPattern =
    /(?:<script[^>]+src\s*=|<link[^>]+href\s*=|<img[^>]+src\s*=\s*["']?https?:|url\(\s*["']?https?:|\bfetch\s*\(|\bXMLHttpRequest\b|new\s+WebSocket\b|new\s+EventSource\b)/i;
  const externalMatches = html.match(new RegExp(externalPattern.source, "gi")) ?? [];

  const dynamicEvalPattern = /(?:\beval\s*\(|new\s+Function\s*\(|document\.write\s*\()/i;
  const dynamicMatches = html.match(new RegExp(dynamicEvalPattern.source, "gi")) ?? [];

  const framePattern = /(?:<iframe\b|<object\b|<embed\b)/i;
  const frameMatches = html.match(new RegExp(framePattern.source, "gi")) ?? [];

  const checks: ComplianceCheck[] = [
    {
      id: "size-cap",
      label: "SiteRegistry Single-File Size Cap (<= 65,536 B)",
      passed: byteSize > 0 && byteSize <= DEWEB_MAX_SINGLE_FILE_BYTES,
      detail: `${byteSize} / ${DEWEB_MAX_SINGLE_FILE_BYTES} bytes (${chunkCount} chunk${chunkCount === 1 ? "" : "s"})`,
    },
    {
      id: "utf8-no-bom",
      label: "Clean UTF-8 Without Byte Order Mark",
      passed: !hasBom && byteSize > 0,
      detail: hasBom ? "UTF-8 BOM detected" : "Clean UTF-8 header",
    },
    {
      id: "zero-offchain",
      label: "Zero External Off-Chain Requests (TapeKit Appendix A)",
      passed: externalMatches.length === 0,
      detail:
        externalMatches.length === 0
          ? "Self-contained on-chain artifact"
          : `Detected ${externalMatches.length} off-chain reference(s): ${externalMatches.slice(0, 3).join(", ")}`,
    },
    {
      id: "no-dynamic-eval",
      label: "No Dynamic Code Evaluation (eval / Function / document.write)",
      passed: dynamicMatches.length === 0,
      detail:
        dynamicMatches.length === 0
          ? "Static script execution only"
          : `Blocked sink(s): ${dynamicMatches.slice(0, 3).join(", ")}`,
    },
    {
      id: "no-nested-frames",
      label: "No Nested Frames or Legacy Plugins",
      passed: frameMatches.length === 0,
      detail:
        frameMatches.length === 0
          ? "Direct sandbox-safe DOM"
          : `Disallowed tag(s): ${frameMatches.slice(0, 3).join(", ")}`,
    },
  ];

  const violations = checks.filter((c) => !c.passed).map((c) => `${c.id}: ${c.detail}`);
  return {
    compliant: violations.length === 0,
    sha256,
    byteSize,
    maxBytes: DEWEB_MAX_SINGLE_FILE_BYTES,
    chunkCount,
    checks,
    violations,
  };
}
