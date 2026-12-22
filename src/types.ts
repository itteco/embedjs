export type ConfigValue = string | number | boolean;

// What iframely.configure() takes and iframely.config holds. Any other key is
// a scalar, e.g. URL options such as `_hide` (https://iframely.com/docs/parameters).
export interface IframelyConfig {
	/** Your Iframely API key (or `key`, its hashed form). */
	api_key?: string;
	key?: string;
	/** `'auto'`, `'light'` or `'dark'`. */
	theme?: string;
	/**
	 * Scan the page on `DOMContentLoaded`. When not set, the script tag does and the npm module does not;
	 * a value set here applies to both.
	 */
	autorun?: boolean;
	/**
	 * Host your iframes are served from, when you use your own CDN. configure() moves it to
	 * {@link Iframely.CDN}; it is not kept in config.
	 */
	cdn?: string | false;
	/**
	 * What a cancelled widget (no embed for the URL) leaves in its place. `'text'`, the default: a
	 * link with the text of the original `<a>`, nothing when it had none. `'url'`: a link in any
	 * case, with the URL as the text when there was none. `false`: nothing; render your own
	 * fallback from a `cancel` listener. Unlike other keys, a `false` can be changed again.
	 */
	cancel_link?: 'text' | 'url' | false;
	nonce?: string;
	shadow?: string;
	lazy?: ConfigValue;
	maxwidth?: ConfigValue;
	maxheight?: ConfigValue;
	align?: string;
	language?: string;
	import?: ConfigValue;
	parent?: string;
	[key: string]: ConfigValue | undefined;
}

export interface IframelyWidget {
	// Can actually be an <a> before unfurling, hence Element.
	iframe: Element;
	aspectWrapper: HTMLElement;
	maxWidthWrapper: HTMLElement;
	url?: string;
}

// Cross-window payloads are dynamic by nature; typed pragmatically.
export interface IframelyMessage {
	method?: string;
	type?: string;
	context?: string;
	src?: string;
	url?: string;
	height?: number;
	domains?: string | string[];
	[key: string]: any;
}

export interface FindIframeOptions {
	contentWindow: MessageEventSource | Window | null;
	src?: string;
	domains?: string[] | false;
}

export type TranslatorFn = (label: string) => string;

export type FormElementType = 'checkbox' | 'range' | 'text' | 'radio' | 'select' | 'group';

export interface RadioItem {
	id?: string;
	value: string | number | boolean;
	label: string;
	checked?: boolean;
}

export interface ElementContext {
	key?: string;
	// DOM id, defaults to key.
	id?: string;
	label?: string | false;
	checked?: boolean;
	value?: string | number | boolean;
	min?: number;
	max?: number;
	placeholder?: string;
	inputType?: string;
	inline?: boolean;
	items?: RadioItem[];
	elements?: FormElement[];
	elementsHtml?: string;
	[key: string]: any;
}

export interface FormElement {
	type: FormElementType;
	context: ElementContext;
	order?: number;
	getQuery?: (inputValue: any) => Record<string, unknown>;
	inputs?: ArrayLike<HTMLInputElement | HTMLSelectElement>;
	[key: string]: any;
}

export interface WidgetOption {
	label?: string;
	value?: ConfigValue;
	values?: Record<string, string>;
	placeholder?: string;
	range?: { min: number; max: number };
	[key: string]: any;
}

export type WidgetOptions = Record<string, any>;

/**
 * Arguments of the library events, by event name, as passed to `iframely.on`
 * callbacks. Events marked internal serve the library's own modules and may
 * change without notice. Any other name is a custom event with untyped
 * arguments, so a misspelled name still compiles; only the payloads of the
 * names listed here are checked.
 */
export interface IframelyEvents {
	/** @internal Boot finished. Handlers run once and are then dropped. */
	init: [];
	/** load() was called: the document (no target), a container, an anchor or lazy iframe, or (container, url). */
	load: [target?: Element | DocumentFragment, url?: string];
	/** unload() finished, for the whole document or one container. */
	unload: [container?: Element];
	/** A widget is being removed by unload() or cancelWidget(); release what you keep for it. */
	'unload-widget': [widget: IframelyWidget];
	/** An embed iframe has been created or revealed. */
	'iframe-ready': [iframe: HTMLIFrameElement];
	/** @internal A message from an embed iframe; `widget` is undefined without the wrapper structure. */
	message: [widget: IframelyWidget | undefined, message: IframelyMessage];
	/** An embed reported its URL options (for buildOptionsForm). */
	options: [widget: IframelyWidget | undefined, options: WidgetOptions];
	/** The user changed a value in an options form. */
	'options-changed': [id: string, container: HTMLElement, query: Record<string, any>];
	/** setTheme() applied a theme to the whole page. */
	'set-theme': [theme: string];
	/**
	 * A widget was cancelled (no embed for the URL) and removed. `text` is the text of the original
	 * `<a>`. Unless the `cancel_link` config is `false`, the library has already put a link in the
	 * place of the widget when `text` is not empty (with `'url'`, in any case).
	 */
	cancel: [url: string, parentNode: Node | null, text: string | null, nextSibling: Node | null];
	/** An embed asked to open a link. */
	click: [href: string];
	'open-href': [href: string];
	/** An embed iframe changed its height (CSS values, e.g. `'300px'`). */
	'height-changed': [iframe: Element, oldHeight: string, newHeight: string];
	/** @deprecated Pre-2.0 name of `height-changed`; fires right after it, with the same arguments. */
	heightChanged: [iframe: Element, oldHeight: string, newHeight: string];
	/**
	 * An embed reported its size and the wrapper styles were set from it. `media` is what it reported
	 * (`height`, `aspect-ratio`, `max-width`, ...). Fires on every report, also when nothing changed.
	 */
	'iframe-sized': [iframe: Element, media: Record<string, any>];
	/** @internal */
	'import-loaded': [importOptions: Record<string, any>];
	/** @internal */
	'import-widget-ready': [el: Element];
	/** @internal */
	'import-shadow-widget-before-render': [options: Record<string, any>];
	/** @internal */
	'import-shadow-widget-after-render': [options: Record<string, any>];
}

export type IframelyEventName = keyof IframelyEvents;

// A custom event name: any string that is not one of IframelyEvents, so the
// untyped overloads below never accept a known event with a wrong payload.
type CustomEventName<E extends string> = E extends IframelyEventName ? never : E;

export interface Iframely {
	config: IframelyConfig;
	_loaded?: boolean;
	/** @internal The page set the CDN explicitly, be it to an Iframely domain. */
	_cdnSet?: boolean;
	/** @internal Links not built for want of a key, for a copy that brings one. */
	_keylessLinks?: Set<HTMLAnchorElement>;

	// events.ts
	/**
	 * Subscribe to a library event (see {@link IframelyEvents}) or a custom one.
	 * Returns a function that removes this subscription.
	 */
	on<E extends IframelyEventName>(event: E, cb: (...args: IframelyEvents[E]) => void): () => void;
	on<E extends string>(event: CustomEventName<E>, cb: (...args: any[]) => void): () => void;
	/** Remove every subscription of `cb` to the event. */
	off<E extends IframelyEventName>(event: E, cb: (...args: IframelyEvents[E]) => void): void;
	off<E extends string>(event: CustomEventName<E>, cb: (...args: any[]) => void): void;
	trigger<E extends IframelyEventName>(event: E, ...args: IframelyEvents[E]): void;
	trigger<E extends string>(event: CustomEventName<E>, ...args: any[]): void;
	triggerAsync<E extends IframelyEventName>(event: E, ...args: IframelyEvents[E]): void;
	triggerAsync<E extends string>(event: CustomEventName<E>, ...args: any[]): void;

	// utils.ts
	/** Build the embeds in the whole document. */
	load(): void;
	/**
	 * Build the embeds inside a container (an element, fragment or shadow root),
	 * or unfurl one `<a data-iframely-url>` or lazy `<iframe data-iframely-url>`.
	 */
	load(target: Element | DocumentFragment): void;
	/** Append a link to `url` to the container and unfurl it. */
	load(container: Element, url: string): void;
	/**
	 * Inverse of load(): removes built widgets from the document (or a
	 * container), releases their intersection observers and pending timers.
	 * Import/shadow widgets are not covered; consumed anchors are not restored.
	 */
	unload(el?: Element): void;
	configure(options: IframelyConfig | undefined): void;
	/** @deprecated Pre-2.0 name of {@link Iframely.configure}. */
	extendOptions(options: IframelyConfig | undefined): void;
	getElementComputedStyle(el: Element, style: string): string | undefined;

	// messaging.ts
	findIframe(options: FindIframeOptions): HTMLIFrameElement | undefined;

	// theme.ts
	/**
	 * Sets the theme of the page, or of the embeds in `container`. An embed with
	 * a `theme` in its own data-iframely-options keeps it, unless `container` is
	 * its iframe.
	 */
	setTheme(theme?: string, container?: Element): void;

	// import.ts
	addEventListener(elem: EventTarget, type: string, handler: (e: any) => void): void;
	isTouch(): boolean;
	/** @internal Callback of the import request: builds the widgets of its response. */
	buildImportWidgets(importOptions: Record<string, any>): void;

	// widget-cancel.ts
	/**
	 * Remove a widget that has no embed. Fires `cancel` (when the widget has a `url`) and
	 * `unload-widget`. The library calls it when an embed or an import response asks for it.
	 */
	cancelWidget(widget?: { iframe: Element; maxWidthWrapper: Element; url?: string | null }): void;

	// widget-click.ts
	/**
	 * Opens a link an embed asked to open: in this window when it is on the page's origin, in a
	 * new tab otherwise. A function pre-set as `window.iframely.openHref` before the library
	 * boots replaces it.
	 */
	openHref(href: string): void;

	// options subsystem (only present when an options bundle is loaded)
	buildOptionsForm?(
		id: string,
		formContainer: HTMLElement,
		options: WidgetOptions,
		translator?: TranslatorFn | null
	): void;
	optionsTranslator?(lang: string): TranslatorFn | undefined;

	// const.ts
	/**
	 * API protocol version, sent to Iframely as the `v=` parameter. Not the
	 * library version: see {@link Iframely.LIB_VERSION}.
	 */
	API_VERSION: number;
	/** @deprecated Pre-2.0 name of {@link Iframely.API_VERSION}; the library no longer reads it. */
	VERSION: number;
	/** The embed.js release that booted this page, e.g. `'2.0.0'`. Absent in 1.x. */
	LIB_VERSION: string;
	ASPECT_WRAPPER_CLASS: string;
	MAXWIDTH_WRAPPER_CLASS: string;
	LOADER_CLASS: string;
	DOMAINS: string[];
	CDN: string;
	BASE_RE: RegExp;
	ID_RE: RegExp;
	SCRIPT_RE: RegExp;
	CDN_RE: RegExp;
	SUPPORTED_QUERY_STRING: (string | RegExp)[];
	SUPPORTED_THEMES: string[];
	LAZY_IFRAME_SHOW_TIMEOUT: number;
	LAZY_IFRAME_FADE_TIMEOUT: number;
	CLEAR_WRAPPER_STYLES_TIMEOUT: number;
	/**
	 * Pre-2.0 switch for `configure({ cancel_link: 'url' })`, which sets it: `true` replaces a
	 * cancelled widget whose `<a>` had no text by a link to its URL. Default `false`.
	 */
	RECOVER_HREFS_ON_CANCEL: boolean;
	SHADOW: string;
	SUPPORT_IFRAME_LOADING_ATTR: boolean;

	// deprecated.ts shims
	/** @deprecated Pre-2.0 namespace; `widgets.load` is {@link Iframely.load}. */
	widgets: { load?: Iframely['load'] };
	/** @deprecated Pre-2.0 namespace; `events.on` and `events.trigger` are {@link Iframely.on} and {@link Iframely.trigger}. */
	events: { on?: Iframely['on']; trigger?: Iframely['trigger'] };

	// The singleton is mutated across modules and bundles; this escape hatch
	// keeps cross-module assignments compiling under strict mode.
	[key: string]: any;
}

declare global {
	interface Window {
		iframely?: Iframely;
	}
}
