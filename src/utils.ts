import iframely from './iframely.js';
// Circular with messaging.ts — safe: postMessage is only used inside
// functions called after both modules have evaluated. Keep the namespace
// import and keep cross-module use deferred (never at top level).
import * as messaging from './messaging.js';
import type { IframelyWidget } from './types.js';

const ABSOLUTE_URL_RE = /^(?:https?:)?\/\//i;

// Hosts whose iframes this library manages: the Iframely domains plus the
// configured CDN (which may carry a protocol when assigned directly).
export function knownDomains(): string[] {
	return iframely.DOMAINS.concat(normalizeCdn(iframely.CDN));
}

// 'https://my.cdn.example/' -> 'my.cdn.example'. getEndpoint() adds the
// protocol-relative '//' itself, and iframes are matched by host.
function normalizeCdn(cdn: string): string {
	return cdn
		.trim()
		.replace(/^(?:https?:)?\/\//i, '')
		.replace(/\/+$/, '');
}

// `cdn` is not a config value but the host of the iframes (iframely.CDN):
// endpoints are built on it and iframes are recognised by it. Empty and
// disabled values are ignored. Returns whether the value was applied, and
// notes it on the shared core for a copy that runs later (see joinCore).
function setCdn(value: unknown): boolean {
	const cdn = typeof value === 'string' ? normalizeCdn(value) : '';
	if (cdn && cdn !== '0' && cdn !== 'false') {
		iframely.CDN = cdn;
		iframely._cdnSet = true;
		return true;
	}
	return false;
}

// `cancel_link` says what a cancelled widget leaves behind (the listener is
// in widget-cancel.ts): 'text', a link when the original <a> had text;
// 'url', a link in any case, to the URL when there was no text; false, no
// link. The value is kept in config, and unlike other keys a false can be
// changed again. iframely.RECOVER_HREFS_ON_CANCEL, the pre-2.0 switch for
// 'url', follows it.
function setCancelLink(value: unknown): void {
	if (value === 'url' || value === 'text') {
		iframely.config.cancel_link = value;
		iframely.RECOVER_HREFS_ON_CANCEL = value === 'url';
	} else if ([0, '0', false, 'false'].includes(value as any)) {
		iframely.config.cancel_link = false;
		iframely.RECOVER_HREFS_ON_CANCEL = false;
	} else {
		console.warn(
			'Using iframely cancel_link with not supported value: "' +
				value +
				'". Supported values are: text, url, false'
		);
	}
}

// An element node, also from another realm (an iframe's document), where
// `instanceof Element` would fail. 'load' targets may be fragments too.
export function isElement(node: unknown): node is Element {
	return !!node && (node as Node).nodeType === Node.ELEMENT_NODE;
}

// The subtree a 'load' scans for markup to build: the document for load(),
// the node itself for load(container) — any element other than an <a> or an
// <iframe>, or a document fragment / shadow root. Undefined when the load
// targets one widget: an <a>, an <iframe>, (container, url), or an import
// widget object.
export function loadRoot(el?: unknown, href?: unknown): ParentNode | undefined {
	if (!el) {
		return document;
	}
	if (href !== undefined || typeof el !== 'object') {
		return undefined;
	}
	const node = el as Node;
	if (
		(node.nodeType === Node.ELEMENT_NODE &&
			node.nodeName !== 'A' &&
			node.nodeName !== 'IFRAME') ||
		node.nodeType === Node.DOCUMENT_NODE ||
		node.nodeType === Node.DOCUMENT_FRAGMENT_NODE
	) {
		return node as unknown as ParentNode;
	}
	return undefined;
}

// Selector matching the iframes served from any of the domains.
function iframeSelector(domains: string[]): string {
	return domains.map((domain) => 'iframe[src*="' + domain + '"]').join(', ');
}

export function boot(): void {
	// boot() runs while the bundle's <script> executes, the only time
	// document.currentScript names it; 'init' could be triggered later.
	const ownScript = findOwnScript();

	iframely.on('init', () => {
		// A pre-set `window.iframely = { config: { cdn } }` applies like
		// configure({ cdn }); a script src ?cdn= below still wins, but the
		// host the script is served from (the fallback CDN) does not.
		let cdnConfigured = false;
		if (iframely.config.cdn !== undefined) {
			cdnConfigured = setCdn(iframely.config.cdn);
			delete iframely.config.cdn;
		}
		// A pre-set `cancel_link` is checked like one given to configure(); a
		// script src ?cancel_link= (or the pre-2.0 ?cancel=0) below wins.
		if (iframely.config.cancel_link !== undefined) {
			setCancelLink(iframely.config.cancel_link);
		}
		// Settings come from the query string of this script's own tag, or of
		// another embed.js tag when ours has none. iframely.CDN stays the
		// default unless our own tag sits at the root of a host, or the page
		// sets it (?cdn=, config.cdn, configure({ cdn }), iframely.CDN =).
		iframely.configure(readScriptSettings(ownScript, cdnConfigured));

		defineDefaultStyles();

		// Set theme for existing iframes.
		if (iframely.config.theme) {
			iframely.setTheme(iframely.config.theme);
		}

		requestSizeOfExistingIframes(knownDomains());
	});

	iframely.load = (...args: any[]) => {
		iframely.trigger('load', ...args);
	};

	// load() and load(container) also ask the managed iframes already in
	// scope for their size, e.g. API HTML with a direct iframe src rendered
	// into a container.
	iframely.on('load', (el?: unknown, href?: unknown) => {
		const root = loadRoot(el, href);
		if (root) {
			requestSizeOfExistingIframes(knownDomains(), root);
		}
	});

	// Inverse of load(): removes the widgets this library built from the
	// document (or from a container). Import/shadow widgets are not covered,
	// and consumed <a data-iframely-url> anchors are not restored —
	// re-rendering the original markup is the host page's job.
	iframely.unload = (el?: Element) => {
		const root = el || document;
		const selector = iframeSelector(knownDomains()) + ', iframe[data-iframely-url]';
		root.querySelectorAll<HTMLIFrameElement>(selector).forEach((iframe) => {
			const widget = getWidget(iframe);
			if (widget) {
				// Lets modules release per-widget state (observers, timeouts).
				iframely.trigger('unload-widget', widget);
				// Like cancelWidget: a configured `parent` wrapper goes with the
				// widget. unload(container) only takes one inside the container:
				// the container itself and what is above it belong to the caller.
				const customParent =
					iframely.config.parent &&
					findParentByClass(widget.maxWidthWrapper, String(iframely.config.parent));
				const removable =
					customParent && (!el || (customParent !== el && el.contains(customParent)));
				(removable ? customParent : widget.maxWidthWrapper).remove();
			}
		});
		iframely.trigger('unload', el);
	};

	iframely.getElementComputedStyle = (el, style) =>
		window.getComputedStyle(el).getPropertyValue(style);

	// helper method to init more config options through js code
	iframely.configure = (options) => {
		if (!options) {
			return;
		}

		Object.keys(options).forEach((key) => {
			// Script src query strings and code both end up here; values are scalars.
			const value: any = options[key];
			if (key === 'cdn') {
				setCdn(value);
				return;
			}
			if (key === 'cancel_link') {
				setCancelLink(value);
				return;
			}
			const normalized = [0, '0', false, 'false'].includes(value)
				? false
				: [1, '1', true, 'true'].includes(value)
					? true
					: value;

			// Set the new value only when undefined or not previously disabled.
			if (iframely.config[key] !== false) {
				iframely.config[key] = normalized;
			}
			if (key === 'nonce') {
				renewDefaultStyles();
			}
		});
	};
}

export function getIframeWrapper(
	iframe: Element,
	checkClass?: boolean
): { aspectWrapper: HTMLElement; maxWidthWrapper: HTMLElement } | undefined {
	const aspectWrapper = iframe.parentElement;

	if (
		!aspectWrapper ||
		aspectWrapper.nodeName !== 'DIV' ||
		nonTextChildCount(aspectWrapper) > 2 /* 2 is lazy-cover */ ||
		(checkClass && aspectWrapper.className !== iframely.ASPECT_WRAPPER_CLASS) ||
		(!checkClass &&
			aspectWrapper.style.position !== 'relative' &&
			aspectWrapper.className !== iframely.ASPECT_WRAPPER_CLASS)
	) {
		return;
	}

	const maxWidthWrapper = aspectWrapper.parentElement;

	if (
		!maxWidthWrapper ||
		maxWidthWrapper.nodeName !== 'DIV' ||
		nonTextChildCount(maxWidthWrapper) > 1 ||
		(checkClass &&
			maxWidthWrapper.className &&
			!maxWidthWrapper.classList.contains(iframely.MAXWIDTH_WRAPPER_CLASS)) ||
		(!checkClass &&
			maxWidthWrapper.className &&
			!/iframely/i.test(maxWidthWrapper.className)) /* users can modify class */
	) {
		return;
	}

	return {
		aspectWrapper: aspectWrapper,
		maxWidthWrapper: maxWidthWrapper
	};
}

export function addDefaultWrappers(el: Element): {
	aspectWrapper: HTMLElement;
	maxWidthWrapper: HTMLElement;
} {
	const maxWidthWrapper = document.createElement('div');
	maxWidthWrapper.className = iframely.MAXWIDTH_WRAPPER_CLASS;

	const aspectWrapper = document.createElement('div');
	aspectWrapper.className = iframely.ASPECT_WRAPPER_CLASS;

	maxWidthWrapper.appendChild(aspectWrapper);
	el.parentNode!.insertBefore(maxWidthWrapper, el);

	return {
		aspectWrapper: aspectWrapper,
		maxWidthWrapper: maxWidthWrapper
	};
}

export function getWidget(iframe: Element): IframelyWidget | undefined {
	const wrapper = getIframeWrapper(iframe);
	if (!wrapper) {
		return;
	}
	const widget: IframelyWidget = {
		iframe: iframe, // can actually be ahref
		aspectWrapper: wrapper.aspectWrapper,
		maxWidthWrapper: wrapper.maxWidthWrapper
	};
	const src = iframe.getAttribute('src');
	if (iframe.nodeName === 'A' && iframe.hasAttribute('href')) {
		widget.url = iframe.getAttribute('href')!;
	} else if (src && /url=/.test(src)) {
		const qs = parseQueryString(src);
		if (qs.url) {
			widget.url = qs.url;
		}
	}
	return widget;
}

export function setStyles(
	el: HTMLElement | undefined | null,
	styles: Record<string, string | number | undefined>
): void {
	if (!el) {
		// let's check it's still defined, just in case
		return;
	}
	Object.keys(styles).forEach((key) => {
		let value: any = styles[key];
		if (
			typeof value === 'number' ||
			(typeof value === 'string' && /^(\d+)?\.?(\d+)$/.test(value))
		) {
			value = value + 'px';
		}

		const elStyle = el.style as any;
		const currentValue = elStyle[key];

		// don't change CSS values in pixels, such as height:0
		if (
			iframely.getElementComputedStyle(el, key) != value &&
			// && don't set default aspect ratio if it's defined in CSS anyway
			!(
				el.className == 'iframely-responsive' &&
				key === 'paddingBottom' &&
				!currentValue &&
				/^56\.2\d+%$/.test(value)
			) &&
			// && do not change max-width if new value === 'keep'.
			!(key === 'max-width' && value === 'keep')
		) {
			elStyle[key] = value || ''; // remove style that is no longer needed
		}
	});
}

export function applyNonce(element: HTMLElement): void {
	if (iframely.config.nonce) {
		element.nonce = iframely.config.nonce;
	}
}

const DEFAULT_STYLES_ID = 'iframely-styles';

// The <style> this copy inserted. A page may ship its own element with the
// id instead (https://iframely.com/docs/omit-css); that one is never touched.
let defaultStyles: HTMLStyleElement | undefined;

function createDefaultStyles(): HTMLStyleElement {
	// copy-paste default styles from https://iframely.com/docs/omit-css
	// box-sizing:border-box - need for iOS Safari .
	const styles = document.createElement('style');
	styles.id = DEFAULT_STYLES_ID;
	applyNonce(styles);
	styles.textContent =
		'.iframely-responsive{top:0;left:0;width:100%;height:0;position:relative;padding-bottom:56.25%;box-sizing:border-box;}.iframely-responsive>*{top:0;left:0;width:100%;height:100%;position:absolute;border:0;box-sizing:border-box;}';
	return styles;
}

function defineDefaultStyles(): void {
	if (!document.getElementById(DEFAULT_STYLES_ID)) {
		defaultStyles = createDefaultStyles();
		document.head.appendChild(defaultStyles);
	}
}

// configure({ nonce }) after the boot: the default styles are in the page
// already, without the nonce (the npm module boots at import), and a strict
// CSP has blocked them. A browser checks the nonce when a <style> is
// inserted, so setting it on that element would change nothing; a new one
// takes its place.
function renewDefaultStyles(): void {
	const nonce = iframely.config.nonce;
	if (nonce && defaultStyles && defaultStyles.isConnected && defaultStyles.nonce !== nonce) {
		const styles = createDefaultStyles();
		defaultStyles.replaceWith(styles);
		defaultStyles = styles;
	}
}

export function addQueryString(href: string, options: Record<string, any>): string {
	const params: string[] = [];

	// The parameters the address has already, by their whole names: `_hotkey=1`
	// is not a `key`. The one exception is as old as the library: an address
	// with `api_key` is not given a `key` too.
	const query = href.indexOf('?');
	const present = (query === -1 ? '' : href.slice(query + 1))
		.split('&')
		.filter((pair) => pair.indexOf('=') > -1)
		.map((pair) => pair.slice(0, pair.indexOf('=')));
	const has = (key: string) =>
		present.indexOf(key) > -1 || (key === 'key' && present.indexOf('api_key') > -1);

	Object.keys(options).forEach((key) => {
		let value = options[key];

		// array is used e.g. for import: uris and ids
		if (Array.isArray(value)) {
			value.forEach((item) => params.push(key + '=' + encodeURIComponent(item)));
		} else if (typeof value !== 'undefined' && !has(key)) {
			// set explicitly in options, skip undefines

			// Do not convert boolean for _option.
			if (typeof value === 'boolean' && key.charAt(0) !== '_') {
				value = value ? 1 : 0;
			}

			params.push(key + '=' + encodeURIComponent(value));
		}
	});

	return params.length ? href + (href.indexOf('?') > -1 ? '&' : '?') + params.join('&') : href;
}

// What an embed's own options cannot set: the page's key, the host of the
// iframe (`CDN` is how getEndpoint is told it) and what the library sets.
// `uri` and `ids` are how the library names the page of an embed to the import
// endpoint, so they are not left for a link to set either.
const RESERVED_EMBED_OPTIONS = ['url', 'uri', 'ids', 'v', 'app', 'key', 'api_key', 'cdn', 'CDN'];

// The links already reported for an attribute with a name that cannot be read.
const warnedEmbedOptions = new WeakSet<Element>();

// The URL options of one embed, from the `data-iframely-options` attribute of
// its link: a query string without the `?`, such as "_start=30&theme=dark".
// It is read the way `new URLSearchParams(options).toString()` writes one: `+`
// is a space and percent-encoding is decoded. Values go into the address as
// written: `true` stays `true`, where a boolean of the page's config becomes
// 1 or 0 (addQueryString). The attribute comes with stored content, so names
// are limited to what can go into a query string as it is, and a pair with
// any other name is skipped.
export function getEmbedOptions(el: Element): Record<string, string> {
	const options: Record<string, string> = {};
	const query = (el.getAttribute('data-iframely-options') || '').trim();
	if (!query) {
		return options;
	}

	// Content that was escaped twice has `&amp;` for `&`, as a script src may
	// (scriptSrc), and an attribute written by hand may break a line or leave
	// spaces around a name or a value. Of two pairs with one name, the last
	// is used.
	let unread = false;
	new URLSearchParams(query.replace(/&amp;/gi, '&')).forEach((value, key) => {
		const name = key.trim();
		if (!/^[\w-]+$/.test(name)) {
			unread = true;
		} else if (RESERVED_EMBED_OPTIONS.indexOf(name) === -1) {
			options[name] = value.trim();
		}
	});

	// Once for a link: the import loader reads the attribute before the link
	// is built, and a link that stays on the page is read again.
	if (unread && !warnedEmbedOptions.has(el)) {
		warnedEmbedOptions.add(el);
		console.warn(
			'Iframely cannot read "data-iframely-options": expected options like "_start=30&theme=dark" in',
			el
		);
	}
	return options;
}

// The iframes whose link set `theme` in its own options. A theme given to the
// page or to a container passes them by: see setTheme() in theme.ts.
const ownTheme = new WeakSet<Element>();

export function keepOwnTheme(iframe: Element): void {
	ownTheme.add(iframe);
}

export function hasOwnTheme(iframe: Element): boolean {
	return ownTheme.has(iframe);
}

export function getEndpoint(
	src: string,
	options?: Record<string, any>,
	config_params?: (string | RegExp)[]
): string {
	let endpoint = src;

	if (!ABSOLUTE_URL_RE.test(src)) {
		endpoint = ((options && options.CDN) || iframely.CDN) + endpoint;
		if (options) {
			delete options.CDN;
		}
	}

	if (!ABSOLUTE_URL_RE.test(endpoint)) {
		endpoint = '//' + endpoint;
	}

	if (options) {
		endpoint = addQueryString(endpoint, options);
	}

	// get additional params from config
	if (config_params && config_params.length) {
		const more_options: Record<string, any> = {};
		Object.keys(iframely.config).forEach((key) => {
			if (containsString(config_params, key)) {
				more_options[key] = iframely.config[key];
			}
		});
		endpoint = addQueryString(endpoint, more_options);
	}

	// A protocol-relative url on a page that is not http(s) (file:, etc.)
	// would resolve against that protocol; pin it to https.
	if (endpoint.startsWith('//') && !/^https?:$/.test(document.location.protocol)) {
		endpoint = 'https:' + endpoint;
	}

	return endpoint;
}

// The src of a <script> as written in the markup, or '' when it has none.
function scriptSrc(script: Element): string {
	return (script.getAttribute('src') || '').replace(/&amp;/gi, '&');
}

// The <script> tag that is running this bundle, when it is one the library
// reads: a full URL to a file named embed.js or iframely.js (SCRIPT_RE).
// Null for the ES module, for a copy bundled into the site's own scripts
// (the running tag is then the site's bundle) and when a loader runs the
// code without a tag.
function findOwnScript(): Element | null {
	const script = document.currentScript;
	return script && iframely.SCRIPT_RE.test(scriptSrc(script)) ? script : null;
}

// The tags that can be a copy of the library; SCRIPT_RE tells which are.
const SCRIPT_TAGS = 'script[src*="embed.js"], script[src*="iframely.js"]';

// The host of an embed.js / iframely.js tag on the page with a key in its
// query string, for a page that has no key: the copy that runs the page did
// not read it. It reads another tag only when its own has no settings, and
// only from a host it can trust (see readScriptSettings); the copy of that
// tag hands the key over if it runs and joins the core (joinCore). '' when
// there is no such tag.
export function unreadKeyHost(): string {
	for (const script of document.querySelectorAll(SCRIPT_TAGS)) {
		const src = scriptSrc(script);
		const host = scriptHost(src);
		const query = parseQueryString(src, ['key', 'api_key']);
		if (host && iframely.SCRIPT_RE.test(src) && (query.key || query.api_key)) {
			return host;
		}
	}
	return '';
}

// The host of a full script URL, in lower case; '' when it has none (file:).
function scriptHost(src: string): string {
	const m = src.match(/^(?:https?:)?\/\/([^/]+)\//i);
	return m ? m[1].toLowerCase() : '';
}

// The settings in a script src query string, without those `skip` names.
// ?cancel=0 is the pre-2.0 spelling of ?cancel_link=url, which wins when both
// are given: it is applied later, by configure().
function scriptSettings(src: string, skip?: (name: string) => boolean): Record<string, string> {
	const options = parseQueryString(
		src,
		iframely.SUPPORTED_QUERY_STRING.concat('cdn', 'cancel', 'cancel_link', 'nonce')
	);
	if (skip) {
		Object.keys(options).forEach((name) => {
			if (skip(name)) {
				delete options[name];
			}
		});
	}
	if (options.cancel) {
		if (options.cancel === '0' || options.cancel === 'false') {
			setCancelLink('url');
		}
		delete options.cancel;
	}
	return options;
}

// Settings for configure(), and the CDN host, from <script> tags.
//
// Other providers also name their scripts embed.js (Instagram, TikTok and
// Threads serve one from the root of their hosts), so a tag is trusted only
// as far as needed:
// - The CDN host is taken from `ownScript` alone, when that file sits at the
//   root of its host (//YOUR_CDN/embed.js). A ?cdn= reaches iframely.CDN
//   through configure() with the returned settings. `cdnConfigured`: the page
//   configured a CDN explicitly, so the script's host must not replace it.
// - Settings are read from `ownScript`. Only when it has none, or there is no
//   own tag, the first other embed.js / iframely.js tag that carries settings
//   provides them: API embed codes add the cloud script without a query
//   string, and it may be the copy that boots on a page whose own tag has
//   the key. Such a tag is read only from a host that can be the page's
//   Iframely script: an Iframely domain or the CDN, the host of `ownScript`,
//   or the host of the page. And it only adds to what the page has set: a
//   pre-set config, the key in either spelling included, and a configured
//   CDN stay as they are.
function readScriptSettings(
	ownScript: Element | null,
	cdnConfigured: boolean
): Record<string, string> {
	let ownHost = '';

	if (ownScript) {
		const src = scriptSrc(ownScript);
		const options = scriptSettings(src);
		ownHost = scriptHost(src);

		const m = src.match(iframely.CDN_RE);
		if (m && !options.cdn && !cdnConfigured) {
			iframely.CDN = m[1];
		}

		if (Object.keys(options).length > 0) {
			return options;
		}
	}

	const hosts = knownDomains()
		.concat(ownHost, document.location.host)
		.map((host) => host.toLowerCase());

	const pageHas = alreadySet(cdnConfigured);

	for (const script of document.querySelectorAll(SCRIPT_TAGS)) {
		const src = scriptSrc(script);
		const host = scriptHost(src);

		if (
			script !== ownScript &&
			iframely.SCRIPT_RE.test(src) &&
			host &&
			hosts.indexOf(host) > -1
		) {
			const options = scriptSettings(src, pageHas);

			if (Object.keys(options).length > 0) {
				return options;
			} // or keep searching
		}
	}

	return {};
}

// Tells the settings of a script tag that are set already and so are not
// taken from a tag that only adds to them. The key counts in either
// spelling, and `cancel` is the old name of `cancel_link`.
function alreadySet(cdnSet: boolean): (name: string) => boolean {
	const config = iframely.config;
	return (name) => {
		if (name === 'cdn') {
			return cdnSet;
		}
		if (name === 'key' || name === 'api_key') {
			return config.key !== undefined || config.api_key !== undefined;
		}
		return config[name === 'cancel' ? 'cancel_link' : name] !== undefined;
	};
}

// What a copy does when another copy has started the core (see bootCore). It
// does not boot, but the tag that loaded it is the one tag it can trust
// whatever its host, because this code runs from it. So it hands the core
// that tag's settings, for what is not set yet, and the tag's host for the
// CDN when the file sits at the root of one. A page with the cloud script of
// API embed codes and a tag of its own then ends up with the same key and
// CDN whichever copy starts first.
//
// The links the core could not build without a key are built when the tag
// brings one, so they do not depend on which copy runs first either.
//
// The CDN counts as not set while it is an Iframely domain that the page did
// not ask for: the default, or the host of the cloud script that started the
// core. The host of the tag is not taken for it when it is an Iframely domain
// too (the cloud script that runs second leaves the CDN as it is), nor when
// it is the host of the page: no CDN serves the page itself, and such a page
// works as long as the other copy starts first.
export function joinCore(): void {
	const ownScript = findOwnScript();
	if (!ownScript) {
		return;
	}
	const src = scriptSrc(ownScript);
	const isIframelyDomain = (host: string) => iframely.DOMAINS.indexOf(host.toLowerCase()) > -1;
	const cdnSet = !!iframely._cdnSet || !isIframelyDomain(normalizeCdn(iframely.CDN));
	const options = scriptSettings(src, alreadySet(cdnSet));

	const m = src.match(iframely.CDN_RE);
	if (
		m &&
		!options.cdn &&
		!cdnSet &&
		!isIframelyDomain(m[1]) &&
		m[1].toLowerCase() !== document.location.host
	) {
		options.cdn = m[1];
	}

	if (Object.keys(options).length > 0) {
		iframely.configure(options);
		// Like 'init': the embeds already on the page get the theme.
		if (options.theme && iframely.config.theme) {
			iframely.setTheme(iframely.config.theme);
		}
		if (options.key || options.api_key) {
			loadKeylessLinks();
		}
	}
}

// Builds the links that were loaded before the page had a key. Those no
// longer in the document are dropped.
function loadKeylessLinks(): void {
	const links = iframely._keylessLinks;
	delete iframely._keylessLinks;
	links?.forEach((link) => {
		if (link.isConnected) {
			iframely.trigger('load', link);
		}
	});
}

function requestSizeOfExistingIframes(domains: string[], root: ParentNode = document): void {
	root.querySelectorAll<HTMLIFrameElement>(iframeSelector(domains)).forEach((iframe) => {
		const src = iframe.src;
		if (
			/^(https?:)?\/\/[^/]+\/api\/iframe\?.+/.test(src) ||
			/^(https?:)?\/\/[^/]+\/\w+(\?.*)?$/.test(src)
		) {
			messaging.postMessage({ method: 'getSize' }, '*', iframe.contentWindow);
		}
	});
}

// Nearest ancestor carrying the class name, or false. Used by cancelWidget
// and unload() to honor the `parent` config: a host wrapper around the
// library's own wrappers that should go away together with the widget.
export function findParentByClass(el: Element, className: string): Element | false {
	let parent = el.parentElement;
	while (parent && !parent.classList.contains(className)) {
		parent = parent.parentElement;
	}
	return parent || false;
}

// Child elements plus text nodes that are not only whitespace.
export function nonTextChildCount(element: Element): number {
	let count = 0;
	element.childNodes.forEach((node) => {
		if (
			node.nodeType === Node.ELEMENT_NODE ||
			(node.nodeType === Node.TEXT_NODE && (node.textContent || '').trim())
		) {
			count++;
		}
	});
	return count;
}

function containsString(list: (string | RegExp)[], findValue: string): boolean {
	return list.some(
		(value) => value === findValue || (value instanceof RegExp && value.test(findValue))
	);
}

export function parseQueryString(
	url: string,
	allowed_query_string?: (string | RegExp)[]
): Record<string, string> {
	const result: Record<string, string> = {};
	const query = url.slice(url.indexOf('?') + 1);
	if (query === url || !query) {
		// No '?' at all, or nothing after it.
		return result;
	}
	query.split('&').forEach((pair) => {
		// Split at the first '=' only: a value may contain more. A key without
		// '=' gets ''. '+' stays literal (not form encoding): raw urls carry it.
		const eq = pair.indexOf('=');
		const key = eq === -1 ? pair : pair.slice(0, eq);
		const value = eq === -1 ? '' : pair.slice(eq + 1);
		if (!allowed_query_string || containsString(allowed_query_string, key)) {
			result[key] = safeDecode(value);
		}
	});
	return result;
}

// decodeURIComponent throws on a stray '%'; keep such a value as written.
function safeDecode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

export function createScript(): HTMLScriptElement {
	const script = document.createElement('script');
	applyNonce(script);
	return script;
}
