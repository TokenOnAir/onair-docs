/**
 * The OnAir mark, the same artwork as OnAirLogo in the app shell.
 *
 * It is loaded as an image so its gradient lives in its own document. An inline
 * SVG gradient is referenced by id, and the layout renders the nav title more than
 * once (one copy hidden), which leaves the visible copy without its background.
 */
export function Logo({ size = 30 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" width={size} height={size} alt="" aria-hidden="true" className="shrink-0" />;
}
