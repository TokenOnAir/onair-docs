import type { CryptoDepositInstruction, CryptoDepositRail } from "./types";

const CRYPTO_RAILS: Record<
  CryptoDepositRail,
  Omit<CryptoDepositInstruction, "depositAddress"> & { addressPrefix: string }
> = {
  bep20: {
    rail: "bep20",
    label: "BEP-20 (BNB Chain)",
    networkName: "BNB Smart Chain (BEP-20)",
    tokenStandard: "USDT (BEP-20)",
    estimatedFeeUsd: 0.05,
    minDepositUsd: 2,
    minWithdrawUsd: 2,
    maxDepositUsd: 10_000,
    feeWaiverAboveUsd: null,
    recommended: true,
    badge: "Recommended",
    estimatedSeconds: 20,
    routingNote: "Cheapest Binance & Bybit rail — sub-10¢ gas, settled to Base USDT0.",
    warning: "Confirm network is BNB Smart Chain (BEP-20) before withdrawing from Binance or Bybit.",
    addressPrefix: "0x",
  },
  "base-usdt0": {
    rail: "base-usdt0",
    label: "Base L2 (USDT0)",
    networkName: "Base Mainnet (Chain ID 8453)",
    tokenStandard: "USDT0 (Omnichain Tether)",
    estimatedFeeUsd: 0.01,
    minDepositUsd: 1,
    minWithdrawUsd: 1,
    maxDepositUsd: 10_000,
    feeWaiverAboveUsd: null,
    recommended: true,
    badge: "Native · Instant",
    estimatedSeconds: 2,
    routingNote: "Native protocol settlement — zero bridge fee, sub-cent gas.",
    warning: "Send USDT0 or bridged USDT strictly on Base L2 (Chain ID 8453).",
    addressPrefix: "0x",
  },
  minipay: {
    rail: "minipay",
    label: "Opera MiniPay",
    networkName: "Celo / Opera MiniPay",
    tokenStandard: "USDT / cUSD -> Base USDT0",
    estimatedFeeUsd: 0.01,
    minDepositUsd: 1,
    minWithdrawUsd: 1,
    maxDepositUsd: 10_000,
    feeWaiverAboveUsd: null,
    badge: "Phone wallet",
    estimatedSeconds: 10,
    routingNote: "Phone-number wallet for Opera Mini users — sub-cent gas.",
    warning: "Approve inside Opera MiniPay mobile browser to route funds to your Base smart account.",
    addressPrefix: "0x",
  },
  trc20: {
    rail: "trc20",
    label: "TRC-20 (TRON)",
    networkName: "TRON Mainnet (TRC-20)",
    tokenStandard: "USDT (TRC-20)",
    estimatedFeeUsd: 1.5,
    minDepositUsd: 15,
    minWithdrawUsd: 15,
    maxDepositUsd: 10_000,
    feeWaiverAboveUsd: 250,
    badge: "$15 min",
    estimatedSeconds: 60,
    routingNote:
      "Pooled TRON treasury with Energy Rental + batch USDT0 Legacy Mesh rebalancing. Deposits ≥ $250 waive the $1.50 fee; use BEP-20 or Base for smaller amounts.",
    warning: "Send only TRC-20 USDT on TRON. Sending BEP-20 or ERC-20 tokens to this address causes permanent loss.",
    addressPrefix: "T",
  },
};

export function listCryptoDepositRails(): CryptoDepositInstruction[] {
  return (Object.keys(CRYPTO_RAILS) as CryptoDepositRail[]).map((rail) =>
    getCryptoDepositInstruction(rail, "0x70997970C51812dc3A010C7d01b50e0d17dc79C8")
  );
}

export function getCryptoDepositInstruction(
  rail: CryptoDepositRail,
  walletAddress: `0x${string}`
): CryptoDepositInstruction {
  const cfg = CRYPTO_RAILS[rail];
  const depositAddress =
    rail === "trc20"
      ? `TX9mK4vP${walletAddress.slice(2, 10).toUpperCase()}8nQ2wR7Lp3Z9s`
      : walletAddress;

  return {
    rail: cfg.rail,
    label: cfg.label,
    networkName: cfg.networkName,
    tokenStandard: cfg.tokenStandard,
    depositAddress,
    estimatedFeeUsd: cfg.estimatedFeeUsd,
    minDepositUsd: cfg.minDepositUsd,
    minWithdrawUsd: cfg.minWithdrawUsd,
    maxDepositUsd: cfg.maxDepositUsd,
    feeWaiverAboveUsd: cfg.feeWaiverAboveUsd,
    recommended: cfg.recommended,
    badge: cfg.badge,
    estimatedSeconds: cfg.estimatedSeconds,
    routingNote: cfg.routingNote,
    warning: cfg.warning,
  };
}

export function calculateCryptoRailFee(
  rail: CryptoDepositRail,
  amountUsd: number,
  direction: "deposit" | "withdraw" = "deposit"
): number {
  const cfg = CRYPTO_RAILS[rail];
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    return cfg.estimatedFeeUsd;
  }
  if (direction === "deposit" && cfg.feeWaiverAboveUsd !== null && amountUsd >= cfg.feeWaiverAboveUsd) {
    return 0;
  }
  return cfg.estimatedFeeUsd;
}
