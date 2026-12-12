import { encodeFunctionData } from "viem";
import {
  BUILDER_REGISTRY_ABI,
  FEE_DISTRIBUTOR_ABI,
  PREDICTION_ROUTER_ABI,
} from "./abis";
import { encodeBuilderId, encodeSlipCode } from "./builder";
import {
  buildBuyOrderTypedData,
  buildSellOrderTypedData,
  type BuyOrderMessage,
  type SellOrderMessage,
} from "./eip712";
import { quoteBuy, quoteSell } from "./math";
import type {
  ContractAddresses,
  PredictionSlip,
  QuoteBuyResult,
  QuoteSellResult,
} from "./types";

export interface OjaPredictClientConfig {
  builderSlug: string;
  customFeeBps?: number;
  chainId?: number;
  contracts?: Partial<ContractAddresses>;
}

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as const;

export class OjaPredictClient {
  public readonly builderSlug: string;
  public readonly builderId: `0x${string}`;
  public readonly customFeeBps: number;
  public readonly chainId: number;
  public readonly contracts: ContractAddresses;

  constructor(config: OjaPredictClientConfig) {
    this.builderSlug = config.builderSlug.trim().toLowerCase();
    this.builderId = encodeBuilderId(this.builderSlug);
    this.customFeeBps = Math.max(0, Math.min(150, config.customFeeBps ?? 75));
    this.chainId = config.chainId ?? 84532;
    this.contracts = {
      usdt: config.contracts?.usdt ?? ZERO_ADDR,
      yieldVault: config.contracts?.yieldVault ?? ZERO_ADDR,
      builderRegistry: config.contracts?.builderRegistry ?? ZERO_ADDR,
      feeDistributor: config.contracts?.feeDistributor ?? ZERO_ADDR,
      oracleResolver: config.contracts?.oracleResolver ?? ZERO_ADDR,
      marketFactory: config.contracts?.marketFactory ?? ZERO_ADDR,
      predictionRouter: config.contracts?.predictionRouter ?? ZERO_ADDR,
    };
  }

  quoteBuy(params: {
    yesReserve: bigint;
    noReserve: bigint;
    isYes: boolean;
    collateralIn: bigint;
  }): QuoteBuyResult {
    return quoteBuy({
      ...params,
      customFeeBps: BigInt(this.customFeeBps),
      hasActiveBuilder: true,
    });
  }

  quoteSell(params: {
    yesReserve: bigint;
    noReserve: bigint;
    isYes: boolean;
    sharesIn: bigint;
  }): QuoteSellResult {
    return quoteSell({
      ...params,
      customFeeBps: BigInt(this.customFeeBps),
      hasActiveBuilder: true,
    });
  }

  encodeBuyTx(params: {
    market: `0x${string}`;
    isYes: boolean;
    collateralIn: bigint;
    minSharesOut: bigint;
  }): { to: `0x${string}`; data: `0x${string}` } {
    return {
      to: this.contracts.predictionRouter,
      data: encodeFunctionData({
        abi: PREDICTION_ROUTER_ABI,
        functionName: "buyOutcome",
        args: [
          params.market,
          params.isYes,
          params.collateralIn,
          params.minSharesOut,
          this.builderId,
        ],
      }),
    };
  }

  encodeSellTx(params: {
    market: `0x${string}`;
    isYes: boolean;
    sharesIn: bigint;
    minCollateralOut: bigint;
  }): { to: `0x${string}`; data: `0x${string}` } {
    return {
      to: this.contracts.predictionRouter,
      data: encodeFunctionData({
        abi: PREDICTION_ROUTER_ABI,
        functionName: "sellOutcome",
        args: [
          params.market,
          params.isYes,
          params.sharesIn,
          params.minCollateralOut,
          this.builderId,
        ],
      }),
    };
  }

  buildGaslessBuyTypedData(params: {
    trader: `0x${string}`;
    market: `0x${string}`;
    isYes: boolean;
    collateralIn: bigint;
    minSharesOut: bigint;
    maxRelayerFee: bigint;
    nonce: bigint;
    deadline: bigint;
  }) {
    const order: BuyOrderMessage = {
      trader: params.trader,
      market: params.market,
      isYes: params.isYes,
      collateralIn: params.collateralIn,
      minSharesOut: params.minSharesOut,
      builderId: this.builderId,
      maxRelayerFee: params.maxRelayerFee,
      nonce: params.nonce,
      deadline: params.deadline,
    };
    return buildBuyOrderTypedData({
      chainId: this.chainId,
      routerAddress: this.contracts.predictionRouter,
      order,
    });
  }

  buildGaslessSellTypedData(params: {
    trader: `0x${string}`;
    market: `0x${string}`;
    isYes: boolean;
    sharesIn: bigint;
    minCollateralOut: bigint;
    maxRelayerFee: bigint;
    nonce: bigint;
    deadline: bigint;
  }) {
    const order: SellOrderMessage = {
      trader: params.trader,
      market: params.market,
      isYes: params.isYes,
      sharesIn: params.sharesIn,
      minCollateralOut: params.minCollateralOut,
      builderId: this.builderId,
      maxRelayerFee: params.maxRelayerFee,
      nonce: params.nonce,
      deadline: params.deadline,
    };
    return buildSellOrderTypedData({
      chainId: this.chainId,
      routerAddress: this.contracts.predictionRouter,
      order,
    });
  }

  encodeBuyWithSigTx(params: {
    order: BuyOrderMessage;
    relayerFee: bigint;
    feeRecipient: `0x${string}`;
    signature: `0x${string}`;
  }): { to: `0x${string}`; data: `0x${string}` } {
    return {
      to: this.contracts.predictionRouter,
      data: encodeFunctionData({
        abi: PREDICTION_ROUTER_ABI,
        functionName: "buyOutcomeWithSig",
        args: [params.order, params.relayerFee, params.feeRecipient, params.signature],
      }),
    };
  }

  encodeSellWithSigTx(params: {
    order: SellOrderMessage;
    relayerFee: bigint;
    feeRecipient: `0x${string}`;
    signature: `0x${string}`;
  }): { to: `0x${string}`; data: `0x${string}` } {
    return {
      to: this.contracts.predictionRouter,
      data: encodeFunctionData({
        abi: PREDICTION_ROUTER_ABI,
        functionName: "sellOutcomeWithSig",
        args: [params.order, params.relayerFee, params.feeRecipient, params.signature],
      }),
    };
  }

  encodeRegisterBuilderTx(params: {
    payoutAddress: `0x${string}`;
    customFeeBps?: number;
    metadataURI?: string;
  }): { to: `0x${string}`; data: `0x${string}` } {
    const fee = Math.max(0, Math.min(150, params.customFeeBps ?? this.customFeeBps));
    return {
      to: this.contracts.builderRegistry,
      data: encodeFunctionData({
        abi: BUILDER_REGISTRY_ABI,
        functionName: "registerBuilder",
        args: [
          this.builderId,
          params.payoutAddress,
          fee,
          params.metadataURI ?? `ipfs://ojapredict/builders/${this.builderSlug}.json`,
        ],
      }),
    };
  }

  encodeClaimFeesTx(): { to: `0x${string}`; data: `0x${string}` } {
    return {
      to: this.contracts.feeDistributor,
      data: encodeFunctionData({
        abi: FEE_DISTRIBUTOR_ABI,
        functionName: "claim",
        args: [],
      }),
    };
  }

  createShareableSlip(params: Omit<PredictionSlip, "builderSlug">): string {
    return encodeSlipCode({
      ...params,
      builderSlug: this.builderSlug,
    });
  }

  generateSdkSnippet(): string {
    return `import { OjaPredictClient } from "@ojapredict/sdk";

const client = new OjaPredictClient({
  builderSlug: "${this.builderSlug}",
  customFeeBps: ${this.customFeeBps}, // earns ${(0.81 + this.customFeeBps / 100).toFixed(2)}% USDT on every trade
  chainId: 8453, // Base Mainnet (USDT0)
});

// Quote first, then protect the trader with a slippage limit (1% here).
// Never send minSharesOut: 0n — it lets bots sandwich your users' orders.
const quote = client.quoteBuy({ yesReserve, noReserve, isYes: true, collateralIn: 5_000_000n });
const tx = client.encodeBuyTx({
  market: MARKET_ADDRESS,
  isYes: true,
  collateralIn: 5_000_000n, // $5 USDT (~₦7,750)
  minSharesOut: (quote.sharesOut * 99n) / 100n,
});`;
  }

  generateTelegramSnippet(): string {
    return `// Telegram Mini App / Bot Handler (Grammy / Telegraf + OjaPredict SDK)
bot.command("bet", async (ctx) => {
  const slip = client.createShareableSlip({
    marketId: "epl-arsenal-chelsea",
    side: "YES",
    amountUsdt: 5,
    tipsterNote: "Arsenal to win at Emirates — cash out live anytime.",
  });

  await ctx.reply(\`Call published via @${this.builderSlug}:\\nhttps://YOUR_APP_DOMAIN/slip/\${slip}\`);
});`;
  }
}
