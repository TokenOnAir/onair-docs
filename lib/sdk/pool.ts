import { encodeFunctionData } from "viem";
import { HOUSE_VAULT_ABI, POOL_LAUNCHER_ABI, POOL_MARKET_ABI } from "./poolAbis";

/** Shared fee settings for pool markets. The trading fee itself is read from each market. */
export const POOL_FEE_BPS = 350;
/** Share of the trading fee paid to the tipster who brought the trade. */
export const TIPSTER_SHARE_BPS = 2500;
/** Share of the trading fee split among everyone who added money to the pot. */
export const MAKER_SHARE_BPS = 2000;
/** Share of the live-round trading fee credited to the OnAirHouseVault (`oaLP`) LPs. */
export const VAULT_FEE_SHARE_BPS = 3500;

const BPS = 10_000n;
const ZERO_BYTES32 = `0x${"0".repeat(64)}` as const;

/** Result codes used by the market contract. */
export const POOL_OUTCOMES = ["UNRESOLVED", "YES", "NO", "INVALID"] as const;
export type PoolOutcome = (typeof POOL_OUTCOMES)[number];

/** Live numbers of one pool market, in the token's smallest unit. */
export interface PoolState {
  pot: bigint;
  yesShares: bigint;
  noShares: bigint;
  feeBps: number;
}

export interface PoolBuyQuote {
  shares: bigint;
  fee: bigint;
  /** What these shares pay if their side wins and nobody trades after this. */
  payoutIfWins: bigint;
  chanceYesBps: number;
}

export interface PoolSellQuote {
  amountOut: bigint;
  fee: bigint;
  chanceYesBps: number;
}

function sqrtFloor(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

function sqrtCeil(n: bigint): bigint {
  const r = sqrtFloor(n);
  return r * r === n ? r : r + 1n;
}

/** Chance of Yes in basis points: yes² / (yes² + no²). */
export function poolChanceYesBps(yesShares: bigint, noShares: bigint): number {
  const y = yesShares * yesShares;
  const total = y + noShares * noShares;
  return total === 0n ? 0 : Number((y * BPS) / total);
}

/** Same result as the contract's quoteBuy. */
export function quotePoolBuy(state: PoolState, isYes: boolean, amountIn: bigint): PoolBuyQuote {
  const fee = (amountIn * BigInt(state.feeBps)) / BPS;
  const mine = isYes ? state.yesShares : state.noShares;
  const other = isYes ? state.noShares : state.yesShares;
  const pot = state.pot + amountIn - fee;
  const newMine = sqrtFloor(pot * pot - other * other);
  const shares = newMine > mine ? newMine - mine : 0n;
  const total = mine + shares;
  return {
    shares,
    fee,
    payoutIfWins: total === 0n ? 0n : (pot * shares) / total,
    chanceYesBps: isYes ? poolChanceYesBps(total, other) : poolChanceYesBps(other, total),
  };
}

/** Same result as the contract's quoteSell. */
export function quotePoolSell(state: PoolState, isYes: boolean, shares: bigint): PoolSellQuote {
  const mine = (isYes ? state.yesShares : state.noShares) - shares;
  const other = isYes ? state.noShares : state.yesShares;
  if (mine < 0n) throw new RangeError("Cannot sell more shares than exist.");
  const after = sqrtCeil(mine * mine + other * other);
  const gross = state.pot - (after < state.pot ? after : state.pot);
  const fee = (gross * BigInt(state.feeBps)) / BPS;
  return {
    amountOut: gross - fee,
    fee,
    chanceYesBps: isYes ? poolChanceYesBps(mine, other) : poolChanceYesBps(other, mine),
  };
}

/** Lowest acceptable amount after `slippageBps` of price movement. */
export function withSlippage(amount: bigint, slippageBps = 200): bigint {
  return (amount * (BPS - BigInt(slippageBps))) / BPS;
}

export interface TxRequest {
  to: `0x${string}`;
  data: `0x${string}`;
}

/** Pass `minShares` from a fresh quote (see withSlippage). Never send 0: it lets bots move the price against your user. */
export function encodePoolBuy(p: {
  market: `0x${string}`;
  isYes: boolean;
  amountIn: bigint;
  minShares: bigint;
  tipsterId?: `0x${string}`;
}): TxRequest {
  return {
    to: p.market,
    data: encodeFunctionData({
      abi: POOL_MARKET_ABI,
      functionName: "buy",
      args: [p.isYes, p.amountIn, p.minShares, p.tipsterId ?? ZERO_BYTES32],
    }),
  };
}

export function encodePoolSell(p: {
  market: `0x${string}`;
  isYes: boolean;
  shares: bigint;
  minAmountOut: bigint;
  tipsterId?: `0x${string}`;
}): TxRequest {
  return {
    to: p.market,
    data: encodeFunctionData({
      abi: POOL_MARKET_ABI,
      functionName: "sell",
      args: [p.isYes, p.shares, p.minAmountOut, p.tipsterId ?? ZERO_BYTES32],
    }),
  };
}

/** Puts in the starting pot. Only the operator can send this, once. */
export function encodePoolOpen(p: { market: `0x${string}`; seed: bigint; initialYesBps: number }): TxRequest {
  return {
    to: p.market,
    data: encodeFunctionData({ abi: POOL_MARKET_ABI, functionName: "open", args: [p.seed, p.initialYesBps] }),
  };
}

/** Clones, funds, and opens a market in one transaction. Only the operator can send this. */
export function encodePoolCreateAndOpen(p: {
  launcher: `0x${string}`;
  question: string;
  sourceUrl: string;
  closeTime: bigint;
  seed: bigint;
  initialYesBps: number;
}): TxRequest {
  return {
    to: p.launcher,
    data: encodeFunctionData({
      abi: POOL_LAUNCHER_ABI,
      functionName: "createAndOpen",
      args: [p.question, p.sourceUrl, p.closeTime, p.seed, p.initialYesBps],
    }),
  };
}

/**
 * Adds money to the pot for a share of the trading fees. It buys both sides at the current chance and stays until the
 * result. Pass the chance you showed the user (see poolChanceYesBps): the market refuses if it has moved over 2 points.
 */
export function encodePoolAdd(p: { market: `0x${string}`; amount: bigint; chanceYesBps: number }): TxRequest {
  return {
    to: p.market,
    data: encodeFunctionData({ abi: POOL_MARKET_ABI, functionName: "addToPot", args: [p.amount, BigInt(p.chanceYesBps)] }),
  };
}

/** Collects winnings, or the refund if the market was cancelled. */
export function encodePoolClaim(market: `0x${string}`): TxRequest {
  return { to: market, data: encodeFunctionData({ abi: POOL_MARKET_ABI, functionName: "claim" }) };
}

/** Collects fees earned as a tipster or market maker in this market. */
export function encodePoolClaimFees(market: `0x${string}`): TxRequest {
  return { to: market, data: encodeFunctionData({ abi: POOL_MARKET_ABI, functionName: "claimFees" }) };
}

/** The most someone who adds to the pot at this chance can lose, in basis points of what they add. Fees earned come on top. */
export function maxMakerLossBps(initialYesBps: number): number {
  const p = Math.min(initialYesBps, 10_000 - initialYesBps) / 10_000;
  return Math.ceil((1 - Math.sqrt(p)) * 10_000);
}

/** Deposits USDT into the ERC-4626 house LP vault (`oaLP`). Approve `vault` for `assets` first. */
export function encodeVaultDeposit(p: { vault: `0x${string}`; assets: bigint; receiver: `0x${string}` }): TxRequest {
  return {
    to: p.vault,
    data: encodeFunctionData({ abi: HOUSE_VAULT_ABI, functionName: "deposit", args: [p.assets, p.receiver] }),
  };
}

/** Queues `shares` of `oaLP` for async redemption after the vault's cooldown delay. */
export function encodeVaultRequestRedeem(p: { vault: `0x${string}`; shares: bigint }): TxRequest {
  return {
    to: p.vault,
    data: encodeFunctionData({ abi: HOUSE_VAULT_ABI, functionName: "requestRedeem", args: [p.shares] }),
  };
}

/** Completes a ready async redemption and sends USDT to `receiver`. */
export function encodeVaultClaimRedeem(p: { vault: `0x${string}`; receiver: `0x${string}`; minAssetsOut: bigint }): TxRequest {
  return {
    to: p.vault,
    data: encodeFunctionData({ abi: HOUSE_VAULT_ABI, functionName: "claimRedeem", args: [p.receiver, p.minAssetsOut] }),
  };
}

/** Cancels a queued async redemption and returns escrowed `oaLP` shares. */
export function encodeVaultCancelRedeem(vault: `0x${string}`): TxRequest {
  return {
    to: vault,
    data: encodeFunctionData({ abi: HOUSE_VAULT_ABI, functionName: "cancelRedeem" }),
  };
}
