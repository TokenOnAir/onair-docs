'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { FUNCTIONS, defaultValues, runFunction, type Field, type PlaygroundFunction, type Values } from './functions';

const GROUPS = ['Quote math', 'Deposit and withdraw', 'Addresses and links', 'Signed orders'] as const;

function fromHash(): PlaygroundFunction | undefined {
  if (typeof window === 'undefined') return undefined;
  const id = window.location.hash.replace(/^#/, '');
  return FUNCTIONS.find((f) => f.id === id);
}

export function Playground() {
  const [fn, setFn] = useState<PlaygroundFunction>(FUNCTIONS[0]);
  const [values, setValues] = useState<Values>(() => defaultValues(FUNCTIONS[0]));

  const select = (next: PlaygroundFunction, updateHash = true) => {
    setFn(next);
    setValues(defaultValues(next));
    if (updateHash && typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${next.id}`);
    }
  };

  // Deep links such as /playground#rail-fee open the matching function.
  useEffect(() => {
    const initial = fromHash();
    if (initial) select(initial, false);
    const onHash = () => {
      const next = fromHash();
      if (next) select(next, false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const result = useMemo(() => runFunction(fn, values), [fn, values]);
  const code = useMemo(() => fn.code(values), [fn, values]);

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Small screens: one compact picker */}
      <div className="lg:hidden">
        <label htmlFor="pg-function" className="mb-1.5 block text-sm font-semibold">
          Function
        </label>
        <select
          id="pg-function"
          value={fn.id}
          onChange={(e) => select(FUNCTIONS.find((f) => f.id === e.target.value) ?? FUNCTIONS[0])}
          className="h-11 w-full rounded-xl border border-fd-border bg-fd-card px-3 text-[15px]"
        >
          {GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {FUNCTIONS.filter((f) => f.group === group).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Wide screens: grouped list */}
      <nav aria-label="Functions" className="hidden lg:block">
        <div className="sticky top-20 space-y-5">
          {GROUPS.map((group) => (
            <div key={group}>
              <h2 className="px-2.5 text-xs font-semibold text-fd-muted-foreground">{group}</h2>
              <ul className="mt-1.5 space-y-0.5">
                {FUNCTIONS.filter((f) => f.group === group).map((f) => {
                  const active = f.id === fn.id;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => select(f)}
                        aria-current={active ? 'true' : undefined}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left font-mono text-[13px] break-words transition-colors ${
                          active
                            ? 'bg-fd-accent font-semibold text-fd-accent-foreground'
                            : 'text-fd-muted-foreground hover:bg-fd-muted hover:text-fd-foreground'
                        }`}
                      >
                        {f.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <div className="min-w-0 space-y-5">
        <section className="rounded-2xl border border-fd-border bg-fd-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 data-testid="pg-title" className="font-mono text-lg font-semibold break-words">
                {fn.name}
              </h2>
              <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-fd-muted-foreground">{fn.summary}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={fn.docHref}
                className="inline-flex h-9 items-center rounded-lg border border-fd-border px-3 text-sm font-medium hover:bg-fd-accent"
              >
                Reference
              </Link>
              {fn.fields.length > 0 && (
                <button
                  type="button"
                  onClick={() => setValues(defaultValues(fn))}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-fd-border px-3 text-sm font-medium hover:bg-fd-accent"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {fn.fields.length > 0 ? (
            <form
              className="mt-5 grid gap-x-4 gap-y-4 sm:grid-cols-2"
              onSubmit={(e) => e.preventDefault()}
              aria-label={`${fn.name} inputs`}
            >
              {fn.fields.map((field) => (
                <FieldInput
                  key={`${fn.id}-${field.name}`}
                  id={`pg-${fn.id}-${field.name}`}
                  field={field}
                  value={values[field.name] ?? ''}
                  onChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
                />
              ))}
            </form>
          ) : (
            <p className="mt-5 text-sm text-fd-muted-foreground">This function takes no inputs.</p>
          )}
        </section>

        <section aria-label="Result" className="rounded-2xl border border-fd-border bg-fd-card">
          <PanelHeader title="Result" copyText={result.ok ? result.output : undefined} copyLabel="Copy result" />
          {result.ok ? (
            <pre
              data-testid="pg-output"
              tabIndex={0}
              className="max-h-[460px] overflow-auto px-5 py-4 font-mono text-[13px] leading-relaxed"
            >
              {result.output}
            </pre>
          ) : (
            <p
              data-testid="pg-error"
              role="alert"
              className="m-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[14.5px] leading-relaxed text-red-700 dark:text-red-300"
            >
              {result.error}
            </p>
          )}
          {result.ok && (
            <p className="border-t border-fd-border px-5 py-2.5 text-xs text-fd-muted-foreground">
              Large whole numbers (bigint) are shown as strings. Amounts use 6 decimals, so 1000000 is 1 USDT.
            </p>
          )}
        </section>

        <section aria-label="Code" className="rounded-2xl border border-fd-border bg-fd-card">
          <PanelHeader title="Code" copyText={code} copyLabel="Copy code" />
          <pre data-testid="pg-code" tabIndex={0} className="overflow-auto px-5 py-4 font-mono text-[13px] leading-relaxed">
            {code}
          </pre>
        </section>
      </div>
    </div>
  );
}

function PanelHeader({ title, copyText, copyLabel }: { title: string; copyText?: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the text stays selectable in the panel.
    }
  };

  return (
    <div className="flex items-center justify-between border-b border-fd-border px-5 py-2.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {copyText !== undefined && (
        <button
          type="button"
          onClick={copy}
          aria-label={copyLabel}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      )}
    </div>
  );
}

function FieldInput({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: Field;
  value: string;
  onChange: (value: string) => void;
}) {
  const base =
    'h-10 w-full rounded-lg border border-fd-border bg-fd-background px-3 text-[14.5px] outline-none focus-visible:border-fd-primary focus-visible:ring-2 focus-visible:ring-fd-primary/25';
  const hintId = field.hint ? `${id}-hint` : undefined;

  if (field.type === 'boolean') {
    return (
      <div className={`flex items-center ${field.wide ? 'sm:col-span-2' : ''}`}>
        <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[14.5px] font-medium">
          <input
            id={id}
            type="checkbox"
            checked={value === 'true'}
            onChange={(e) => onChange(e.target.checked ? 'true' : 'false')}
            className="size-4 accent-[var(--color-fd-primary)]"
          />
          {field.label}
        </label>
      </div>
    );
  }

  return (
    <div className={field.wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {field.label}
      </label>
      {field.type === 'select' ? (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={base} aria-describedby={hintId}>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type="text"
          inputMode={field.type === 'text' ? 'text' : field.type === 'integer' ? 'numeric' : 'decimal'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hintId}
          className={`${base} ${field.type === 'text' ? 'font-mono text-[13px]' : ''}`}
        />
      )}
      {field.hint && (
        <p id={hintId} className="mt-1 text-xs leading-snug text-fd-muted-foreground">
          {field.hint}
        </p>
      )}
    </div>
  );
}
