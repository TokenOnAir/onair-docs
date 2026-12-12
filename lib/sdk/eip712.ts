export const EIP712_DOMAIN_NAME = "OjaPredictRouter" as const;
export const EIP712_DOMAIN_VERSION = "1" as const;

export const BUY_ORDER_TYPES = {
  BuyOrder: [
    { name: "trader", type: "address" },
    { name: "market", type: "address" },
    { name: "isYes", type: "bool" },
    { name: "collateralIn", type: "uint256" },
    { name: "minSharesOut", type: "uint256" },
    { name: "builderId", type: "bytes32" },
    { name: "maxRelayerFee", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export const SELL_ORDER_TYPES = {
  SellOrder: [
    { name: "trader", type: "address" },
    { name: "market", type: "address" },
    { name: "isYes", type: "bool" },
    { name: "sharesIn", type: "uint256" },
    { name: "minCollateralOut", type: "uint256" },
    { name: "builderId", type: "bytes32" },
    { name: "maxRelayerFee", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export interface BuyOrderMessage {
  trader: `0x${string}`;
  market: `0x${string}`;
  isYes: boolean;
  collateralIn: bigint;
  minSharesOut: bigint;
  builderId: `0x${string}`;
  maxRelayerFee: bigint;
  nonce: bigint;
  deadline: bigint;
}

export interface SellOrderMessage {
  trader: `0x${string}`;
  market: `0x${string}`;
  isYes: boolean;
  sharesIn: bigint;
  minCollateralOut: bigint;
  builderId: `0x${string}`;
  maxRelayerFee: bigint;
  nonce: bigint;
  deadline: bigint;
}

export interface PermitDataMessage {
  value: bigint;
  deadline: bigint;
  v: number;
  r: `0x${string}`;
  s: `0x${string}`;
}

export function buildRouterDomain(chainId: number, verifyingContract: `0x${string}`) {
  return {
    name: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId,
    verifyingContract,
  } as const;
}

export function buildBuyOrderTypedData(params: {
  chainId: number;
  routerAddress: `0x${string}`;
  order: BuyOrderMessage;
}) {
  return {
    domain: buildRouterDomain(params.chainId, params.routerAddress),
    types: BUY_ORDER_TYPES,
    primaryType: "BuyOrder" as const,
    message: params.order,
  };
}

export function buildSellOrderTypedData(params: {
  chainId: number;
  routerAddress: `0x${string}`;
  order: SellOrderMessage;
}) {
  return {
    domain: buildRouterDomain(params.chainId, params.routerAddress),
    types: SELL_ORDER_TYPES,
    primaryType: "SellOrder" as const,
    message: params.order,
  };
}
