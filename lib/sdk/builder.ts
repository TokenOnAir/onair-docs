import { getAddress, isAddress, keccak256, pad, toBytes } from "viem";
import type { PredictionSlip } from "./types";

/**
 * Deterministically converts a human-readable builder slug (e.g. "lagos-footy-bot") or walletHandle
 * into the on-chain bytes32 builderId used by BuilderRegistry, TradePoolMarket and LiveRounds.
 */
export function encodeBuilderId(slug: string): `0x${string}` {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) {
    throw new Error("Builder slug cannot be empty");
  }
  const wallet = walletFromHandle(normalized);
  return wallet ? pad(wallet.toLowerCase() as `0x${string}`, { size: 32 }) : keccak256(toBytes(normalized));
}

/**
 * The handle of a wallet that never signed up, such as "w2c8n…" (32 letters and digits). It works anywhere a handle
 * does, and the fees it earns go straight to the wallet.
 */
export function walletHandle(address: string): string {
  return `w${BigInt(getAddress(address)).toString(36).padStart(31, "0")}`;
}

/** The wallet behind a handle made by walletHandle, or null for an ordinary handle. */
export function walletFromHandle(handle: string): `0x${string}` | null {
  if (!/^w[0-9a-z]{31}$/.test(handle)) return null;
  let value = 0n;
  for (const c of handle.slice(1)) value = value * 36n + BigInt(parseInt(c, 36));
  if (value === 0n || value >= 1n << 160n) return null;
  return getAddress(`0x${value.toString(16).padStart(40, "0")}`);
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes a shareable Nigerian prediction booking code (e.g. "PRED-...")
 * so WhatsApp/X tipsters can share slips that credit their builderId automatically.
 */
export function encodeSlipCode(slip: PredictionSlip): string {
  const compact = {
    m: slip.marketId,
    s: slip.side === "YES" ? "Y" : "N",
    a: Number(slip.amountUsdt.toFixed(2)),
    b: slip.builderSlug.trim().toLowerCase(),
    n: slip.tipsterNote ? sanitizeDisplayText(slip.tipsterNote) || undefined : undefined,
  };
  return `PRED-${toBase64Url(JSON.stringify(compact))}`;
}

/** Builder handles: lowercase letters, digits and single hyphens, 3–32 chars. */
export const BUILDER_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$/;
const MARKET_ID_PATTERN = /^[a-z0-9-]{3,64}$/;
const MAX_SLIP_CODE_LENGTH = 600;
const MAX_SLIP_AMOUNT_USDT = 10_000;
const MAX_NOTE_LENGTH = 120;

/**
 * Removes control characters and Unicode bidi / zero-width overrides that can be
 * used to visually spoof text (e.g. "Trojan Source" RTL tricks), then trims.
 */
export function sanitizeDisplayText(input: string, maxLength = MAX_NOTE_LENGTH): string {
  return input
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function isValidBuilderSlug(slug: string): boolean {
  return BUILDER_SLUG_PATTERN.test(slug) && !slug.includes("--");
}

/** Returns the EIP-55 checksummed address, or null if the input is not a valid EVM address. */
export function normalizeEvmAddress(input: string): `0x${string}` | null {
  const trimmed = input.trim();
  if (!isAddress(trimmed, { strict: false })) return null;
  // Mixed-case input must already carry a valid checksum (catches typos).
  const hasMixedCase = trimmed.slice(2) !== trimmed.slice(2).toLowerCase() &&
    trimmed.slice(2) !== trimmed.slice(2).toUpperCase();
  if (hasMixedCase && !isAddress(trimmed, { strict: true })) return null;
  return getAddress(trimmed);
}

/**
 * Strictly decodes a shareable slip code. Anything malformed, oversized or out of
 * range returns null — slip codes are untrusted input from chat apps and links.
 */
export function decodeSlipCode(code: string): PredictionSlip | null {
  try {
    if (typeof code !== "string") return null;
    const trimmed = code.trim();
    if (!trimmed.startsWith("PRED-") || trimmed.length > MAX_SLIP_CODE_LENGTH) return null;
    const body = trimmed.slice(5);
    if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
    const parsed: unknown = JSON.parse(fromBase64Url(body));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const { m, s, a, b, n } = parsed as Record<string, unknown>;
    if (typeof m !== "string" || !MARKET_ID_PATTERN.test(m)) return null;
    if (s !== "Y" && s !== "N") return null;
    if (typeof a !== "number" || !Number.isFinite(a) || a <= 0 || a > MAX_SLIP_AMOUNT_USDT) return null;
    if (typeof b !== "string" || !isValidBuilderSlug(b)) return null;
    if (n !== undefined && typeof n !== "string") return null;
    const note = typeof n === "string" ? sanitizeDisplayText(n) : "";
    return {
      marketId: m,
      side: s === "Y" ? "YES" : "NO",
      amountUsdt: Math.round(a * 100) / 100,
      builderSlug: b,
      tipsterNote: note || undefined,
    };
  } catch {
    return null;
  }
}
