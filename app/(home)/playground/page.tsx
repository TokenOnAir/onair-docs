import type { Metadata } from 'next';
import Link from 'next/link';
import { Playground } from '@/components/playground/playground';

export const metadata: Metadata = {
  title: 'SDK playground',
  description:
    'Run @tokenonair/sdk functions in your browser: pool market quotes, transaction calldata encoders, address checks and builder links.',
};

export default function PlaygroundPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
      <header className="pt-10 pb-8">
        <h1 className="text-3xl font-bold tracking-tight">SDK playground</h1>
        <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-fd-muted-foreground">
          Pick a function, change the inputs and read the result. Everything runs in your browser with the
          same SDK the app uses. Nothing is sent over the network, and no keys are needed.
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fd-muted-foreground">
          Functions that send a transaction or read a chain are not here. They are covered in the{' '}
          <Link href="/docs/developers/quick-start" className="font-medium text-fd-primary underline underline-offset-4">
            quick start
          </Link>
          .
        </p>
      </header>
      <Playground />
    </main>
  );
}
