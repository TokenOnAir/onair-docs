export type OutcomeSide = "YES" | "NO";

export type MarketOutcome = "UNRESOLVED" | "YES" | "NO" | "INVALID";

export interface FeeBreakdown {
  totalFee: bigint;
  baseFee: bigint;
  customFee: bigint;
  lpSpread: bigint;
  builderAmount: bigint;
  creatorAmount: bigint;
  lpAmount: bigint;
  oracleAmount: bigint;
  treasuryAmount: bigint;
}

export interface QuoteBuyResult {
  sharesOut: bigint;
  netCollateral: bigint;
  newYesReserve: bigint;
  newNoReserve: bigint;
  yesPriceAfterE6: bigint;
  noPriceAfterE6: bigint;
  fees: FeeBreakdown;
}

export interface QuoteSellResult {
  netCollateralOut: bigint;
  grossCollateralOut: bigint;
  newYesReserve: bigint;
  newNoReserve: bigint;
  yesPriceAfterE6: bigint;
  noPriceAfterE6: bigint;
  fees: FeeBreakdown;
}

export interface BuilderProfile {
  slug: string;
  builderId: `0x${string}`;
  payoutAddress: `0x${string}`;
  customFeeBps: number;
  active: boolean;
  metadataURI: string;
}

export interface BuilderEarningsInput {
  monthlyVolumeUsd: number;
  customFeeBps: number;
  creatorMarketsVolumeUsd: number;
  lpTvlUsd: number;
  yieldApyPct: number;
  oracleResolutionsPerMonth?: number;
  ngnPerUsd?: number;
}

export interface BuilderEarningsEstimate {
  frontendBaseShareUsd: number;
  frontendCustomFeeUsd: number;
  creatorRoyaltyUsd: number;
  lpYieldUsd: number;
  oracleBountyUsd: number;
  totalMonthlyUsd: number;
  totalMonthlyNgn: number;
  effectiveTakeRatePct: number;
}

export interface PredictionSlip {
  marketId: string;
  side: OutcomeSide;
  amountUsdt: number;
  builderSlug: string;
  tipsterNote?: string;
}

export type CryptoDepositRail = "bep20" | "base-usdt0" | "minipay" | "trc20";

export interface CryptoDepositInstruction {
  rail: CryptoDepositRail;
  label: string;
  networkName: string;
  tokenStandard: string;
  depositAddress: string;
  estimatedFeeUsd: number;
  minDepositUsd: number;
  minWithdrawUsd: number;
  maxDepositUsd: number;
  feeWaiverAboveUsd: number | null;
  recommended?: boolean;
  badge?: string;
  estimatedSeconds: number;
  routingNote: string;
  warning: string;
}

export interface ContractAddresses {
  usdt: `0x${string}`;
  yieldVault: `0x${string}`;
  builderRegistry: `0x${string}`;
  feeDistributor: `0x${string}`;
  oracleResolver: `0x${string}`;
  marketFactory: `0x${string}`;
  predictionRouter: `0x${string}`;
}
