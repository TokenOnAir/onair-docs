import type { ReactNode } from 'react';

const SIZES = {
  phone: { width: 412, height: 915, max: 'max-w-[300px]' },
  iphone: { width: 390, height: 664, max: 'max-w-[300px]' },
  desktop: { width: 1280, height: 800, max: 'max-w-full' },
  widget: { width: 560, height: 420, max: 'max-w-[480px]' },
} as const;

/**
 * A captioned app screenshot from public/screenshots.
 * Images are produced by scripts/screenshots.mjs, never edited by hand.
 */
export function Screenshot({
  name,
  alt,
  caption,
  device = 'phone',
}: {
  /** File name without extension, for example "buy-sheet". */
  name: string;
  alt: string;
  caption?: ReactNode;
  device?: keyof typeof SIZES;
}) {
  const size = SIZES[device];
  return (
    <figure className={`not-prose my-6 ${size.max} ${device === 'desktop' ? '' : 'mx-auto'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/screenshots/${name}.png`}
        alt={alt}
        width={size.width}
        height={size.height}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-2xl border border-fd-border bg-fd-card shadow-sm"
      />
      {caption ? (
        <figcaption className="mt-2.5 text-center text-[13.5px] leading-snug text-fd-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Two or three phone screenshots side by side on wide screens. */
export function ScreenshotRow({ children }: { children: ReactNode }) {
  return (
    <div className="not-prose my-6 grid gap-x-6 gap-y-2 sm:grid-cols-2 [&>figure]:my-0">{children}</div>
  );
}
