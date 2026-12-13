import {
  OnAirClient,
  buildBuyOrderTypedData,
  buildSellOrderTypedData,
  calculateCryptoRailFee,
  computeFeeSplit,
  decodeSlipCode,
  encodeBuilderId,
  encodeSlipCode,
  getCryptoDepositInstruction,
  getQuotedPrices,
  isValidBuilderSlug,
  listCryptoDepositRails,
  normalizeEvmAddress,
  quoteBuy,
  quotePoolBuy,
  quotePoolSell,
  quoteSell,
  sanitizeDisplayText,
  simulateMonthlyBuilderEarnings,
  withSlippage,
  type CryptoDepositRail,
} from '@/lib/sdk';

export type FieldType = 'text' | 'amount' | 'integer' | 'number' | 'select' | 'boolean';

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  defaultValue: string;
  hint?: string;
  options?: Array<{ value: string; label: string }>;
  /** Wide fields (addresses, notes) take the full row. */
  wide?: boolean;
}

export type Values = Record<string, string>;

export interface PlaygroundFunction {
  id: string;
  group: 'Pool markets' | 'Addresses and links' | 'Deposit and withdraw' | 'Older quote math' | 'Older signed orders';
  name: string;
  summary: string;
  docHref: string;
  fields: Field[];
  /** Throws an Error with a message fit to show beside the form. */
  run: (v: Values) => unknown;
  /** The equivalent code a developer would write. */
  code: (v: Values) => string;
}

// ---------------------------------------------------------------- parsing

export class InputError extends Error {}

/** "12.5" USDT -> 12500000n (6 decimals, as in the older API). */
function usdt(v: Values, name: string, label: string): bigint {
  const raw = (v[name] ?? '').trim().replace(/,/g, '');
  if (!/^\d{1,12}(\.\d{0,6})?$/.test(raw)) {
    throw new InputError(`${label} must be a number with up to 6 decimals, for example 50 or 12.5.`);
  }
  const [whole, frac = ''] = raw.split('.');
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0'));
}

/** "12.5" -> 12500000000000000000n (18 decimals, as on BNB Chain). */
function usdt18(v: Values, name: string, label: string): bigint {
  const raw = (v[name] ?? '').trim().replace(/,/g, '');
  if (!/^\d{1,12}(\.\d{0,18})?$/.test(raw)) {
    throw new InputError(`${label} must be a number, for example 50 or 12.5.`);
  }
  const [whole, frac = ''] = raw.split('.');
  return BigInt(whole) * 10n ** 18n + BigInt(frac.padEnd(18, '0'));
}

function integer(v: Values, name: string, label: string, min: number, max: number): number {
  const raw = (v[name] ?? '').trim();
  if (!/^\d{1,15}$/.test(raw)) throw new InputError(`${label} must be a whole number.`);
  const n = Number(raw);
  if (n < min || n > max) throw new InputError(`${label} must be between ${min} and ${max}.`);
  return n;
}

function bigUint(v: Values, name: string, label: string): bigint {
  const raw = (v[name] ?? '').trim();
  if (!/^\d{1,60}$/.test(raw)) throw new InputError(`${label} must be a whole number, zero or more.`);
  return BigInt(raw);
}

function decimal(v: Values, name: string, label: string, min = 0, max = 1e12): number {
  const raw = (v[name] ?? '').trim().replace(/,/g, '');
  if (!/^\d{1,13}(\.\d{0,6})?$/.test(raw)) throw new InputError(`${label} must be a number.`);
  const n = Number(raw);
  if (n < min || n > max) throw new InputError(`${label} must be between ${min} and ${max}.`);
  return n;
}

function address(v: Values, name: string, label: string): `0x${string}` {
  const out = normalizeEvmAddress(v[name] ?? '');
  if (!out) {
    throw new InputError(
      `${label} is not a valid address. It should start with 0x and be 42 characters. Mixed-case addresses must have a correct checksum.`,
    );
  }
  return out;
}

function slug(v: Values, name = 'builderSlug'): string {
  const s = (v[name] ?? '').trim().toLowerCase();
  if (!isValidBuilderSlug(s)) {
    throw new InputError(
      'Builder handle must be 3 to 32 characters: lowercase letters, digits and single hyphens, starting and ending with a letter or digit.',
    );
  }
  return s;
}

const bool = (v: Values, name: string) => v[name] === 'true';

/** 12500000n -> "12_500_000n" for readable snippets. */
function big(n: bigint): string {
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '_')}n`;
}

/** Best effort: show what the user typed, even when it is not valid yet. */
function tryBig(fn: () => bigint, fallback = '0n'): string {
  try {
    return big(fn());
  } catch {
    return fallback;
  }
}

const str = (s: string) => JSON.stringify(s);

/** A whole-number literal for snippets; anything else becomes 0. */
const int = (raw: string | undefined) => (/^\d{1,60}$/.test((raw ?? '').trim()) ? (raw ?? '').trim() : '0');

/** A decimal literal for snippets; anything else becomes 0. */
const num = (raw: string | undefined) => {
  const t = (raw ?? '').trim().replace(/,/g, '');
  return /^\d{1,13}(\.\d{1,6})?$/.test(t) ? t : '0';
};

// ---------------------------------------------------------------- fields

const RESERVE_FIELDS: Field[] = [
  { name: 'yesReserve', label: 'Yes reserve (USDT)', type: 'amount', defaultValue: '1000', hint: 'Pool reserve of Yes shares.' },
  { name: 'noReserve', label: 'No reserve (USDT)', type: 'amount', defaultValue: '1000', hint: 'Equal reserves mean a 50% chance.' },
];

const SIDE_FIELD: Field = {
  name: 'isYes',
  label: 'Outcome',
  type: 'select',
  defaultValue: 'true',
  options: [
    { value: 'true', label: 'Yes' },
    { value: 'false', label: 'No' },
  ],
};

const FEE_FIELDS: Field[] = [
  { name: 'customFeeBps', label: 'Builder extra fee (bps)', type: 'integer', defaultValue: '0', hint: '0 to 150. 100 bps is 1%.' },
  { name: 'hasActiveBuilder', label: 'Routed by an active builder', type: 'boolean', defaultValue: 'false' },
  { name: 'spreadBps', label: 'Spread per side (bps)', type: 'integer', defaultValue: '50', hint: '50 to 500.' },
];

const RAIL_FIELD: Field = {
  name: 'rail',
  label: 'Network',
  type: 'select',
  defaultValue: 'bep20',
  options: [
    { value: 'bep20', label: 'BNB Chain (bep20)' },
    { value: 'base-usdt0', label: 'Base (base-usdt0)' },
    { value: 'minipay', label: 'MiniPay (minipay)' },
    { value: 'trc20', label: 'TRON (trc20)' },
  ],
};

const ROUTER_DEFAULT = '0x1111111111111111111111111111111111111111';
const MARKET_DEFAULT = '0x4444444444444444444444444444444444444444';
const TRADER_DEFAULT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

const ORDER_COMMON_FIELDS: Field[] = [
  {
    name: 'chainId',
    label: 'Chain',
    type: 'select',
    defaultValue: '97',
    options: [
      { value: '97', label: 'BNB Chain testnet (97)' },
      { value: '56', label: 'BNB Chain (56)' },
      { value: '84532', label: 'Base Sepolia (84532)' },
      { value: '8453', label: 'Base (8453)' },
    ],
  },
  SIDE_FIELD,
  { name: 'routerAddress', label: 'Router address', type: 'text', defaultValue: ROUTER_DEFAULT, wide: true, hint: 'PredictionRouter on the chosen chain. The default is an example address.' },
  { name: 'trader', label: 'Trader address', type: 'text', defaultValue: TRADER_DEFAULT, wide: true },
  { name: 'market', label: 'Market address', type: 'text', defaultValue: MARKET_DEFAULT, wide: true },
];

const ORDER_TAIL_FIELDS: Field[] = [
  { name: 'builderSlug', label: 'Builder handle', type: 'text', defaultValue: 'lagos-footy-bot' },
  { name: 'maxRelayerFee', label: 'Max relayer fee (USDT)', type: 'amount', defaultValue: '0.01' },
  { name: 'nonce', label: 'Nonce', type: 'integer', defaultValue: '0' },
  { name: 'deadline', label: 'Deadline (Unix seconds)', type: 'integer', defaultValue: '1900000000' },
];

const POOL_FIELDS: Field[] = [
  { name: 'pot', label: 'Pot (USDT)', type: 'amount', defaultValue: '150', hint: 'All the money in the market.' },
  { name: 'feeBps', label: 'Trading fee (bps)', type: 'integer', defaultValue: '180', hint: '180 bps is 1.8%.' },
  { name: 'yesShares', label: 'Yes shares', type: 'amount', defaultValue: '106.06601717798212866' },
  { name: 'noShares', label: 'No shares', type: 'amount', defaultValue: '106.06601717798212866', hint: 'Equal shares mean a 50% chance.' },
  SIDE_FIELD,
];

function poolState(v: Values) {
  return {
    pot: usdt18(v, 'pot', 'Pot'),
    yesShares: usdt18(v, 'yesShares', 'Yes shares'),
    noShares: usdt18(v, 'noShares', 'No shares'),
    feeBps: integer(v, 'feeBps', 'Trading fee', 0, 1000),
  };
}

function poolStateCode(v: Values): string {
  return `// Read these from the market contract. Amounts have 18 decimals on BNB Chain.
const pool = {
  pot: ${tryBig(() => usdt18(v, 'pot', ''))},
  yesShares: ${tryBig(() => usdt18(v, 'yesShares', ''))},
  noShares: ${tryBig(() => usdt18(v, 'noShares', ''))},
  feeBps: ${int(v.feeBps)},
};`;
}

function feeArgs(v: Values) {
  return {
    customFeeBps: BigInt(integer(v, 'customFeeBps', 'Builder extra fee', 0, 100_000)),
    hasActiveBuilder: bool(v, 'hasActiveBuilder'),
    spreadBps: BigInt(integer(v, 'spreadBps', 'Spread', 0, 100_000)),
  };
}

function feeArgsCode(v: Values, indent = '  '): string {
  return [
    `${indent}customFeeBps: ${int(v.customFeeBps)}n,`,
    `${indent}hasActiveBuilder: ${bool(v, 'hasActiveBuilder')},`,
    `${indent}spreadBps: ${int(v.spreadBps)}n,`,
  ].join('\n');
}

// ------------------------------------------------------------- functions

const ALL_FUNCTIONS: PlaygroundFunction[] = [
  {
    id: 'pool-quote-buy',
    group: 'Pool markets',
    name: 'quotePoolBuy',
    summary: 'What a buy gets in a pool market: shares, the fee, the payout if that side wins, and the new chance of Yes.',
    docHref: '/docs/developers/pool#quotepoolbuy',
    fields: [...POOL_FIELDS, { name: 'amountIn', label: 'Amount to spend (USDT)', type: 'amount', defaultValue: '5' }],
    run: (v) => {
      const quote = quotePoolBuy(poolState(v), bool(v, 'isYes'), usdt18(v, 'amountIn', 'Amount to spend'));
      return { ...quote, minShares: withSlippage(quote.shares) };
    },
    code: (v) => `import { quotePoolBuy, withSlippage } from "@tokenonair/sdk";

${poolStateCode(v)}

const quote = quotePoolBuy(pool, ${bool(v, 'isYes')}, ${tryBig(() => usdt18(v, 'amountIn', ''))});

// Accept at most 2% fewer shares if the price moves.
const minShares = withSlippage(quote.shares);

console.log({ ...quote, minShares });`,
  },
  {
    id: 'pool-quote-sell',
    group: 'Pool markets',
    name: 'quotePoolSell',
    summary: 'What a seller receives from a pool market after the fee, and the new chance of Yes.',
    docHref: '/docs/developers/pool#quotepoolsell',
    fields: [...POOL_FIELDS, { name: 'shares', label: 'Shares to sell', type: 'amount', defaultValue: '10' }],
    run: (v) => {
      const quote = quotePoolSell(poolState(v), bool(v, 'isYes'), usdt18(v, 'shares', 'Shares to sell'));
      return { ...quote, minAmountOut: withSlippage(quote.amountOut) };
    },
    code: (v) => `import { quotePoolSell, withSlippage } from "@tokenonair/sdk";

${poolStateCode(v)}

const quote = quotePoolSell(pool, ${bool(v, 'isYes')}, ${tryBig(() => usdt18(v, 'shares', ''))});

// Accept at most 2% less USDT if the price moves.
const minAmountOut = withSlippage(quote.amountOut);

console.log({ ...quote, minAmountOut });`,
  },
  {
    id: 'quote-buy',
    group: 'Older quote math',
    name: 'quoteBuy',
    summary: 'How many shares a buy returns, the fees taken, and the price after the trade.',
    docHref: '/docs/developers/math#quotebuy',
    fields: [
      ...RESERVE_FIELDS,
      SIDE_FIELD,
      { name: 'collateralIn', label: 'Amount to spend (USDT)', type: 'amount', defaultValue: '50' },
      ...FEE_FIELDS,
    ],
    run: (v) =>
      quoteBuy({
        yesReserve: usdt(v, 'yesReserve', 'Yes reserve'),
        noReserve: usdt(v, 'noReserve', 'No reserve'),
        isYes: bool(v, 'isYes'),
        collateralIn: usdt(v, 'collateralIn', 'Amount to spend'),
        ...feeArgs(v),
      }),
    code: (v) => `import { quoteBuy } from "@tokenonair/sdk";

// Amounts are USDT in 6-decimal base units: 1 USDT = 1_000_000n.
const quote = quoteBuy({
  yesReserve: ${tryBig(() => usdt(v, 'yesReserve', ''))},
  noReserve: ${tryBig(() => usdt(v, 'noReserve', ''))},
  isYes: ${bool(v, 'isYes')},
  collateralIn: ${tryBig(() => usdt(v, 'collateralIn', ''))},
${feeArgsCode(v)}
});

console.log(quote.sharesOut, quote.fees.totalFee, quote.yesPriceAfterE6);`,
  },
  {
    id: 'quote-sell',
    group: 'Older quote math',
    name: 'quoteSell',
    summary: 'How much USDT a sale of shares returns after fees, and the price after the trade.',
    docHref: '/docs/developers/math#quotesell',
    fields: [
      ...RESERVE_FIELDS,
      SIDE_FIELD,
      { name: 'sharesIn', label: 'Shares to sell', type: 'amount', defaultValue: '40', hint: 'Shares use the same 6 decimals as USDT.' },
      ...FEE_FIELDS,
    ],
    run: (v) =>
      quoteSell({
        yesReserve: usdt(v, 'yesReserve', 'Yes reserve'),
        noReserve: usdt(v, 'noReserve', 'No reserve'),
        isYes: bool(v, 'isYes'),
        sharesIn: usdt(v, 'sharesIn', 'Shares to sell'),
        ...feeArgs(v),
      }),
    code: (v) => `import { quoteSell } from "@tokenonair/sdk";

const quote = quoteSell({
  yesReserve: ${tryBig(() => usdt(v, 'yesReserve', ''))},
  noReserve: ${tryBig(() => usdt(v, 'noReserve', ''))},
  isYes: ${bool(v, 'isYes')},
  sharesIn: ${tryBig(() => usdt(v, 'sharesIn', ''))},
${feeArgsCode(v)}
});

console.log(quote.netCollateralOut, quote.fees.totalFee);`,
  },
  {
    id: 'quoted-prices',
    group: 'Older quote math',
    name: 'getQuotedPrices',
    summary: 'Mid, ask and bid prices for both outcomes from the pool reserves.',
    docHref: '/docs/developers/math#getquotedprices',
    fields: [...RESERVE_FIELDS, { name: 'spreadBps', label: 'Spread per side (bps)', type: 'integer', defaultValue: '50', hint: '50 to 500.' }],
    run: (v) =>
      getQuotedPrices(
        usdt(v, 'yesReserve', 'Yes reserve'),
        usdt(v, 'noReserve', 'No reserve'),
        BigInt(integer(v, 'spreadBps', 'Spread', 0, 100_000)),
      ),
    code: (v) => `import { getQuotedPrices } from "@tokenonair/sdk";

// Prices are scaled by 1e6: 505_000n means 50.5 cents.
const prices = getQuotedPrices(${tryBig(() => usdt(v, 'yesReserve', ''))}, ${tryBig(() => usdt(v, 'noReserve', ''))}, ${int(v.spreadBps)}n);

console.log(prices.yesAskE6, prices.yesBidE6, prices.spreadCents);`,
  },
  {
    id: 'fee-split',
    group: 'Older quote math',
    name: 'computeFeeSplit',
    summary: 'Splits the fee on a trade between builder, market creator, liquidity providers, oracle and treasury.',
    docHref: '/docs/developers/math#computefeesplit',
    fields: [{ name: 'grossAmount', label: 'Trade size (USDT)', type: 'amount', defaultValue: '100' }, ...FEE_FIELDS],
    run: (v) => {
      const a = feeArgs(v);
      return computeFeeSplit(usdt(v, 'grossAmount', 'Trade size'), a.customFeeBps, a.hasActiveBuilder, a.spreadBps);
    },
    code: (v) => `import { computeFeeSplit } from "@tokenonair/sdk";

const split = computeFeeSplit(
  ${tryBig(() => usdt(v, 'grossAmount', ''))}, // gross trade amount
  ${int(v.customFeeBps)}n, // builder extra fee in bps
  ${bool(v, 'hasActiveBuilder')}, // routed by an active builder
  ${int(v.spreadBps)}n, // spread per side in bps
);

console.log(split.totalFee, split.builderAmount, split.treasuryAmount);`,
  },
  {
    id: 'builder-earnings',
    group: 'Older quote math',
    name: 'simulateMonthlyBuilderEarnings',
    summary: 'A rough monthly earnings estimate for an app that routes trades to OnAir.',
    docHref: '/docs/developers/math#simulatemonthlybuilderearnings',
    fields: [
      { name: 'monthlyVolumeUsd', label: 'Monthly volume through your app (USD)', type: 'number', defaultValue: '250000' },
      { name: 'customFeeBps', label: 'Your extra fee (bps)', type: 'integer', defaultValue: '75', hint: 'Clamped to 0 to 150.' },
      { name: 'creatorMarketsVolumeUsd', label: 'Volume on markets you created (USD)', type: 'number', defaultValue: '100000' },
      { name: 'lpTvlUsd', label: 'Liquidity you provide (USD)', type: 'number', defaultValue: '20000' },
      { name: 'yieldApyPct', label: 'Vault yield (% a year)', type: 'number', defaultValue: '5' },
      { name: 'oracleResolutionsPerMonth', label: 'Markets you resolve a month', type: 'integer', defaultValue: '4' },
      { name: 'ngnPerUsd', label: 'Naira per US dollar', type: 'number', defaultValue: '1400' },
    ],
    run: (v) =>
      simulateMonthlyBuilderEarnings({
        monthlyVolumeUsd: decimal(v, 'monthlyVolumeUsd', 'Monthly volume'),
        customFeeBps: integer(v, 'customFeeBps', 'Your extra fee', 0, 100_000),
        creatorMarketsVolumeUsd: decimal(v, 'creatorMarketsVolumeUsd', 'Creator volume'),
        lpTvlUsd: decimal(v, 'lpTvlUsd', 'Liquidity'),
        yieldApyPct: decimal(v, 'yieldApyPct', 'Vault yield', 0, 1000),
        oracleResolutionsPerMonth: integer(v, 'oracleResolutionsPerMonth', 'Resolutions', 0, 100_000),
        ngnPerUsd: decimal(v, 'ngnPerUsd', 'Naira per dollar', 1, 1e7),
      }),
    code: (v) => `import { simulateMonthlyBuilderEarnings } from "@tokenonair/sdk";

const estimate = simulateMonthlyBuilderEarnings({
  monthlyVolumeUsd: ${num(v.monthlyVolumeUsd)},
  customFeeBps: ${int(v.customFeeBps)},
  creatorMarketsVolumeUsd: ${num(v.creatorMarketsVolumeUsd)},
  lpTvlUsd: ${num(v.lpTvlUsd)},
  yieldApyPct: ${num(v.yieldApyPct)},
  oracleResolutionsPerMonth: ${int(v.oracleResolutionsPerMonth)},
  ngnPerUsd: ${num(v.ngnPerUsd)},
});

console.log(estimate.totalMonthlyUsd, estimate.totalMonthlyNgn);`,
  },

  {
    id: 'rail-fee',
    group: 'Deposit and withdraw',
    name: 'calculateCryptoRailFee',
    summary: 'The network fee for a deposit or withdrawal, with what arrives after the fee.',
    docHref: '/docs/developers/ramp#calculatecryptorailfee',
    fields: [
      RAIL_FIELD,
      { name: 'amountUsd', label: 'Amount (USD)', type: 'number', defaultValue: '100' },
      {
        name: 'direction',
        label: 'Direction',
        type: 'select',
        defaultValue: 'deposit',
        options: [
          { value: 'deposit', label: 'Deposit' },
          { value: 'withdraw', label: 'Withdraw' },
        ],
      },
    ],
    run: (v) => {
      const rail = v.rail as CryptoDepositRail;
      const amountUsd = decimal(v, 'amountUsd', 'Amount');
      const direction = v.direction === 'withdraw' ? 'withdraw' : 'deposit';
      const feeUsd = calculateCryptoRailFee(rail, amountUsd, direction);
      const info = listCryptoDepositRails().find((r) => r.rail === rail)!;
      const minimumUsd = direction === 'deposit' ? info.minDepositUsd : info.minWithdrawUsd;
      return {
        feeUsd,
        arrivesUsd: Math.max(0, Math.round((amountUsd - feeUsd) * 100) / 100),
        minimumUsd,
        meetsMinimum: amountUsd >= minimumUsd,
        feeWaiverAboveUsd: info.feeWaiverAboveUsd,
      };
    },
    code: (v) => {
      const direction = v.direction === 'withdraw' ? 'withdraw' : 'deposit';
      const min = direction === 'deposit' ? 'minDepositUsd' : 'minWithdrawUsd';
      return `import { calculateCryptoRailFee, listCryptoDepositRails } from "@tokenonair/sdk";

const rail = ${str(v.rail)};
const amountUsd = ${num(v.amountUsd)};

const feeUsd = calculateCryptoRailFee(rail, amountUsd, ${str(direction)});
const info = listCryptoDepositRails().find((r) => r.rail === rail)!;

console.log({
  feeUsd,
  arrivesUsd: Math.max(0, Math.round((amountUsd - feeUsd) * 100) / 100),
  minimumUsd: info.${min},
  meetsMinimum: amountUsd >= info.${min},
  feeWaiverAboveUsd: info.feeWaiverAboveUsd,
});`;
    },
  },
  {
    id: 'rails',
    group: 'Deposit and withdraw',
    name: 'listCryptoDepositRails',
    summary: 'Every supported network with its minimums, fee and expected time.',
    docHref: '/docs/developers/ramp#listcryptodepositrails',
    fields: [],
    run: () => listCryptoDepositRails(),
    code: () => `import { listCryptoDepositRails } from "@tokenonair/sdk";

for (const rail of listCryptoDepositRails()) {
  console.log(rail.rail, rail.minDepositUsd, rail.estimatedFeeUsd);
}`,
  },
  {
    id: 'rail-instruction',
    group: 'Deposit and withdraw',
    name: 'getCryptoDepositInstruction',
    summary: 'The name, minimum, fee and arrival time for one network. Deposit addresses are issued in the OnAir app, not by the SDK.',
    docHref: '/docs/developers/ramp#getcryptodepositinstruction',
    fields: [RAIL_FIELD, { name: 'walletAddress', label: 'Wallet address', type: 'text', defaultValue: TRADER_DEFAULT, wide: true }],
    run: (v) => getCryptoDepositInstruction(v.rail as CryptoDepositRail, address(v, 'walletAddress', 'Wallet address')),
    code: (v) => `import { getCryptoDepositInstruction } from "@tokenonair/sdk";

const instruction = getCryptoDepositInstruction(${str(v.rail)}, ${str((v.walletAddress ?? '').trim())});

console.log(instruction.networkName, instruction.minDepositUsd, instruction.warning);`,
  },

  {
    id: 'normalize-address',
    group: 'Addresses and links',
    name: 'normalizeEvmAddress',
    summary: 'Checks an EVM address and returns it with the correct checksum, or null when it is not valid.',
    docHref: '/docs/developers/builder#normalizeevmaddress',
    fields: [
      {
        name: 'input',
        label: 'Address',
        type: 'text',
        defaultValue: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
        wide: true,
        hint: 'Try changing one letter to upper case to see a checksum failure.',
      },
    ],
    run: (v) => {
      const result = normalizeEvmAddress(v.input ?? '');
      return { result, valid: result !== null };
    },
    code: (v) => `import { normalizeEvmAddress } from "@tokenonair/sdk";

const result = normalizeEvmAddress(${str(v.input ?? '')});

console.log({ result, valid: result !== null });`,
  },
  {
    id: 'builder-links',
    group: 'Addresses and links',
    name: 'Builder links',
    summary: 'Turns a builder handle into its on-chain ID, an embed URL and a shareable slip link that credits the builder.',
    docHref: '/docs/developers/embed-and-builder-links',
    fields: [
      { name: 'builderSlug', label: 'Builder handle', type: 'text', defaultValue: 'lagos-footy-bot' },
      { name: 'marketId', label: 'Market ID', type: 'text', defaultValue: 'usd-ngn-q1-2027' },
      {
        name: 'side',
        label: 'Outcome',
        type: 'select',
        defaultValue: 'YES',
        options: [
          { value: 'YES', label: 'Yes' },
          { value: 'NO', label: 'No' },
        ],
      },
      { name: 'amountUsdt', label: 'Suggested amount (USDT)', type: 'number', defaultValue: '5' },
      { name: 'tipsterNote', label: 'Note (optional)', type: 'text', defaultValue: 'Naira stays under pressure into Q1.', wide: true },
      { name: 'origin', label: 'Site origin', type: 'text', defaultValue: 'https://app.tokenonair.com', wide: true },
    ],
    run: (v) => {
      const builderSlug = slug(v);
      const marketId = (v.marketId ?? '').trim();
      if (!/^[a-z0-9-]{3,64}$/.test(marketId)) {
        throw new InputError('Market ID must be 3 to 64 characters: lowercase letters, digits and hyphens.');
      }
      const amountUsdt = decimal(v, 'amountUsdt', 'Suggested amount', 0.01, 10_000);
      const origin = parseOrigin(v.origin ?? '');
      const slipCode = encodeSlipCode({
        marketId,
        side: v.side === 'NO' ? 'NO' : 'YES',
        amountUsdt,
        builderSlug,
        tipsterNote: v.tipsterNote || undefined,
      });
      return {
        builderId: encodeBuilderId(builderSlug),
        embedUrl: `${origin}/embed?builder=${builderSlug}`,
        slipCode,
        slipUrl: `${origin}/slip/${slipCode}`,
        decodedSlip: decodeSlipCode(slipCode),
      };
    },
    code: (v) => `import { decodeSlipCode, encodeBuilderId, encodeSlipCode } from "@tokenonair/sdk";

const origin = ${str((v.origin ?? '').trim().replace(/\/$/, ''))};
const builderSlug = ${str((v.builderSlug ?? '').trim().toLowerCase())};

const slipCode = encodeSlipCode({
  marketId: ${str((v.marketId ?? '').trim())},
  side: ${str(v.side === 'NO' ? 'NO' : 'YES')},
  amountUsdt: ${num(v.amountUsdt)},
  builderSlug,${v.tipsterNote ? `\n  tipsterNote: ${str(v.tipsterNote)},` : ''}
});

console.log({
  builderId: encodeBuilderId(builderSlug),
  embedUrl: \`\${origin}/embed?builder=\${builderSlug}\`,
  slipCode,
  slipUrl: \`\${origin}/slip/\${slipCode}\`,
  decodedSlip: decodeSlipCode(slipCode),
});`,
  },
  {
    id: 'decode-slip',
    group: 'Addresses and links',
    name: 'decodeSlipCode',
    summary: 'Reads a shared slip code. Anything malformed, oversized or out of range returns null.',
    docHref: '/docs/developers/builder#decodeslipcode',
    fields: [
      {
        name: 'code',
        label: 'Slip code',
        type: 'text',
        defaultValue: encodeSlipCode({ marketId: 'cbn-mpc-feb-2027', side: 'NO', amountUsdt: 12.5, builderSlug: 'lagos-footy-bot' }),
        wide: true,
      },
    ],
    run: (v) => {
      const slip = decodeSlipCode(v.code ?? '');
      return { slip, valid: slip !== null };
    },
    code: (v) => `import { decodeSlipCode } from "@tokenonair/sdk";

const slip = decodeSlipCode(${str(v.code ?? '')});

console.log({ slip, valid: slip !== null });`,
  },
  {
    id: 'sanitize-text',
    group: 'Addresses and links',
    name: 'sanitizeDisplayText',
    summary: 'Strips control characters and invisible direction overrides from text before you show it.',
    docHref: '/docs/developers/builder#sanitizedisplaytext',
    fields: [
      { name: 'input', label: 'Text', type: 'text', defaultValue: '  Arsenal   to win‮ at Stamford Bridge  ', wide: true, hint: 'The default contains a hidden right-to-left override.' },
      { name: 'maxLength', label: 'Maximum length', type: 'integer', defaultValue: '120' },
    ],
    run: (v) => {
      const result = sanitizeDisplayText(v.input ?? '', integer(v, 'maxLength', 'Maximum length', 1, 10_000));
      return { result, length: result.length };
    },
    code: (v) => `import { sanitizeDisplayText } from "@tokenonair/sdk";

const result = sanitizeDisplayText(${str(v.input ?? '')}, ${int(v.maxLength)});

console.log({ result, length: result.length });`,
  },

  {
    id: 'buy-typed-data',
    group: 'Older signed orders',
    name: 'buildBuyOrderTypedData',
    summary: 'The EIP-712 payload a trader signs for a gasless buy. Nothing is signed or sent here.',
    docHref: '/docs/developers/eip712#buildbuyordertypeddata',
    fields: [
      ...ORDER_COMMON_FIELDS,
      { name: 'collateralIn', label: 'Amount to spend (USDT)', type: 'amount', defaultValue: '10' },
      { name: 'minSharesOut', label: 'Minimum shares out', type: 'amount', defaultValue: '9', hint: 'Slippage protection. Never use 0.' },
      ...ORDER_TAIL_FIELDS,
    ],
    run: (v) =>
      buildBuyOrderTypedData({
        chainId: Number(v.chainId),
        routerAddress: address(v, 'routerAddress', 'Router address'),
        order: {
          trader: address(v, 'trader', 'Trader address'),
          market: address(v, 'market', 'Market address'),
          isYes: bool(v, 'isYes'),
          collateralIn: usdt(v, 'collateralIn', 'Amount to spend'),
          minSharesOut: usdt(v, 'minSharesOut', 'Minimum shares out'),
          builderId: encodeBuilderId(slug(v)),
          maxRelayerFee: usdt(v, 'maxRelayerFee', 'Max relayer fee'),
          nonce: bigUint(v, 'nonce', 'Nonce'),
          deadline: bigUint(v, 'deadline', 'Deadline'),
        },
      }),
    code: (v) => `import { buildBuyOrderTypedData, encodeBuilderId } from "@tokenonair/sdk";

const typedData = buildBuyOrderTypedData({
  chainId: ${int(v.chainId)},
  routerAddress: ${str((v.routerAddress ?? '').trim())},
  order: {
    trader: ${str((v.trader ?? '').trim())},
    market: ${str((v.market ?? '').trim())},
    isYes: ${bool(v, 'isYes')},
    collateralIn: ${tryBig(() => usdt(v, 'collateralIn', ''))},
    minSharesOut: ${tryBig(() => usdt(v, 'minSharesOut', ''))},
    builderId: encodeBuilderId(${str((v.builderSlug ?? '').trim().toLowerCase())}),
    maxRelayerFee: ${tryBig(() => usdt(v, 'maxRelayerFee', ''))},
    nonce: ${int(v.nonce)}n,
    deadline: ${int(v.deadline)}n,
  },
});

// Sign with any EIP-712 signer, for example viem:
// const signature = await account.signTypedData(typedData);`,
  },
  {
    id: 'sell-typed-data',
    group: 'Older signed orders',
    name: 'buildSellOrderTypedData',
    summary: 'The EIP-712 payload a trader signs for a gasless sell.',
    docHref: '/docs/developers/eip712#buildsellordertypeddata',
    fields: [
      ...ORDER_COMMON_FIELDS,
      { name: 'sharesIn', label: 'Shares to sell', type: 'amount', defaultValue: '5' },
      { name: 'minCollateralOut', label: 'Minimum USDT out', type: 'amount', defaultValue: '2.4', hint: 'Slippage protection. Never use 0.' },
      ...ORDER_TAIL_FIELDS,
    ],
    run: (v) =>
      buildSellOrderTypedData({
        chainId: Number(v.chainId),
        routerAddress: address(v, 'routerAddress', 'Router address'),
        order: {
          trader: address(v, 'trader', 'Trader address'),
          market: address(v, 'market', 'Market address'),
          isYes: bool(v, 'isYes'),
          sharesIn: usdt(v, 'sharesIn', 'Shares to sell'),
          minCollateralOut: usdt(v, 'minCollateralOut', 'Minimum USDT out'),
          builderId: encodeBuilderId(slug(v)),
          maxRelayerFee: usdt(v, 'maxRelayerFee', 'Max relayer fee'),
          nonce: bigUint(v, 'nonce', 'Nonce'),
          deadline: bigUint(v, 'deadline', 'Deadline'),
        },
      }),
    code: (v) => `import { buildSellOrderTypedData, encodeBuilderId } from "@tokenonair/sdk";

const typedData = buildSellOrderTypedData({
  chainId: ${int(v.chainId)},
  routerAddress: ${str((v.routerAddress ?? '').trim())},
  order: {
    trader: ${str((v.trader ?? '').trim())},
    market: ${str((v.market ?? '').trim())},
    isYes: ${bool(v, 'isYes')},
    sharesIn: ${tryBig(() => usdt(v, 'sharesIn', ''))},
    minCollateralOut: ${tryBig(() => usdt(v, 'minCollateralOut', ''))},
    builderId: encodeBuilderId(${str((v.builderSlug ?? '').trim().toLowerCase())}),
    maxRelayerFee: ${tryBig(() => usdt(v, 'maxRelayerFee', ''))},
    nonce: ${int(v.nonce)}n,
    deadline: ${int(v.deadline)}n,
  },
});`,
  },
  {
    id: 'encode-buy-tx',
    group: 'Older signed orders',
    name: 'OnAirClient.encodeBuyTx',
    summary: 'Quotes a buy with the client, then encodes the router call with 1% slippage protection. Nothing is sent.',
    docHref: '/docs/developers/client#encodebuytx',
    fields: [
      { name: 'builderSlug', label: 'Builder handle', type: 'text', defaultValue: 'yaba-dev' },
      { name: 'customFeeBps', label: 'Builder extra fee (bps)', type: 'integer', defaultValue: '100', hint: 'Clamped to 0 to 150.' },
      { name: 'routerAddress', label: 'Router address', type: 'text', defaultValue: ROUTER_DEFAULT, wide: true },
      { name: 'market', label: 'Market address', type: 'text', defaultValue: MARKET_DEFAULT, wide: true },
      ...RESERVE_FIELDS,
      SIDE_FIELD,
      { name: 'collateralIn', label: 'Amount to spend (USDT)', type: 'amount', defaultValue: '5' },
    ],
    run: (v) => {
      const client = new OnAirClient({
        builderSlug: slug(v),
        customFeeBps: integer(v, 'customFeeBps', 'Builder extra fee', 0, 100_000),
        contracts: { predictionRouter: address(v, 'routerAddress', 'Router address') },
      });
      const isYes = bool(v, 'isYes');
      const collateralIn = usdt(v, 'collateralIn', 'Amount to spend');
      const quote = client.quoteBuy({
        yesReserve: usdt(v, 'yesReserve', 'Yes reserve'),
        noReserve: usdt(v, 'noReserve', 'No reserve'),
        isYes,
        collateralIn,
      });
      const minSharesOut = (quote.sharesOut * 99n) / 100n;
      const tx = client.encodeBuyTx({ market: address(v, 'market', 'Market address'), isYes, collateralIn, minSharesOut });
      return { builderId: client.builderId, customFeeBps: client.customFeeBps, sharesOut: quote.sharesOut, minSharesOut, tx };
    },
    code: (v) => `import { OnAirClient } from "@tokenonair/sdk";

const client = new OnAirClient({
  builderSlug: ${str((v.builderSlug ?? '').trim().toLowerCase())},
  customFeeBps: ${int(v.customFeeBps)},
  contracts: { predictionRouter: ${str((v.routerAddress ?? '').trim())} },
});

const quote = client.quoteBuy({
  yesReserve: ${tryBig(() => usdt(v, 'yesReserve', ''))},
  noReserve: ${tryBig(() => usdt(v, 'noReserve', ''))},
  isYes: ${bool(v, 'isYes')},
  collateralIn: ${tryBig(() => usdt(v, 'collateralIn', ''))},
});

// Allow the price to move by at most 1% before the trade reverts.
const minSharesOut = (quote.sharesOut * 99n) / 100n;

const tx = client.encodeBuyTx({
  market: ${str((v.market ?? '').trim())},
  isYes: ${bool(v, 'isYes')},
  collateralIn: ${tryBig(() => usdt(v, 'collateralIn', ''))},
  minSharesOut,
});

console.log(tx.to, tx.data);`,
  },
];

export const GROUPS: PlaygroundFunction['group'][] = [
  'Pool markets',
  'Addresses and links',
  'Deposit and withdraw',
  'Older quote math',
  'Older signed orders',
];

export const FUNCTIONS = GROUPS.flatMap((group) => ALL_FUNCTIONS.filter((fn) => fn.group === group));

function parseOrigin(raw: string): string {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
    return url.origin;
  } catch {
    throw new InputError('Site origin must be a full URL such as https://app.tokenonair.com.');
  }
}

export function defaultValues(fn: PlaygroundFunction): Values {
  return Object.fromEntries(fn.fields.map((f) => [f.name, f.defaultValue]));
}

/** JSON with bigint support: bigints are printed as decimal strings. */
export function formatOutput(value: unknown): string {
  return JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v), 2) ?? 'undefined';
}

export type RunResult = { ok: true; output: string } | { ok: false; error: string };

export function runFunction(fn: PlaygroundFunction, values: Values): RunResult {
  try {
    return { ok: true, output: formatOutput(fn.run(values)) };
  } catch (err) {
    const message = err instanceof Error && err.message ? err.message : 'That input could not be processed.';
    return { ok: false, error: message };
  }
}
