# How to use embed.js

embed.js is the client half of [Iframely](https://iframely.com) embeds: it sizes Iframely iframes, handles their
messages, lazy-loads them and can unfurl plain links into embeds. This page is a quick recipe book. The
[README](README.md) covers self-hosting, builds and tests in depth; the full reference is at
[iframely.com/docs/embedjs](https://iframely.com/docs/embedjs).

There are two ways to consume the library:

| Form | File | Auto-runs on page load | Use when |
| --- | --- | --- | --- |
| Classic script | `dist/embed.js` (or `.min.js`) | Yes | Plain HTML pages, CMS themes, Iframely API HTML |
| ES module | `@iframely/embed.js` from npm | No, call `iframely.load()` | Bundlers, SPAs, SSR frameworks |

## 1. Classic script tag

Pass configuration as query-string parameters. The script finds its own tag and reads them, as long as the file is
named `embed.js` or `iframely.js` and `src` is a full URL (`https://...` or `//...`). Serve it from a folder, not the
root of a host: a script at `https://your.host/embed.js` takes `your.host` for your Iframely CDN. Other files named
`embed.js` on the page, such as the scripts of Instagram and TikTok embeds, do not change its settings or the CDN.

```html
<script src="https://your.host/js/embed.js?key=YOUR_KEY_HASH&theme=auto" async></script>
```

Or set the config from code before the script tag. The script picks it up when it starts, whether it loads
`async`, deferred or from cache; query-string parameters in its `src` are merged on top:

```html
<script>
    window.iframely = { config: { key: 'YOUR_KEY_HASH', theme: 'auto' } };
</script>
<script src="https://your.host/js/embed.js" async></script>
```

`iframely.configure()` exists only once the script has run, so call it from code that runs later, not right after
an `async` script tag. Avoid `onload="iframely.configure(...)"` too: the script may already have built the embeds by
then.

Commonly used keys: `key`, `theme` (`auto`, `light`, `dark`), `cdn` (the host your iframes are served from, e.g.
`'iframes.example.com'`, when you use your own CDN; it sets `iframely.CDN`), `lazy`, `maxwidth`, `align`, `nonce`.
The full list is at [iframely.com/docs/parameters](https://iframely.com/docs/parameters).

`key` is the MD5 hash of your API key. Use it rather than `api_key` itself: the config is visible in your page source.
See [allowed origins](https://iframely.com/docs/allow-origins) to limit which sites can use it.

`nonce` is your Content-Security-Policy nonce: the library sets it on the `<style>` with its default styles and on
the scripts it creates. It may be configured after the library has loaded, as the npm module requires: the default
styles are then inserted again with the nonce.

### Markup the script works with

**HTML codes from the Iframely API.** They already include the cloud copy of embed.js. If you self-host the script,
request codes with [`&omit_script=1`](https://iframely.com/docs/omit-script) and include your own copy once per page.

**Plain links, no API call.** Put the URL in an anchor and let the script unfurl it. A `key` is required.

```html
<div class="iframely-embed"><div class="iframely-responsive">
    <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" data-iframely-url></a>
</div></div>
```

Links added after page load are picked up by calling `iframely.load()` again, or `iframely.load(anchor)` for a single
link. `iframely.load(container, url)` appends a new link to a container and unfurls it in one step.

**Options for one embed.** [URL options](https://iframely.com/docs/options) given in the script's query string or to
`configure()` apply to every embed on the page. To set them for one embed, put them on its link, written like a query
string without the `?`:

```html
<div class="iframely-embed"><div class="iframely-responsive">
    <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" data-iframely-url
       data-iframely-options="_start=30&theme=dark"></a>
</div></div>
```

An option on a link replaces the same setting of the page for that embed, and the other settings of the page still
apply. The page's key, the CDN host and the URL cannot be set this way. A link with options is always built as an
iframe of its own, also when the other links of the page go into one import request. The attribute holds no key, so
it is safe to keep in stored content.

A value goes into the address of the iframe as you write it: `_cc=true` is sent as `_cc=true`. The attribute is read
the way a browser's `URLSearchParams` reads a query string, so in a value you write by hand, `&` is `%26`, `+` is
`%2B` and `%` is `%25`. A name may have letters, digits, `_` and `-`; a pair with any other name is skipped, with a
warning in the console. In code, let `URLSearchParams` do the encoding. It takes the `query` object of the
[options form](#4-options-form-url-options) as it is, so the options a user picked there can be stored like this:

```js
iframely.on('options-changed', function (id, container, query) {
    // `link` is the <a> of the embed this form belongs to.
    link.setAttribute('data-iframely-options', new URLSearchParams(query).toString());
});
```

An embed with a `theme` in its options keeps that theme when `iframely.setTheme(theme)` changes the theme of the page.
To change it later, name its iframe: `iframely.setTheme(theme, iframe)`.

## 2. ES module in a browser app

```js
import { iframely } from '@iframely/embed.js';

iframely.configure({ key: 'YOUR_KEY_HASH' });
iframely.load();                 // scan the DOM and build embeds
```

The module has no `<script>` tag of its own to read a CDN host from. If your iframes are served from your own CDN,
pass it too: `iframely.configure({ key: 'YOUR_KEY_HASH', cdn: 'iframes.example.com' })`.

The module never runs on its own: call `load()` when your markup is in the DOM and again after you insert new
embeds. Pair it with `unload()` when a view goes away. In a component, scope both to the component's element:

```js
iframely.load();                 // whole document
iframely.load(containerEl);      // only the embeds inside one container
iframely.unload();               // whole document
iframely.unload(containerEl);    // one container only
```

`unload()` removes the widgets that `load()` built and releases their observers and timers. It does not restore the
original `<a data-iframely-url>` anchors, so re-render your markup before calling `load()` again.

To get the script-tag behavior (auto-run on `DOMContentLoaded`) from the module, turn `autorun` on right after the
import:

```js
import { iframely } from '@iframely/embed.js';

iframely.configure({ key: 'YOUR_KEY_HASH', autorun: true });
```

The module and the `embed.js` script tag share one `window.iframely`, config included, but not this default: the
module only switches its own autorun off. If a page also loads the script tag (a CMS or a third-party widget may add
it), that script still scans the page on `DOMContentLoaded` as it always did. An explicit `autorun` applies to both:
`configure({ autorun: true })` or a pre-set `window.iframely = { config: { autorun: true } }` turns it on for the
module, and a pre-set `autorun: false` turns it off for the script tag and, like any key disabled with `false`,
stays off.

Sharing works only when the copy that initialises `window.iframely` first provides everything the later one needs.
If a pre-2.0 `embed.js` gets there first, the module does not start, and the methods that copy lacks (`unload()` and
`configure()` for 1.x) are missing. If an earlier 2.x release gets there first, such as a cloud copy that is behind
your package, the module does not start either: the page works, but without what later releases added. The console
then shows one `[iframely]` warning that names both copies and the problem: the missing methods, a different major
version, or an earlier release. Load a single copy: request API codes with `omit_script=1` or remove the other
script tag.

## 3. Server-side rendering

Importing the package on the server is safe: it exports an inert stub, has no side effects and shares no state
between requests. Keep `load()` and `unload()` in client-only lifecycle hooks.

Svelte / SvelteKit (an attachment, Svelte 5.29+; with older versions use an action with the same body):

```svelte
<script>
    import { iframely } from '@iframely/embed.js';

    let { html } = $props();
    iframely.configure({ key: 'YOUR_KEY_HASH' });

    function embeds(node) {
        iframely.load(node);
        return () => iframely.unload(node);
    }
</script>

{#key html}
    <div {@attach embeds}>{@html html}</div>
{/key}
```

React / Next.js:

```jsx
import { useEffect, useRef } from 'react';
import { iframely } from '@iframely/embed.js';

iframely.configure({ key: 'YOUR_KEY_HASH' });

function Embed({ html }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        iframely.load(el);
        return () => {
            iframely.unload(el);
            // Put the markup back: StrictMode runs this cleanup and then the effect again on the same
            // element, and React does not re-apply an unchanged dangerouslySetInnerHTML.
            el.innerHTML = html;
        };
    }, [html]);
    return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Embeds({ html }) {
    return <Embed key={html} html={html} />;
}
```

### Framework lifecycle

- Pair `load(el)` and `unload(el)` per container, as above, so a component builds and removes only its own embeds.
- Drop a component's event listeners in the same cleanup: `const stop = iframely.on('height-changed', cb)` and then
  `stop()`, or `iframely.off('height-changed', cb)`. `unload()` does not remove listeners.
- Call `unload(el)` in cleanup even when the framework has already detached `el` (Svelte teardown, React cleanup
  after unmount). That is supported: the widgets inside are still found, and their observers and timers released.
- Key the container on the embed HTML (`{#key html}`, `key={html}`). `load()` consumes the
  `<a data-iframely-url>` anchors and `unload()` does not put them back, so each new API response needs fresh markup;
  without a key, the next `load()` finds nothing to build.
- When cleanup can be followed by a new `load(el)` on the same element, restore the markup in the cleanup, as the
  React recipe does. React's StrictMode does exactly that in development (mount, cleanup, mount), and so does Next.js
  by default; without the restore every embed stays empty there.
- `unload(el)` also cancels a batched import request that `load(el)` started for that container (or for one inside
  `el`) and is still pending.

Typical flow: call the Iframely API on the server with `omit_script=1`, render the returned HTML, then let the
client-side `load()` size the iframes and wire up events. On the server the methods are no-ops and the public
constants such as `iframely.DOMAINS` or `iframely.LIB_VERSION` are readable, so shared code can import the module at
the top level.

`iframely.LIB_VERSION` is the embed.js release, e.g. `'2.0.0'`; check it when a page may load more than one copy.
`iframely.API_VERSION` is not a release number: it is the API protocol version the library sends as `v=`, and stays
`1`. `iframely.VERSION` is its deprecated pre-2.0 name, with the same value.

## 4. Options form (URL options)

[URL options](https://iframely.com/docs/options) are per-URL query parameters users can tweak through an HTML form.
The form builder ships in two script flavors:

* `dist/embed-options.js`: embed.js plus the form builder in one file.
* `dist/options.js`: form builder only, to load next to an existing `embed.js`.
* `dist/options.i18n.de.js`, `dist/options.i18n.fr.js`: optional label translations.

```html
<!-- embed-options.js does not read a query string; pre-set the config instead -->
<script>window.iframely = { config: { key: 'YOUR_KEY_HASH' } };</script>
<script src="https://your.host/js/embed-options.js"></script>
<script src="https://your.host/js/options.i18n.de.js"></script>

<div id="options-form"></div>
<script>
    // `options` is the "options" object from the Iframely API response for this URL.
    var options = {
        theme:   { label: 'Theme color',   value: 'light', values: { light: 'Light', dark: 'Dark', auto: 'Auto' } },
        _hide:   { label: 'Hide artwork',  value: false },
        _height: { label: 'Adjust height', value: 200, range: { min: 100, max: 600 } }
    };

    iframely.on('options-changed', function (id, container, query) {
        // `query` holds the changed parameters; re-request the embed with them.
    });

    iframely.buildOptionsForm(
        'my-form',                              // any id, echoed back in the event
        document.getElementById('options-form'),
        options,
        iframely.optionsTranslator('de')        // optional
    );
</script>
```

From a bundler, import the options entry. It includes everything the base entry does, and importing both in one app
is fine: they share a single `iframely` object.

```js
import { iframely } from '@iframely/embed.js/options';
import '@iframely/embed.js/i18n/de';   // optional translations

iframely.buildOptionsForm('my-form', formEl, options, iframely.optionsTranslator('de'));
```

Style the generated form with CSS (`.iframely-option`, `.iframely-option__label`, `.iframely-option__input`, ...)
or edit the template literals in `src/options/renderer.ts` and rebuild.

## 5. Runtime API at a glance

| Call | What it does |
| --- | --- |
| `iframely.configure(opts)` | Merge config keys (`key`, `theme`, ...). A key disabled with `false` stays off. `cdn` sets the iframe host (`iframely.CDN`) instead. |
| `iframely.load()` | Scan the whole document: unfurl links, start lazy iframes, size existing ones. |
| `iframely.load(container)` | The same, inside one element (or shadow root) only. In import mode, the container's links are batched into one request. |
| `iframely.load(anchor)` / `iframely.load(container, url)` | Unfurl one link, or append a new link to a container and unfurl it. |
| `iframely.unload(container?)` | Remove built widgets and release their observers and timers. |
| `iframely.setTheme(theme, container?)` | Switch live iframes to `auto`, `light` or `dark`. An embed with a `theme` of its own in `data-iframely-options` keeps it, unless `container` is its iframe. |
| `iframely.on(event, cb)` | Subscribe to library events. Returns a function that removes the subscription. |
| `iframely.off(event, cb)` | Remove every subscription of `cb` to the event. |
| `iframely.buildOptionsForm(id, el, options, translator?)` | Render a URL options form (options bundle only). |
| `iframely.optionsTranslator(lang)` | Translator for `buildOptionsForm` from a loaded i18n bundle. |

Useful events for `iframely.on`:

| Event | Arguments | Fired when |
| --- | --- | --- |
| `iframe-ready` | `iframe` | An embed iframe has been created or revealed. |
| `options-changed` | `id, container, query` | The user changed a value in an options form. |
| `set-theme` | `theme` | `setTheme()` applied a theme. |
| `height-changed` | `iframe, oldHeight, newHeight` | An embed changed its height. |
| `iframe-sized` | `iframe, media` | An embed reported its size (`media.height`, `media['aspect-ratio']`, ...) and it was applied. Fires on every report, also when the height stays the same, so it tells when a new embed has its real size: the moment to drop a placeholder or a reserved height. |
| `cancel` | `url, parentNode, text, nextSibling` | No embed for the URL; the widget was removed. |
| `unload` | `container?` | `unload()` finished. |

When an embed is cancelled, the library removes the widget and, if the original `<a>` had text, puts a plain link
with that text (`target="_blank" rel="noopener"`) in its place; a link without text leaves nothing behind. The
`cancel_link` key changes that, through `configure()`, the pre-set config or the script `src`:

| `cancel_link` | A cancelled embed leaves |
| --- | --- |
| `'text'` (default) | A link with the original text; nothing when the link had none. |
| `'url'` | A link in any case, with the URL as its text when the link had none. |
| `false` | Nothing. Render your own fallback from a `cancel` listener. |

The library puts its link back before your own `cancel` listener runs, so with `'text'` or `'url'` do not add a
second one for a link it has already restored. Unlike other keys, `cancel_link: false` can be changed again.
`?cancel=0` in the script `src` and `iframely.RECOVER_HREFS_ON_CANCEL = true` are the pre-2.0 ways to get `'url'`
and keep working. `iframely.cancelWidget(widget)` is the method behind a cancel; the library calls it for you.

With TypeScript, `iframely.on` infers the callback arguments from the event name (the `IframelyEvents` type lists
them), `load()` has one overload per form above, and `configure()` checks the known keys. Other event names are
custom events with untyped arguments, so a misspelled event name still compiles.

`iframely.extendOptions` is a deprecated alias of `configure`; `iframely.widgets.load`, `iframely.events.on` and
`iframely.events.trigger` remain as pre-2.0 shims. The `heightChanged` event is the deprecated pre-2.0 name of
`height-changed` and still fires, right after it.
