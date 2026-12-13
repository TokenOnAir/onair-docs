import Link from 'next/link';
import { author, productUrl } from '@/lib/shared';

/** One-line credit shown at the bottom of the docs sidebar. */
export function SiteFooterNote() {
  return <p className="px-2 pb-1 text-xs text-fd-muted-foreground">OnAir documentation by {author}</p>;
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-fd-border">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-8 text-sm text-fd-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>OnAir documentation by {author}.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/docs/guide" className="hover:text-fd-foreground">User guide</Link>
          <Link href="/docs/developers" className="hover:text-fd-foreground">Developers</Link>
          <Link href="/docs/developers/pool" className="hover:text-fd-foreground">SDK reference</Link>
          <Link href="/playground" className="hover:text-fd-foreground">Playground</Link>
          <a href={productUrl} className="hover:text-fd-foreground" rel="noopener noreferrer">app.tokenonair.com</a>
        </nav>
      </div>
    </footer>
  );
}
