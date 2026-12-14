export type OutcomeSide = "YES" | "NO";

export type MarketOutcome = "UNRESOLVED" | "YES" | "NO" | "INVALID";

export interface PredictionSlip {
  marketId: string;
  side: OutcomeSide;
  amountUsdt: number;
  builderSlug: string;
  tipsterNote?: string;
}
