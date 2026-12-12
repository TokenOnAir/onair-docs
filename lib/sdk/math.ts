import type {
  BuilderEarningsEstimate,
  BuilderEarningsInput,
  FeeBreakdown,
  QuoteBuyResult,
  QuoteSellResult,
} from "./types";

export const BPS = 10_000n;
export const PROTOCOL_FEE_BPS = 130n; // 1.30% non-LP protocol split
export const BUILDER_FEE_BPS = 81n; // 0.81%
export const CREATOR_FEE_BPS = 22n; // 0.22%
export const ORACLE_FEE_BPS = 9n; // 0.09%
export const MIN_SPREAD_BPS = 50n; // 0.50% per leg => YES Ask + NO Ask >= $1.01
export const DEFAULT_SPREAD_BPS = 50n; // 0.50% per leg (included in 1.80% total fee)
export const MAX_SPREAD_BPS = 500n; // 5.00% half-spread cap
export const BASE_FEE_BPS = 180n; // 1.80% default total fee (130 protocol + 50 LP spread)
export const MAX_CUSTOM_FEE_BPS = 150n; // 1.50%
export const BUILDER_SHARE_BPS = 4500n; // 45% of default 1.80% total fee
export const CREATOR_SHARE_BPS = 1500n;
export const LP_SHARE_BPS = 2500n;
export const ORACLE_SHARE_BPS = 500n;
export const USDT_SCALE = 1_000_000n;

export function ceilDiv(a: bigint, b: bigint): bigint {
  if (b <= 0n) throw new Error("Division by non-positive integer");
  if (a === 0n) return 0n;
  return (a + b - 1n) / b;
}

export function bigintSqrtCeil(n: bigint): bigint {
  if (n < 0n) throw new Error("Square root of negative integer");
  if (n === 0n) return 0n;
  if (n <= 3n) return 1n;

  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x * x < n ? x + 1n : x;
}

export function getProbabilities(
  yesReserve: bigint,
  noReserve: bigint
): { yesPriceE6: bigint; noPriceE6: bigint } {
  const total = yesReserve + noReserve;
  if (total === 0n) return { yesPriceE6: 500_000n, noPriceE6: 500_000n };
  const yesPriceE6 = (noReserve * USDT_SCALE) / total;
  return { yesPriceE6, noPriceE6: USDT_SCALE - yesPriceE6 };
}

export function getQuotedPrices(
  yesReserve: bigint,
  noReserve: bigint,
  spreadBps: bigint = DEFAULT_SPREAD_BPS
): {
  yesMidE6: bigint;
  yesAskE6: bigint;
  yesBidE6: bigint;
  noMidE6: bigint;
  noAskE6: bigint;
  noBidE6: bigint;
  bothLegsAskE6: bigint;
  spreadCents: number;
} {
  if (spreadBps < MIN_SPREAD_BPS || spreadBps > MAX_SPREAD_BPS) {
    throw new Error(`spreadBps must be between ${MIN_SPREAD_BPS} and ${MAX_SPREAD_BPS}`);
  }
  const { yesPriceE6: yesMidE6, noPriceE6: noMidE6 } = getProbabilities(yesReserve, noReserve);
  const halfSpreadE6 = spreadBps * 100n;

  const yesAskE6 = yesMidE6 + halfSpreadE6 > 999_000n ? 999_000n : yesMidE6 + halfSpreadE6;
  const yesBidE6 = yesMidE6 > halfSpreadE6 + 1_000n ? yesMidE6 - halfSpreadE6 : 1_000n;
  const noAskE6 = noMidE6 + halfSpreadE6 > 999_000n ? 999_000n : noMidE6 + halfSpreadE6;
  const noBidE6 = noMidE6 > halfSpreadE6 + 1_000n ? noMidE6 - halfSpreadE6 : 1_000n;

  return {
    yesMidE6,
    yesAskE6,
    yesBidE6,
    noMidE6,
    noAskE6,
    noBidE6,
    bothLegsAskE6: yesAskE6 + noAskE6,
    spreadCents: Math.max(1, Number(yesAskE6 - yesBidE6) / 10_000),
  };
}

export function computeFeeSplit(
  grossAmount: bigint,
  customFeeBps: bigint,
  hasActiveBuilder: boolean,
  spreadBps: bigint = DEFAULT_SPREAD_BPS
): FeeBreakdown {
  if (customFeeBps < 0n || customFeeBps > MAX_CUSTOM_FEE_BPS) {
    throw new Error(`customFeeBps must be between 0 and ${MAX_CUSTOM_FEE_BPS}`);
  }
  if (spreadBps < MIN_SPREAD_BPS || spreadBps > MAX_SPREAD_BPS) {
    throw new Error(`spreadBps must be between ${MIN_SPREAD_BPS} and ${MAX_SPREAD_BPS}`);
  }
  const protocolFee = (grossAmount * PROTOCOL_FEE_BPS) / BPS;
  const customFee = hasActiveBuilder ? (grossAmount * customFeeBps) / BPS : 0n;
  const lpSpread = (grossAmount * spreadBps) / BPS;
  const baseFee = protocolFee + lpSpread;
  const builderBase = hasActiveBuilder ? (grossAmount * BUILDER_FEE_BPS) / BPS : 0n;

  const creatorAmount = (grossAmount * CREATOR_FEE_BPS) / BPS;
  const lpAmount = lpSpread;
  const oracleAmount = (grossAmount * ORACLE_FEE_BPS) / BPS;
  const builderAmount = builderBase + customFee;
  const treasuryAmount = protocolFee - builderBase - creatorAmount - oracleAmount;
  const totalFee = baseFee + customFee;

  return {
    totalFee,
    baseFee,
    customFee,
    lpSpread,
    builderAmount,
    creatorAmount,
    lpAmount,
    oracleAmount,
    treasuryAmount,
  };
}

export function quoteBuy(params: {
  yesReserve: bigint;
  noReserve: bigint;
  isYes: boolean;
  collateralIn: bigint;
  customFeeBps?: bigint;
  hasActiveBuilder?: boolean;
  spreadBps?: bigint;
}): QuoteBuyResult {
  const {
    yesReserve,
    noReserve,
    isYes,
    collateralIn,
    customFeeBps = 0n,
    hasActiveBuilder = false,
    spreadBps = DEFAULT_SPREAD_BPS,
  } = params;

  if (collateralIn <= 0n) throw new Error("collateralIn must be positive");
  if (yesReserve <= 0n || noReserve <= 0n) throw new Error("Reserves must be positive");

  const fees = computeFeeSplit(collateralIn, customFeeBps, hasActiveBuilder, spreadBps);
  const netCollateral = collateralIn - fees.totalFee;
  if (netCollateral <= 0n) throw new Error("Insufficient net collateral after fees");

  const k = yesReserve * noReserve;
  let newYesReserve: bigint;
  let newNoReserve: bigint;
  let sharesOut: bigint;

  if (isYes) {
    newNoReserve = noReserve + netCollateral;
    newYesReserve = ceilDiv(k, newNoReserve);
    sharesOut = netCollateral + yesReserve - newYesReserve;
  } else {
    newYesReserve = yesReserve + netCollateral;
    newNoReserve = ceilDiv(k, newYesReserve);
    sharesOut = netCollateral + noReserve - newNoReserve;
  }

  const { yesPriceE6, noPriceE6 } = getProbabilities(newYesReserve, newNoReserve);

  return {
    sharesOut,
    netCollateral,
    newYesReserve,
    newNoReserve,
    yesPriceAfterE6: yesPriceE6,
    noPriceAfterE6: noPriceE6,
    fees,
  };
}

export function quoteSell(params: {
  yesReserve: bigint;
  noReserve: bigint;
  isYes: boolean;
  sharesIn: bigint;
  customFeeBps?: bigint;
  hasActiveBuilder?: boolean;
  spreadBps?: bigint;
}): QuoteSellResult {
  const {
    yesReserve,
    noReserve,
    isYes,
    sharesIn,
    customFeeBps = 0n,
    hasActiveBuilder = false,
    spreadBps = DEFAULT_SPREAD_BPS,
  } = params;

  if (sharesIn <= 0n) throw new Error("sharesIn must be positive");
  if (yesReserve <= 0n || noReserve <= 0n) throw new Error("Reserves must be positive");

  const y = isYes ? yesReserve : noReserve;
  const n = isYes ? noReserve : yesReserve;
  const b = y + n + sharesIn;
  const disc = b * b - 4n * sharesIn * n;
  const sqrtDisc = bigintSqrtCeil(disc);

  const grossCollateralOut = (b - sqrtDisc) / 2n;
  if (grossCollateralOut <= 0n) throw new Error("Insufficient output for sharesIn");

  const yPrime = y + sharesIn - grossCollateralOut;
  const nPrime = n - grossCollateralOut;
  const newYesReserve = isYes ? yPrime : nPrime;
  const newNoReserve = isYes ? nPrime : yPrime;

  const fees = computeFeeSplit(grossCollateralOut, customFeeBps, hasActiveBuilder, spreadBps);
  const netCollateralOut = grossCollateralOut - fees.totalFee;
  const { yesPriceE6, noPriceE6 } = getProbabilities(newYesReserve, newNoReserve);

  return {
    netCollateralOut,
    grossCollateralOut,
    newYesReserve,
    newNoReserve,
    yesPriceAfterE6: yesPriceE6,
    noPriceAfterE6: noPriceE6,
    fees,
  };
}

export function simulateMonthlyBuilderEarnings(
  input: BuilderEarningsInput
): BuilderEarningsEstimate {
  const ngnPerUsd = input.ngnPerUsd ?? 1550;
  const clampedCustomBps = Math.max(0, Math.min(150, input.customFeeBps));

  const frontendBaseShareUsd = input.monthlyVolumeUsd * 0.0081;
  const frontendCustomFeeUsd = input.monthlyVolumeUsd * (clampedCustomBps / 10_000);
  const creatorRoyaltyUsd = input.creatorMarketsVolumeUsd * 0.0022;
  const lpYieldUsd = (input.lpTvlUsd * (input.yieldApyPct / 100) * 0.6) / 12;
  const oracleBountyUsd = (input.oracleResolutionsPerMonth ?? 0) * 22.5;

  const totalMonthlyUsd =
    frontendBaseShareUsd +
    frontendCustomFeeUsd +
    creatorRoyaltyUsd +
    lpYieldUsd +
    oracleBountyUsd;

  const effectiveTakeRatePct =
    input.monthlyVolumeUsd > 0
      ? ((frontendBaseShareUsd + frontendCustomFeeUsd) / input.monthlyVolumeUsd) * 100
      : 0;

  return {
    frontendBaseShareUsd,
    frontendCustomFeeUsd,
    creatorRoyaltyUsd,
    lpYieldUsd,
    oracleBountyUsd,
    totalMonthlyUsd,
    totalMonthlyNgn: totalMonthlyUsd * ngnPerUsd,
    effectiveTakeRatePct,
  };
}
