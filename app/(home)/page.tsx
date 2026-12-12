import Link from 'next/link';
import { ArrowRight, BookOpen, Code2, Package, Play } from 'lucide-react';

const ENTRIES = [
  {
    href: '/docs/guide',
    icon: BookOpen,
    title: 'Using OnAir',
    body: 'Install the app, add money, buy and sell, withdraw, and invite friends. Written for first-time users, with a screenshot for each step.',
    cta: 'Open the user guide',
  },
  {
    href: '/docs/developers',
    icon: Code2,
    title: 'Developers',
    body: 'Build on OnAir from your own site, bot or app. Install the SDK, follow the quick start, embed live markets and make links that credit you.',
    cta: 'Read the developer guide',
  },
  {
    href: '/docs/developers/math',
    icon: Package,
    title: 'SDK reference',
    body: 'Every export of @ojapredict/sdk: quote math, deposit networks, EIP-712 orders, builder links and the client class.',
    cta: 'Browse the reference',
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-20">
      <section className="pt-16 pb-12 sm:pt-24 sm:pb-16">
        <p className="text-sm font-semibold text-fd-primary">OnAir documentation</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          Trade what you know. Build on what others trade.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-fd-muted-foreground">
          OnAir is a prediction market app for Nigeria at tokenonair.com. These docs show how to use it and
          how to build on it.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/docs/guide/getting-started"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-fd-primary px-5 text-[15px] font-semibold text-fd-primary-foreground transition-opacity hover:opacity-90"
          >
            Get started
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/playground"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-fd-border bg-fd-card px-5 text-[15px] font-semibold transition-colors hover:bg-fd-accent"
          >
            <Play className="size-4" aria-hidden="true" />
            Try the SDK playground
          </Link>
        </div>
      </section>

      <section aria-label="Sections" className="grid gap-4 md:grid-cols-3">
        {ENTRIES.map(({ href, icon: Icon, title, body, cta }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col rounded-2xl border border-fd-border bg-fd-card p-6 transition-colors hover:border-fd-primary/50"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-fd-accent text-fd-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{title}</h2>
            <p className="mt-2 flex-1 text-[15px] leading-relaxed text-fd-muted-foreground">{body}</p>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-fd-primary">
              {cta}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </section>

      <section className="mt-4 flex flex-col gap-4 rounded-2xl border border-fd-border bg-fd-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">SDK playground</h2>
          <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-fd-muted-foreground">
            Run the SDK in your browser. Quote a trade, work out a network fee, check an address or build a
            signed-order payload, and copy the matching code.
          </p>
        </div>
        <Link
          href="/playground"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-xl border border-fd-border px-4 text-sm font-semibold hover:bg-fd-accent sm:self-auto"
        >
          Open the playground
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>

      <p className="mt-10 max-w-2xl text-sm leading-relaxed text-fd-muted-foreground">
        OnAir is in preview. Balances in the app are simulated and no real deposit address is shown. The
        docs describe the app as it works today and say so wherever a step is a preview.
      </p>
    </main>
  );
}
