import {
  decodeSlipCode,
  encodeBuilderId,
  encodePoolAdd,
  encodePoolBuy,
  encodePoolSell,
  encodeSlipCode,
  isValidBuilderSlug,
  maxMakerLossBps,
  normalizeEvmAddress,
  poolChanceYesBps,
  quotePoolBuy,
  quotePoolSell,
  sanitizeDisplayText,
  walletFromHandle,
  walletHandle,
  withSlippage,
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
  group: 'Pool markets' | 'Addresses and links';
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

/** 5000000000000000000n -> "5_000_000_000_000_000_000n" for readable snippets. */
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

const MARKET_DEFAULT = '0x4444444444444444444444444444444444444444';
const TRADER_DEFAULT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const EXAMPLE_HANDLE = walletHandle(TRADER_DEFAULT);

const POOL_FIELDS: Field[] = [
  { name: 'pot', label: 'Pot (USDT)', type: 'amount', defaultValue: '150', hint: 'All the money in the market.' },
  { name: 'feeBps', label: 'Trading fee (bps)', type: 'integer', defaultValue: '350', hint: '350 bps is 3.5%.' },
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
      const state = poolState(v);
      const quote = quotePoolBuy(state, bool(v, 'isYes'), usdt18(v, 'amountIn', 'Amount to spend'));
      return { currentChanceYesBps: poolChanceYesBps(state.yesShares, state.noShares), ...quote, minShares: withSlippage(quote.shares) };
    },
    code: (v) => `import { poolChanceYesBps, quotePoolBuy, withSlippage } from "@tokenonair/sdk";

${poolStateCode(v)}

const currentChanceYesBps = poolChanceYesBps(pool.yesShares, pool.noShares);
const quote = quotePoolBuy(pool, ${bool(v, 'isYes')}, ${tryBig(() => usdt18(v, 'amountIn', ''))});

// Accept at most 2% fewer shares if the price moves.
const minShares = withSlippage(quote.shares);

console.log({ currentChanceYesBps, ...quote, minShares });`,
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
    id: 'pool-encode-buy',
    group: 'Pool markets',
    name: 'encodePoolBuy',
    summary: 'Quotes a buy and encodes the direct market buy transaction with slippage protection and tipster credit.',
    docHref: '/docs/developers/pool#encodepoolbuy',
    fields: [
      { name: 'market', label: 'Market address', type: 'text', defaultValue: MARKET_DEFAULT, wide: true },
      ...POOL_FIELDS,
      { name: 'amountIn', label: 'Amount to spend (USDT)', type: 'amount', defaultValue: '5' },
      { name: 'slippageBps', label: 'Slippage tolerance (bps)', type: 'integer', defaultValue: '200', hint: '200 bps is 2%.' },
      { name: 'builderSlug', label: 'Tipster handle', type: 'text', defaultValue: EXAMPLE_HANDLE },
    ],
    run: (v) => {
      const amountIn = usdt18(v, 'amountIn', 'Amount to spend');
      const isYes = bool(v, 'isYes');
      const quote = quotePoolBuy(poolState(v), isYes, amountIn);
      const slippageBps = integer(v, 'slippageBps', 'Slippage tolerance', 0, 5000);
      const minShares = withSlippage(quote.shares, slippageBps);
      const tipsterId = encodeBuilderId(slug(v));
      const tx = encodePoolBuy({
        market: address(v, 'market', 'Market address'),
        isYes,
        amountIn,
        minShares,
        tipsterId,
      });
      return { shares: quote.shares, minShares, tipsterId, tx };
    },
    code: (v) => `import { encodeBuilderId, encodePoolBuy, quotePoolBuy, withSlippage } from "@tokenonair/sdk";

${poolStateCode(v)}

const amountIn = ${tryBig(() => usdt18(v, 'amountIn', ''))};
const quote = quotePoolBuy(pool, ${bool(v, 'isYes')}, amountIn);

// Approve amountIn of USDT for the market contract first, then send this tx.
const tx = encodePoolBuy({
  market: ${str((v.market ?? '').trim())},
  isYes: ${bool(v, 'isYes')},
  amountIn,
  minShares: withSlippage(quote.shares, ${int(v.slippageBps)}),
  tipsterId: encodeBuilderId(${str((v.builderSlug ?? '').trim().toLowerCase())}),
});

console.log(tx.to, tx.data);`,
  },
  {
    id: 'pool-encode-sell',
    group: 'Pool markets',
    name: 'encodePoolSell',
    summary: 'Quotes a sale and encodes the direct market sell transaction with slippage protection.',
    docHref: '/docs/developers/pool#encodepoolsell',
    fields: [
      { name: 'market', label: 'Market address', type: 'text', defaultValue: MARKET_DEFAULT, wide: true },
      ...POOL_FIELDS,
      { name: 'shares', label: 'Shares to sell', type: 'amount', defaultValue: '10' },
      { name: 'slippageBps', label: 'Slippage tolerance (bps)', type: 'integer', defaultValue: '200', hint: '200 bps is 2%.' },
      { name: 'builderSlug', label: 'Tipster handle', type: 'text', defaultValue: EXAMPLE_HANDLE },
    ],
    run: (v) => {
      const shares = usdt18(v, 'shares', 'Shares to sell');
      const isYes = bool(v, 'isYes');
      const quote = quotePoolSell(poolState(v), isYes, shares);
      const slippageBps = integer(v, 'slippageBps', 'Slippage tolerance', 0, 5000);
      const minAmountOut = withSlippage(quote.amountOut, slippageBps);
      const tipsterId = encodeBuilderId(slug(v));
      const tx = encodePoolSell({
        market: address(v, 'market', 'Market address'),
        isYes,
        shares,
        minAmountOut,
        tipsterId,
      });
      return { amountOut: quote.amountOut, minAmountOut, tipsterId, tx };
    },
    code: (v) => `import { encodeBuilderId, encodePoolSell, quotePoolSell, withSlippage } from "@tokenonair/sdk";

${poolStateCode(v)}

const shares = ${tryBig(() => usdt18(v, 'shares', ''))};
const quote = quotePoolSell(pool, ${bool(v, 'isYes')}, shares);

const tx = encodePoolSell({
  market: ${str((v.market ?? '').trim())},
  isYes: ${bool(v, 'isYes')},
  shares,
  minAmountOut: withSlippage(quote.amountOut, ${int(v.slippageBps)}),
  tipsterId: encodeBuilderId(${str((v.builderSlug ?? '').trim().toLowerCase())}),
});

console.log(tx.to, tx.data);`,
  },
  {
    id: 'pool-encode-add',
    group: 'Pool markets',
    name: 'encodePoolAdd',
    summary: 'Encodes adding USDT liquidity to an open pot, and computes the worst-case market maker loss.',
    docHref: '/docs/developers/pool#encodepooladd',
    fields: [
      { name: 'market', label: 'Market address', type: 'text', defaultValue: MARKET_DEFAULT, wide: true },
      { name: 'amount', label: 'Amount to add (USDT)', type: 'amount', defaultValue: '50' },
      { name: 'chanceYesBps', label: 'Current Yes chance (bps)', type: 'integer', defaultValue: '5000', hint: '500 to 9500. 5000 is 50%.' },
    ],
    run: (v) => {
      const amount = usdt18(v, 'amount', 'Amount to add');
      const chanceYesBps = integer(v, 'chanceYesBps', 'Current Yes chance', 500, 9500);
      return {
        maxLossBps: maxMakerLossBps(chanceYesBps),
        tx: encodePoolAdd({
          market: address(v, 'market', 'Market address'),
          amount,
          chanceYesBps,
        }),
      };
    },
    code: (v) => `import { encodePoolAdd, maxMakerLossBps } from "@tokenonair/sdk";

const chanceYesBps = ${int(v.chanceYesBps)};
const maxLossBps = maxMakerLossBps(chanceYesBps);

// Approve amount of USDT for the market contract first.
const tx = encodePoolAdd({
  market: ${str((v.market ?? '').trim())},
  amount: ${tryBig(() => usdt18(v, 'amount', ''))},
  chanceYesBps,
});

console.log({ maxLossBps, tx });`,
  },

  {
    id: 'wallet-handle',
    group: 'Addresses and links',
    name: 'walletHandle',
    summary: 'Turns any EVM wallet address into its no-sign-up OnAir handle, and converts handles back to addresses.',
    docHref: '/docs/developers/builder#wallethandle',
    fields: [
      {
        name: 'address',
        label: 'Wallet address',
        type: 'text',
        defaultValue: TRADER_DEFAULT,
        wide: true,
      },
    ],
    run: (v) => {
      const wallet = address(v, 'address', 'Wallet address');
      const handle = walletHandle(wallet);
      return {
        wallet,
        handle,
        roundTripped: walletFromHandle(handle),
        builderId: encodeBuilderId(handle),
      };
    },
    code: (v) => `import { encodeBuilderId, walletFromHandle, walletHandle } from "@tokenonair/sdk";

const handle = walletHandle(${str((v.address ?? '').trim())});

console.log({
  handle,
  roundTripped: walletFromHandle(handle),
  builderId: encodeBuilderId(handle),
});`,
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
      { name: 'builderSlug', label: 'Builder handle', type: 'text', defaultValue: EXAMPLE_HANDLE },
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
      { name: 'origin', label: 'Site origin', type: 'text', defaultValue: 'https://tokenonair.com', wide: true },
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
        defaultValue: encodeSlipCode({ marketId: 'cbn-mpc-feb-2027', side: 'NO', amountUsdt: 12.5, builderSlug: EXAMPLE_HANDLE }),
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
      { name: 'input', label: 'Text', type: 'text', defaultValue: '  Arsenal   to win\u202E at Stamford Bridge  ', wide: true, hint: 'The default contains a hidden right-to-left override.' },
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
];

export const GROUPS: PlaygroundFunction['group'][] = [
  'Pool markets',
  'Addresses and links',
];

export const FUNCTIONS = GROUPS.flatMap((group) => ALL_FUNCTIONS.filter((fn) => fn.group === group));

function parseOrigin(raw: string): string {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
    return url.origin;
  } catch {
    throw new InputError('Site origin must be a full URL such as https://tokenonair.com.');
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
