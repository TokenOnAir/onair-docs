export const BUILDER_REGISTRY_ABI = [
  {
    type: "function",
    name: "registerBuilder",
    stateMutability: "nonpayable",
    inputs: [
      { name: "builderId", type: "bytes32" },
      { name: "payout", type: "address" },
      { name: "customFeeBps", type: "uint16" },
      { name: "metadataURI", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getBuilder",
    stateMutability: "view",
    inputs: [{ name: "builderId", type: "bytes32" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "owner", type: "address" },
          { name: "payout", type: "address" },
          { name: "customFeeBps", type: "uint16" },
          { name: "active", type: "bool" },
          { name: "registeredAt", type: "uint64" },
          { name: "metadataURI", type: "string" },
        ],
      },
    ],
  },
] as const;

const BUY_ORDER_TUPLE = {
  name: "order",
  type: "tuple",
  components: [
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

const SELL_ORDER_TUPLE = {
  name: "order",
  type: "tuple",
  components: [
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

const PERMIT_DATA_TUPLE = {
  name: "permitData",
  type: "tuple",
  components: [
    { name: "value", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "v", type: "uint8" },
    { name: "r", type: "bytes32" },
    { name: "s", type: "bytes32" },
  ],
} as const;

export const PREDICTION_ROUTER_ABI = [
  {
    type: "function",
    name: "nonces",
    stateMutability: "view",
    inputs: [{ name: "trader", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "domainSeparator",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "cancelNonce",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [{ name: "newNonce", type: "uint256" }],
  },
  {
    type: "function",
    name: "buyOutcome",
    stateMutability: "nonpayable",
    inputs: [
      { name: "market", type: "address" },
      { name: "isYes", type: "bool" },
      { name: "collateralIn", type: "uint256" },
      { name: "minSharesOut", type: "uint256" },
      { name: "builderId", type: "bytes32" },
    ],
    outputs: [{ name: "sharesOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "sellOutcome",
    stateMutability: "nonpayable",
    inputs: [
      { name: "market", type: "address" },
      { name: "isYes", type: "bool" },
      { name: "sharesIn", type: "uint256" },
      { name: "minCollateralOut", type: "uint256" },
      { name: "builderId", type: "bytes32" },
    ],
    outputs: [{ name: "netCollateralOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "buyOutcomeWithSig",
    stateMutability: "nonpayable",
    inputs: [
      BUY_ORDER_TUPLE,
      { name: "relayerFee", type: "uint256" },
      { name: "feeRecipient", type: "address" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [{ name: "sharesOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "buyOutcomeWithPermitAndSig",
    stateMutability: "nonpayable",
    inputs: [
      BUY_ORDER_TUPLE,
      { name: "relayerFee", type: "uint256" },
      { name: "feeRecipient", type: "address" },
      PERMIT_DATA_TUPLE,
      { name: "signature", type: "bytes" },
    ],
    outputs: [{ name: "sharesOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "batchBuyWithSig",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "orders",
        type: "tuple[]",
        components: BUY_ORDER_TUPLE.components,
      },
      { name: "relayerFees", type: "uint256[]" },
      { name: "feeRecipient", type: "address" },
      { name: "signatures", type: "bytes[]" },
    ],
    outputs: [{ name: "sharesOutList", type: "uint256[]" }],
  },
  {
    type: "function",
    name: "sellOutcomeWithSig",
    stateMutability: "nonpayable",
    inputs: [
      SELL_ORDER_TUPLE,
      { name: "relayerFee", type: "uint256" },
      { name: "feeRecipient", type: "address" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [{ name: "netToTrader", type: "uint256" }],
  },
] as const;

export const FEE_DISTRIBUTOR_ABI = [
  {
    type: "function",
    name: "claimable",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalVolumeByBuilder",
    stateMutability: "view",
    inputs: [{ name: "builderId", type: "bytes32" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalFeesByBuilder",
    stateMutability: "view",
    inputs: [{ name: "builderId", type: "bytes32" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "claim",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [{ name: "amount", type: "uint256" }],
  },
] as const;

export const OJA_MARKET_ABI = [
  {
    type: "function",
    name: "spreadBps",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint16" }],
  },
  {
    type: "function",
    name: "getPrices",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "yesPriceE6", type: "uint256" },
      { name: "noPriceE6", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "getQuotePrices",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "yesMidE6", type: "uint256" },
      { name: "yesAskE6", type: "uint256" },
      { name: "yesBidE6", type: "uint256" },
      { name: "noMidE6", type: "uint256" },
      { name: "noAskE6", type: "uint256" },
      { name: "noBidE6", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "quoteBuy",
    stateMutability: "view",
    inputs: [
      { name: "isYes", type: "bool" },
      { name: "collateralIn", type: "uint256" },
      { name: "builderId", type: "bytes32" },
    ],
    outputs: [
      { name: "sharesOut", type: "uint256" },
      { name: "totalFee", type: "uint256" },
      { name: "builderFee", type: "uint256" },
      { name: "customFee", type: "uint256" },
      { name: "lpSpread", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "redeem",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [{ name: "payout", type: "uint256" }],
  },
  {
    type: "function",
    name: "addLiquidity",
    stateMutability: "nonpayable",
    inputs: [
      { name: "collateralIn", type: "uint256" },
      { name: "minLpSharesOut", type: "uint256" },
    ],
    outputs: [{ name: "lpSharesOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "claimLpFees",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [{ name: "amount", type: "uint256" }],
  },
  {
    type: "function",
    name: "withdrawResidualLiquidity",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [{ name: "residual", type: "uint256" }],
  },
  {
    type: "function",
    name: "pendingLpFees",
    stateMutability: "view",
    inputs: [{ name: "provider", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "lpShares",
    stateMutability: "view",
    inputs: [{ name: "provider", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalLpShares",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export const MARKET_FACTORY_ABI = [
  {
    type: "function",
    name: "defaultSpreadBps",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint16" }],
  },
  {
    type: "function",
    name: "createMarket",
    stateMutability: "nonpayable",
    inputs: [
      { name: "question", type: "string" },
      { name: "category", type: "string" },
      { name: "closeTime", type: "uint64" },
      { name: "seedLiquidity", type: "uint256" },
    ],
    outputs: [{ name: "marketAddress", type: "address" }],
  },
  {
    type: "function",
    name: "createMarketWithPricing",
    stateMutability: "nonpayable",
    inputs: [
      { name: "question", type: "string" },
      { name: "category", type: "string" },
      { name: "closeTime", type: "uint64" },
      { name: "seedLiquidity", type: "uint256" },
      { name: "initialYesBps", type: "uint16" },
      { name: "spreadBps_", type: "uint16" },
    ],
    outputs: [{ name: "marketAddress", type: "address" }],
  },
  {
    type: "function",
    name: "setMarketSpread",
    stateMutability: "nonpayable",
    inputs: [
      { name: "market", type: "address" },
      { name: "spreadBps_", type: "uint16" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getMarkets",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address[]" }],
  },
] as const;
