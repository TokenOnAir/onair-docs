# OnAir Docs

Documentation site for [OnAir](https://tokenonair.com), a prediction market web app.

Author: RSA

## What is in here

| Section | Path | For |
| --- | --- | --- |
| User guide | `/docs/guide` | People using the app. Plain language, step lists, screenshots. |
| Developers | `/docs/developers` | For outside developers: overview, install, quick start, embed widget and builder links, and the SDK reference for `@ojapredict/sdk`. |
| Playground | `/playground` | Run SDK functions in the browser and copy the matching code. |

The site is built with [Fumadocs](https://fumadocs.dev) on Next.js (App Router), TypeScript and Tailwind CSS 4. Content is MDX under `content/docs`. Search is the built-in Orama index, served from `/api/search`.

## Requirements

- Node.js 22 or newer
- pnpm 11

## Develop

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Build

```bash
pnpm build        # production build, includes type checking
pnpm start        # serve the build
pnpm types:check  # type check only
```

## Project layout

```text
app/                    routes: landing page, /docs, /playground, search and llms.txt
components/             logo, footer, screenshot frame, architecture diagram
components/playground/  the playground UI and its function definitions
content/docs/           all documentation pages (MDX) and sidebar order (meta.json)
lib/sdk/                vendored copy of the SDK source, used by the playground
public/screenshots/     screenshots embedded in the docs
scripts/                screenshots.mjs and vendor-sdk.mjs
```

Each folder under `content/docs` has a `meta.json` that sets the sidebar order. Add a page by creating an `.mdx` file and listing its name there.

## Screenshots

The screenshots in the docs are captured from a running OnAir app with Playwright.

```bash
pnpm screenshots
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `BASE_URL` | `http://127.0.0.1:3099` | The OnAir app to capture. |
| `SHOWN_ORIGIN` | `https://tokenonair.com` | The address the app appears to be at, so invite links and share cards in the images show the public address. Requests are still answered by `BASE_URL`. |
| `MARKET_ID` | `usd-ngn-q1-2027` | The market used for market and trade screens. |
| `PLAYWRIGHT_BROWSERS_PATH` | `~/.cache/ms-playwright` | Where Playwright looks for Chromium. |

```bash
# Capture from another deployment
BASE_URL=https://tokenonair.com pnpm screenshots

# Capture only some groups
pnpm screenshots home dark
```

If Chromium is not installed yet, install it once:

```bash
pnpm exec playwright install chromium
```

Files are written to `public/screenshots/` with stable names, so re-running the script updates the images without touching the MDX.

The script never confirms a market trade, so it does not move prices. It does place one limit order, which exists only in the throwaway browser profile. Loading the app creates referral records for the random demo accounts the browser generates.

Embed a screenshot in MDX with the `Screenshot` component:

```mdx
<Screenshot name="home" alt="Describe what the image shows" caption="Optional caption." />
```

`device` can be `phone` (default), `iphone`, `desktop` or `widget`.

## Playground

`/playground` runs the SDK in the browser. Nothing is sent to a server.

- Function definitions live in `components/playground/functions.ts`. Each entry declares its inputs and defaults, a `run` function that calls the SDK, and a `code` function that prints the equivalent snippet.
- The UI lives in `components/playground/playground.tsx`.
- Bad input shows an inline error. It never throws to the page.
- Each function has a deep link, for example `/playground#quote-buy`.

To add a function, append an entry to the `FUNCTIONS` array.

## Vendored SDK

The SDK is a private workspace package in the OnAir repository, so it cannot be installed from npm. The playground uses a copy of its source in `lib/sdk/`.

Refresh the copy after the SDK changes:

```bash
pnpm vendor:sdk /path/to/onair/packages/sdk
```

The script copies `src/*.ts`, rewrites relative imports so the bundler resolves them, and records the SDK version and file hashes in `lib/sdk/vendored.json`. Do not edit files in `lib/sdk/` by hand.

After refreshing, check the SDK reference pages under `content/docs/developers` against the new source, then run `pnpm build`.

## Deploy

The repository includes a multi-stage `Dockerfile` that builds the Next.js standalone output and runs it as the non-root `node` user.

```bash
docker build -t onair-docs .

docker run -d --name onair-docs \
  -p 127.0.0.1:3102:3000 \
  --restart unless-stopped \
  --cap-drop ALL \
  --security-opt no-new-privileges:true \
  onair-docs
```

The site is then at http://127.0.0.1:3102. The port is bound to loopback. Put a reverse proxy or tunnel in front of it to publish it.

To update, rebuild the image, then remove and recreate the container:

```bash
docker build -t onair-docs .
docker rm -f onair-docs
# run the docker run command above again
```

The container needs no environment variables and no volumes.

## Audience

The published site is for external readers only: people using the app and outside developers using the SDK. Do not publish anything about how the product is built or run: no repository layout, infrastructure, internal routes, storage keys or configuration. Describe behaviour from the outside.

## Writing style

- Plain language and short sentences.
- Sentence case headings.
- Describe only what the source code does. If something is a preview or simulated, say so.
- No emoji.
