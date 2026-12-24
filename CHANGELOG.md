# Changelog

## 2.1.0-next.1 (2026-12-11)

First pre-release of 2.1. Options for one embed in `data-iframely-options`, and safer handling of the settings and
the key on a page with two copies of the script, on top of 2.0.1.

### Added

- Options for one embed. A link can carry the [URL options](https://iframely.com/docs/options) of its embed in a
  `data-iframely-options` attribute, written like a query string: `data-iframely-options="_start=30&theme=dark"`.
  They go into the address of that embed's iframe, where an option replaces the same setting of the page and the
  other settings of the page still apply. Before, options could only be set for the whole page, or by writing the
  full iframe address with the key into `data-iframely-url`. The attribute cannot set the key, the CDN host or the
  URL, and a link that has it is built as an iframe of its own instead of joining an import request. A `theme` set
  this way stays with the embed when `iframely.setTheme(theme)` changes the theme of the page;
  `iframely.setTheme(theme, iframe)` still changes it. See [USAGE.md](USAGE.md#markup-the-script-works-with).

### Fixed

- Another widget's `embed.js?...` tag can no longer provide the settings of the page. 2.0.1 still read the first
  other `embed.js` or `iframely.js` tag with a query string when the script's own tag had none, and when there was no
  own tag at all (the ES module, a bundled script). What it found there replaced a pre-set config, the key included,
  and its `?cdn=` became the CDN. Such a tag is now read only from an Iframely domain, your CDN, the host of the
  script's own tag or the host of the page, and it only adds settings the page has not set: a pre-set key, in either
  spelling, and a configured CDN stay as they are.

### Changed

- A copy of the script that runs after another one has started hands over the settings of its own tag. It still does
  not start, but what its tag has and the page has not set yet is given to the first copy, and so is the host of the
  tag as the CDN, when the file is at the root of a host (`//YOUR_CDN/embed.js`) and the CDN is still an Iframely
  domain the page did not set itself (`?cdn=`, the pre-set config or `configure({ cdn })`). A page with the cloud
  script from API embed codes and a `//YOUR_CDN/embed.js?key=...` tag used to build its iframes on `cdn.iframe.ly` or
  on `YOUR_CDN` depending on which copy started first; now it is `YOUR_CDN` either way. A page with two tags that have
  different settings gets those of the second tag added to those of the first.
- The copy that starts first no longer takes the key from a self-hosted `embed.js?key=...` tag on another host, such
  as an asset host or a CDN host the page has not configured: see Fixed. The key now arrives when the self-hosted
  copy runs, and the plain links that the first copy could not build without it are built then. To avoid the wait and
  the console warning about those links, load a single copy (request the codes with `omit_script=1`), or pre-set the
  config, which applies whichever copy starts first: `window.iframely = { config: { key: '...', cdn: 'YOUR_CDN' } }`.
  A `//cdn.iframe.ly/embed.js?key=...` tag, or one on the host of the page, is read at the start as before.
- The warning about a link that cannot be built without a key names the host of an `embed.js` or `iframely.js` tag
  on the page that has a key the copy running the page did not read, and says what to do: load a single copy
  (`omit_script=1`) or pre-set the config. Before, it only said that a key is required, on a page that had one in a
  tag.
- A copy that finds the page already run by an earlier minor release of 2.x says so in the console, once. Such a
  copy has every method, so nothing was reported before, and the page ran without the features of the later release:
  a 2.0 copy that starts first does not read `data-iframely-options`. It is the warning a 1.x copy gets, with a
  reason of its own. Copies that differ only in the patch number stay silent.
- That warning, about another copy that started first, is shorter. It still starts with
  `[iframely] embed.js ... found window.iframely already initialised` and names both copies and the problem: the
  missing methods, a different major version, or an earlier release. In place of the advice it spelled out, it ends
  with `Load a single copy (omit_script=1):` and a link to the
  [README section](README.md#omit-cloud-embedjs-from-api-responses) on loading a single copy.
- Whether a link's embed is lazy-loaded follows the `lazy` parameter of its iframe address, which comes from
  `data-iframely-options` or from a full `data-iframely-url`, and the page's `lazy` setting only when the address has
  none. So `lazy=0` on a link, in either attribute, turns lazy loading off for that embed on a page with `lazy` on,
  and `lazy=true` is read like `lazy=1`. Before, a link could turn lazy loading on with `lazy=1` but not off.

## 2.0.1 (2026-11-25)

A fix for pages that also load another provider's `embed.js`, such as an Instagram or TikTok embed, on top of 2.0.0.

### Fixed

- embed.js no longer takes its CDN host or its settings from other providers' scripts. At start it read every
  `<script>` named `embed.js` or `iframely.js` on the page: the host of one served from the root of a host became
  `iframely.CDN`, and the first one with a query string provided the settings. Instagram and TikTok embed codes load
  their own `embed.js` from the root of their hosts, so on a page with such an embed plain links could unfurl to
  `//www.tiktok.com/api/iframe?...` and stay empty, and another widget's `embed.js?...` could replace the page's
  settings, the key included. A `//cdn.iframe.ly/embed.js?key=...` tag was not affected. A self-hosted script in a
  folder, a pre-set config with a tag that has no query string, a bundled script and the ES module were.

  The script now finds the tag that loaded it (`document.currentScript`). It takes the CDN host only from that tag,
  when the file is at the root of its host (`//YOUR_CDN/embed.js`), or from `?cdn=`, the pre-set config,
  `configure({ cdn })` or `iframely.CDN`. It reads settings from that tag, and looks at other `embed.js` and
  `iframely.js` tags only when its own has none, so a page where the cloud copy from API embed codes starts first
  and another tag carries the key keeps working.

  1.x has the same bug. There, add `&cdn=cdn.iframe.ly` (or your own CDN host) to the `src` of your script tag, or
  assign `iframely.CDN` in code.

### Changed

- The ES module and a script bundled into a site's own JavaScript have no tag of their own, so they keep the default
  CDN whatever `<script>` tags are on the page. If you use your own CDN and relied on a `//YOUR_CDN/embed.js` tag
  from API embed codes to tell them, set it: `iframely.configure({ cdn: 'YOUR_CDN' })`. The same goes for a
  self-hosted script in a folder: add `?cdn=YOUR_CDN` to its `src`, as the README describes.

## 2.0.0 (2026-11-24)

The first stable release of 2.0 and the first one under the `latest` dist-tag: `npm install @iframely/embed.js` now
installs 2.x. The code is that of 2.0.0-next.6 apart from the wording of one console warning, see the end of this
entry. The entry sums up what is different for a site coming from 1.11.0. The pre-release entries below it list every
change and fix in detail. See [USAGE.md](USAGE.md) for the recipes and the [README](README.md) for self-hosting and
builds.

### Upgrading from 1.x

- **Script tag: replace the files.** `dist/embed.js`, `dist/embed-options.js`, `dist/options.js`,
  `dist/options.i18n.*.js` and their `.min.js` versions keep their names, still auto-run on `DOMContentLoaded` and
  read the same query-string parameters. The `dist/embed-autoplay*` bundles are gone.
- **npm: the package is ESM-only and does not auto-run.** Replace `require('@iframely/embed.js')` or a side-effect
  import with `import { iframely } from '@iframely/embed.js'`, and call `iframely.load()` when your markup is in the
  DOM, or `iframely.configure({ autorun: true })` right after the import to keep the 1.x behaviour. The exports map
  has four entries: `@iframely/embed.js`, `@iframely/embed.js/options`, `@iframely/embed.js/i18n/de` and
  `@iframely/embed.js/i18n/fr`; deep imports of files under `dist/` or `src/` are not part of the public API.
  `require()` of these entries works on Node 22.12+.
- **Legacy browsers are not supported.** ActiveX/Flash detection, `attachEvent`, vendor-prefixed animation frame
  shims and the IE stylesheet fallbacks are gone, and the bundles target Vite's "baseline widely available" set.
- **Options form.** The templates are TypeScript template literals in `src/options/renderer.ts`, so custom `.ejs`
  templates are no longer picked up, and every scalar value is HTML-escaped. Element ids (and the labels' `for`) are
  prefixed with the form id passed to `buildOptionsForm`, e.g. `w1-_hide` instead of `_hide`; input names are
  unchanged. `iframely.optionsTranslator` exists once an i18n bundle has registered its labels.
- **Query strings** (script `src`, `data-iframely-url`): a value keeps everything after the first `=`, and a key
  without a value reads as `''` instead of `"undefined"`.
- **One copy per page.** When a 1.x `embed.js` (such as the cloud script that API embed codes include) initialises
  `window.iframely` first, a 2.x copy logs a console warning and does not start. Request API embed codes with
  `omit_script=1` or load your copy first.
- **Renamed, with the old names still working:** `iframely.extendOptions` is `iframely.configure`,
  `iframely.VERSION` is `iframely.API_VERSION` (assigning `VERSION` no longer changes the `v=` parameter), and the
  `heightChanged` event is `height-changed`. The `iframely.widgets` and `iframely.events` namespaces are deprecated
  in favour of `iframely.load`, `iframely.on` and `iframely.trigger`. `?cancel=0` and
  `iframely.RECOVER_HREFS_ON_CANCEL = true` keep working next to the new `cancel_link` key.
- **To stay on 1.x**, pin it: `npm install @iframely/embed.js@1`.
- **Building from source** requires Node 24 and pnpm. The build is Vite 8 with TypeScript 7, oxlint and oxfmt;
  webpack, ejs-loader and ESLint are removed. Consumers of the npm package are not affected.

### New since 1.11.0

- An ES module build for bundlers, with TypeScript declarations, source maps and typed events (`IframelyEvents`),
  config (`IframelyConfig`) and `load()` overloads.
- Server-side rendering support: importing any entry without a `window` yields an inert stub, so the module can be
  imported at the top level in SvelteKit, Next.js and the like.
- `iframely.configure(options)` merges configuration from code. The `cdn` key now sets the iframe host, and a `nonce`
  configured after the import reaches the default styles.
- `iframely.load(container)` builds only the embeds inside an element, document fragment or shadow root, and
  `iframely.unload(container?)` removes the widgets the library built and releases their observers and timers.
- `iframely.on()` returns a function that removes the subscription, and `iframely.off(event, cb)` removes a listener.
- An `iframe-sized` event fires each time an embed reports its size and the library has applied it.
- A `cancel_link` config key (`'text'`, `'url'` or `false`) says what a cancelled embed leaves in its place.
- `iframely.LIB_VERSION` names the release that booted the page, and every bundle in `dist/` starts with a
  `/*! @iframely/embed.js <version> | MIT | ... */` banner.
- `iframely.SUPPORT_IFRAME_LOADING_ATTR` is feature-detected instead of derived from a Chrome version sniff.
- [USAGE.md](USAGE.md), a recipe guide for the script tag, bundlers, SSR frameworks and the options form; demo pages
  under `demo/`; and a test suite (Vitest, Playwright in three browsers, and a check of the packed npm tarball).

### Fixed since 1.11.0

- The options form no longer throws on pages without lodash: the group template compiled to an unbundled `_.escape`
  call. Other options form, import widget and messaging fixes are listed under the pre-releases below.

### Changed since 2.0.0-next.6

- The console warning about another copy of embed.js that initialised `window.iframely` first describes a copy
  without `LIB_VERSION` as `1.x`. It used to add `or 2.0.0-next.1`, a pre-release that was never published.
- Development: Vitest 5, jsdom 31, oxfmt 0.80 and oxlint 1.95. `@types/node` is now a direct dev dependency; the
  typecheck used to get it transitively.

## 2.0.0-next.6 (2026-11-17)

Sixth pre-release of 2.0, under the `next` dist-tag (`npm install @iframely/embed.js@next`); `latest` stays on 1.x.
The `cancel_link` config key and a `nonce` that can be configured after the import, on top of 2.0.0-next.5.

### Added

- A `cancel_link` config key says what a cancelled embed (no embed for the URL) leaves in its place: `'text'`, the
  default and the behaviour so far, a link when the original `<a>` had text; `'url'`, a link in any case, with the
  URL as its text when there was none; `false`, nothing, for pages that render their own fallback from a `cancel`
  listener and used to get the library's link next to it. It works in `configure()`, the pre-set config and the
  script `src`. `?cancel=0` and `iframely.RECOVER_HREFS_ON_CANCEL = true`, the only ways to get `'url'` until now,
  keep working. An unsupported value is reported with a console warning.
- USAGE.md describes what a cancelled embed leaves behind and when a `cancel` listener should render its own
  fallback.
- TypeScript: `cancelWidget()` and `openHref()` are declared on `Iframely`.

### Fixed

- `iframely.configure({ nonce })` called after the library has booted now reaches the default styles. They were
  inserted once, at boot, so with the npm module (which boots at import, before any `configure()`) a `style-src`
  Content-Security-Policy blocked them and embeds lost their responsive sizing; only a nonce in the script `src` or
  the pre-set config worked. The `<style>` is now replaced by one carrying the nonce. A page's own
  `#iframely-styles` element is left alone.

### Changed

- TypeScript: the pre-2.0 `iframely.widgets` and `iframely.events` namespaces are marked `@deprecated`, like
  `extendOptions` and `VERSION`. They keep working.

## 2.0.0-next.5 (2026-11-11)

Fifth pre-release of 2.0, under the `next` dist-tag (`npm install @iframely/embed.js@next`); `latest` stays on 1.x.
The `iframe-sized` event and the `height-changed` event name, on top of 2.0.0-next.4.

### Added

- An `iframe-sized` event, `iframely.on('iframe-sized', (iframe, media) => ...)`, fires each time an embed reports
  its size and the library has applied it. `height-changed` stays silent when the reported size equals the current
  one and arrives a frame later, so a page could not tell when a new embed had its real size without reading the
  `message` protocol itself.

### Changed

- The `heightChanged` event is now `height-changed`, in line with the other event names (`options-changed`,
  `iframe-ready`). `heightChanged` is deprecated and still fires, right after `height-changed` and with the same
  arguments, so existing listeners keep working.

## 2.0.0-next.4 (2026-11-10)

Fourth pre-release of 2.0, under the `next` dist-tag (`npm install @iframely/embed.js@next`); `latest` stays on 1.x.
Removable event listeners, on top of 2.0.0-next.3.

### Added

- `iframely.off(event, cb)` removes every subscription of `cb` to an event, and `iframely.on(event, cb)` now returns
  a function that removes that one subscription. A component can thus drop its listeners when it unmounts; they used
  to stay for the life of the page. A removed listener is not called any more, not even by a `triggerAsync` that was
  already waiting for its animation frame.

## 2.0.0-next.3 (2026-11-09)

Third pre-release of 2.0, under the `next` dist-tag (`npm install @iframely/embed.js@next`); `latest` stays on 1.x.
Fixes from a review of the 2.0 code, on top of 2.0.0-next.2.

### Changed

- The npm module keeps its "no autorun" default to itself instead of writing `autorun: false` into the shared
  `window.iframely.config`. Another `embed.js` on the page (a script tag a CMS adds, or the 1.x cloud script that API
  embed codes include) therefore keeps scanning the page on `DOMContentLoaded`; it used to be switched off by the
  import, and a 1.x copy could not be switched back on. `configure()` consequently treats `autorun` like any other
  key: `configure({ autorun: true })` still turns it on, but not after it was explicitly set to `false`.

### Fixed

- A pre-set `window.iframely = { config: { cdn } }` is no longer replaced by the script's own host when `embed.js` is
  served from the root of a host (`https://static.example.com/embed.js`). A `?cdn=` in the script `src` still wins.
- A document-wide `load()` (the `DOMContentLoaded` autorun included) that arrives while the import request of a
  `load(container)` is pending is replayed when that import ends; it used to be dropped, leaving the links outside the
  container unbuilt. `unload(container)` now cancels a pending import that the container's own `load()` started.
- Links queued for an import from a shadow root, a document fragment or a detached container are released when the
  import fails, does not cover them or is cancelled. They used to keep `data-import-uri`, and every later `load()`
  skipped them.
- `unload(container)` with the `parent` option removes a parent wrapper only inside the container, never the
  container itself or an element above it.
- Two or more `<a data-iframely-url>` links with neither a URL nor an `href` no longer end `load()` in
  "Maximum call stack size exceeded".
- A `postMessage` whose `src` or `context` is not a string no longer makes the message listener throw.
- `unload()` keeps the intersection observers of the iframes it leaves on the page (widgets inside shadow roots),
  which used to stop receiving intersection updates.
- USAGE.md: the React recipe rendered nothing under StrictMode (the Next.js default in development), where the
  effect runs, is cleaned up and runs again on the same element. Its cleanup now restores the markup after
  `unload(el)`.
- The development server also refuses the other names Windows accepts for a dotfile (8.3 short names such as
  `ENV~1`, a trailing dot or space, `name:stream`), and answers only requests whose `Host` is a loopback name, so a
  DNS-rebinding page cannot read the demo pages that carry the API key.

## 2.0.0-next.2 (2026-11-08)

Second pre-release of 2.0, under the `next` dist-tag (`npm install @iframely/embed.js@next`); `latest` stays on 1.x.
2.0.0-next.1 was tagged in this changelog but never published to npm, so this is the first 2.0 release there, and the
changes below come on top of those listed for 2.0.0-next.1.

### Added

- `iframely.LIB_VERSION`: the embed.js release that booted the page, e.g. `'2.0.0'`, injected from `package.json` at
  build time and also readable on the server stub. It is not the API protocol version sent as `v=`, see `API_VERSION`
  below.
- Every bundle in `dist/`, minified ones included, starts with `/*! @iframely/embed.js <version> | MIT | ... */`, so
  a copy (for example in a CMS, or fetched from the cloud) can be identified without running it.
- A console warning when another copy of embed.js initialised `window.iframely` first and its core lacks methods this
  copy provides (typically the 1.x cloud script that API embed codes include, which has no `unload()` or
  `configure()`; or an older release missing a newer method), or reports a different major version. This copy then
  does not start; the warning names both copies, the missing methods and how to load a single copy. Copies that share
  a complete core (`embed.js` with `embed-options.js`, or the cloud script with the npm module) stay silent, as
  before.
- `iframely.load(container)` builds only the embeds inside an element, document fragment or shadow root: links,
  lazy iframes, and a size request to iframes already there; in import mode the container's links are batched into one
  request. It pairs with `unload(container)`. Previously any element other than an `<a>` or `<iframe>` was ignored.
  `load()` without arguments now also asks existing iframes for their size, as USAGE.md already stated.
- USAGE.md "Framework lifecycle": per-container `load(el)` / `unload(el)`, `unload()` on an already detached container,
  and keying the container on the embed HTML. The Svelte recipe is now an attachment, the React one keyed on `html`.
- TypeScript: an `IframelyEvents` map types the callback arguments of `iframely.on` (and `trigger`/`triggerAsync`)
  by event name, custom event names stay untyped; `load()` has overloads for `()`, `(container | anchor)` and
  `(container, url)`.

### Changed

- Options form element ids (and the labels' `for`) are prefixed with the form id passed to `buildOptionsForm`, e.g.
  `w1-_hide` instead of `_hide`, so several forms can share a page. Input names are unchanged.
- Query strings (script `src`, `data-iframely-url`): a value keeps everything after the first `=`, a key without a
  value reads as `''` instead of `"undefined"`, and a malformed percent-encoding is kept as written instead of
  aborting the boot.
- `iframely.optionsTranslator` is installed when an i18n bundle registers its labels rather than at import time. On the
  server it is an identity no-op on the stub.
- The ESM core chunk is `dist/esm/chunks/core.js` (was `server-stub.js`; not a public path). The npm build now ships
  source maps and declaration maps.
- TypeScript: `configure()` (and `extendOptions()`) take `IframelyConfig` instead of `Record<string, any>`, so known
  keys such as `theme` or `cdn` are checked and other keys must be scalars, as the runtime expects.
- `iframely.VERSION` is renamed to `iframely.API_VERSION`, which says what it is: the API protocol version the library
  sends as `v=` (still `1`), not a release number. `VERSION` remains as a deprecated alias with the same value, but the
  library no longer reads it, so assigning it does not change `v=`.

### Fixed

- USAGE.md §1 configured a script-tag page by calling `iframely.configure()` right after an `async` script tag, which
  throws because the script has not run yet. It now pre-sets `window.iframely = { config: { ... } }` before the
  tag, and an e2e test covers that pattern.
- `iframely.configure({ cdn })` sets the iframe host (`iframely.CDN`). The key was documented but did nothing, so
  iframes from your own CDN were neither resized nor recognised by `unload()`. The value may carry a protocol or a
  trailing slash, and a pre-set `window.iframely = { config: { cdn } }` applies at boot; a script `src` `?cdn=` still
  wins. A `CDN` assigned with a protocol is now also matched when routing iframe messages.
- `cancelWidget` fires `unload-widget`, so a cancelled widget's intersection observer and timers are released, and no
  longer throws for a widget that is already detached.
- A `postMessage` whose `src` contains quotes or backslashes no longer makes the message listener throw.
- The development server listens on loopback only and refuses dotfiles, so `.env` and `.git` are not served.

## 2.0.0-next.1 (2026-10-20)

First pre-release of 2.0, prepared for the `next` dist-tag but never published to npm; its changes first ship in
2.0.0-next.2. `latest` stays on 1.x until 2.0.0 ships. Changes since 1.11.0: a rewrite of the toolchain and sources with the same classic script
bundles, plus a real ES module build for npm consumers. See [USAGE.md](USAGE.md) for the recipes and the [README](README.md) for self-hosting and builds.

### Breaking changes

- **The npm package is ESM-only.** `package.json` has `"type": "module"` and an exports map with four entries:
  `@iframely/embed.js`, `@iframely/embed.js/options`, `@iframely/embed.js/i18n/de` and `@iframely/embed.js/i18n/fr`.
  Deep imports of files under `dist/` are not part of the public API. TypeScript declarations are included.
- **The ES module does not auto-run.** Importing `@iframely/embed.js` no longer scans the page on `DOMContentLoaded`.
  Call `iframely.load()` when your markup is in the DOM, or call `iframely.configure({ autorun: true })` right after
  the import to restore the script-tag behavior. The classic script tags (`dist/embed.js` and friends) are unchanged
  and still auto-run.
- **`iframely.extendOptions` is renamed to `iframely.configure`.** The old name remains as a deprecated alias.
- **Legacy browser support is dropped.** ActiveX/Flash detection, `attachEvent`, vendor-prefixed animation frame
  shims and the IE stylesheet fallbacks are gone, and the bundles target Vite's "baseline widely available" set.
- **Options form templates are TypeScript template literals** in `src/options/renderer.ts`; the EJS templates and
  the webpack `ejs-loader` are gone, so custom `.ejs` templates are no longer picked up. Every scalar interpolation is
  now HTML-escaped.
- **Development requires Node 24 and pnpm** (declared via `devEngines`; consumers of the npm package are not
  affected). The build is Vite 8 with TypeScript 7, oxlint and oxfmt; webpack, ejs-loader and ESLint are removed.

### Added

- `iframely.configure(options)` to merge configuration from code. `autorun` can be switched on through it.
- `iframely.unload(container?)`, the inverse of `load()`: removes the widgets the library built from the document or a
  container, releases their intersection observers and pending timers, cancels a pending import request, and fires
  `unload-widget` per widget and a final `unload` event. It does not restore the original `<a data-iframely-url>`
  anchors and does not cover import/shadow DOM widgets.
- Server-side rendering support: importing any entry without a `window` yields an inert stub whose methods are no-ops
  and whose public constants (`VERSION`, `DOMAINS`, `CDN`, `SUPPORTED_THEMES`, ...) and legacy namespaces are readable.
- `iframely.SUPPORT_IFRAME_LOADING_ATTR` is feature-detected from the iframe prototype instead of being derived from a
  Chrome version sniff; browsers without native lazy loading fall back to the server-side `lazy=1` mode.
- A test suite: Vitest unit tests over `src/`, Playwright browser tests against the built bundles with the Iframely API
  stubbed, and `pnpm test:pkg`, which packs the npm tarball and checks every export via `import()` and `require()`, the
  SSR stub and the type declarations under both `bundler` and `nodenext` resolution.
- Demo pages under `demo/`, served by `pnpm serve`, with an optional real API key from a git-ignored `.env`.
- `USAGE.md`, a short recipe guide for the script tag, bundlers, SSR frameworks and the options form.

### Fixed

- Options form: the group template compiled to a lodash `_.escape` call that was not bundled and threw at runtime.
- Options form: option keys containing quotes or brackets no longer break event binding, a radio group with no matching
  value no longer throws on later changes, and the range slider only accepts a number for its `style` value.
- `options.js` loaded without `embed.js` now warns and returns instead of throwing.
- The options subsystem now boots when `embed.js` is loaded before `embed-options.js`, or the base npm entry is
  imported before the options entry.
- Import widgets: every `<script>` in a widget runs (a script following a removed script was skipped), a late import
  response after `unload()` is ignored, and the import cache is cleared between import cycles.
- The `send-intersections` message from an iframe without the library's wrapper structure no longer throws.
- `unload()` removes the host wrapper configured with `parent=`, like `cancelWidget` does.
- Package exports resolve for `require()` on Node 22.12+ and for resolvers using the `default` condition, and the
  shipped declarations resolve under `moduleResolution: node16 / nodenext`.
- The development server rejects encoded-traversal requests that would resolve outside the repository.

### Removed

- The stale `dist/embed-autoplay*` bundles, `lazy-loading-native.js`, the webpack configuration, the EJS templates and
  the ESLint setup.
