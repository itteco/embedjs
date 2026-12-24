/*! @iframely/embed.js 2.1.0-next.1 | MIT | https://github.com/itteco/embedjs */
(function() {

// src/iframely.ts
	var iframely = typeof window === "undefined" ? {} : window.iframely = window.iframely || {};
	iframely.config = iframely.config || {};

// src/dom-ready.ts
	var autorunDefault = true;
	var DOMReady = (f) => {
		if (document.readyState === "complete" || document.readyState === "interactive") setTimeout(f, 0);
		document.addEventListener("DOMContentLoaded", f);
	};
	if (typeof document !== "undefined") DOMReady(() => {
		if ((iframely.config.autorun ?? autorunDefault) !== false) iframely.trigger("load");
	});

// src/constants.ts
	var LIB_VERSION = "2.1.0-next.1";
	var CORE_API = [
		"addEventListener",
		"buildImportWidgets",
		"cancelWidget",
		"configure",
		"extendOptions",
		"findIframe",
		"getElementComputedStyle",
		"isTouch",
		"load",
		"off",
		"on",
		"openHref",
		"setTheme",
		"trigger",
		"triggerAsync",
		"unload"
	];
	function createConstants() {
		const DOMAINS = [
			"cdn.iframe.ly",
			"iframe.ly",
			"if-cdn.com",
			"iframely.net"
		];
		return {
			API_VERSION: 1,
			VERSION: 1,
			LIB_VERSION,
			ASPECT_WRAPPER_CLASS: "iframely-responsive",
			MAXWIDTH_WRAPPER_CLASS: "iframely-embed",
			LOADER_CLASS: "iframely-loader",
			DOMAINS,
			CDN: DOMAINS[0],
			BASE_RE: /^(?:https?:)?\/\/[^/]+/i,
			ID_RE: /^(?:https?:)?\/\/[^/]+\/(\w+-?\w+)(?:\?.*)?$/,
			SCRIPT_RE: /^(?:https?:|file:\/)?\/\/[^/]+(?:.+)?\/(?:embed|iframely)\.js(?:[^/]+)?$/i,
			CDN_RE: /^(?:https?:)?\/\/([^/]+)\/(?:embed|iframely)\.js(?:[^/]+)?$/i,
			SUPPORTED_QUERY_STRING: [
				"api_key",
				"key",
				"iframe",
				"html5",
				"playerjs",
				"align",
				"language",
				"media",
				"maxwidth",
				"maxheight",
				"lazy",
				"import",
				"parent",
				"shadow",
				"click_to_play",
				"autoplay",
				"mute",
				"card",
				"consent",
				"theme",
				/^_.+/
			],
			SUPPORTED_THEMES: [
				"auto",
				"light",
				"dark"
			],
			LAZY_IFRAME_SHOW_TIMEOUT: 3e3,
			LAZY_IFRAME_FADE_TIMEOUT: 200,
			CLEAR_WRAPPER_STYLES_TIMEOUT: 3e3,
			RECOVER_HREFS_ON_CANCEL: false,
			SHADOW: "iframely-shadow",
			SUPPORT_IFRAME_LOADING_ATTR: typeof HTMLIFrameElement !== "undefined" && "loading" in HTMLIFrameElement.prototype
		};
	}

// src/const.ts
	function boot$16() {
		const constants = createConstants();
		constants.CDN = iframely.CDN || constants.CDN;
		Object.assign(iframely, constants);
	}

// src/events.ts
	var nextTick = (fn) => {
		window.requestAnimationFrame(fn);
	};
	var callbacksStack = {};
	function remove(event, match) {
		const events = callbacksStack[event];
		if (!events) return;
		callbacksStack[event] = events.filter((listener) => {
			if (match(listener)) {
				listener.removed = true;
				return false;
			}
			return true;
		});
	}
	function trigger(event, async, args) {
		const events = callbacksStack[event] || [];
		const call = (listener) => {
			if (!listener.removed) listener.cb.apply(iframely, args);
		};
		events.forEach((listener) => {
			if (async) nextTick(() => call(listener));
			else call(listener);
		});
		if (event === "init") callbacksStack[event] = [];
	}
	function boot$15() {
		iframely.on = (event, cb) => {
			const listener = { cb };
			callbacksStack[event] = (callbacksStack[event] || []).concat(listener);
			return () => remove(event, (l) => l === listener);
		};
		iframely.off = (event, cb) => {
			remove(event, (l) => l.cb === cb);
		};
		iframely.trigger = (event, ...args) => {
			trigger(event, false, args);
		};
		iframely.triggerAsync = (event, ...args) => {
			trigger(event, true, args);
		};
	}

// src/messaging.ts
	function receiveMessage(callback) {
		window.addEventListener("message", (e) => {
			let message;
			try {
				if (typeof e.data === "string") message = JSON.parse(e.data);
				else if (typeof e.data === "object") message = e.data;
			} catch {
				if (typeof e.data === "string") {
					const m = e.data.match(/heightxPYMx(\d+)/);
					if (m) message = {
						method: "resize",
						height: parseInt(m[1]) + 1,
						domains: "all"
					};
				}
			}
			callback(e, message);
		}, false);
	}
	function findIframeByContentWindow(iframes, contentWindow) {
		let foundIframe;
		for (let i = 0; i < iframes.length && !foundIframe; i++) {
			const iframe = iframes[i];
			if (iframe.contentWindow === contentWindow) foundIframe = iframe;
		}
		return foundIframe;
	}
	function findIframeInElement(element, options) {
		let foundIframe, iframes;
		if (typeof options.src === "string" && options.src) {
			const src = options.src.replace(/^https?:/, "").replace(/["\\]/g, "\\$&");
			iframes = element.querySelectorAll("iframe[src*=\"" + src + "\"]");
			foundIframe = findIframeByContentWindow(iframes, options.contentWindow);
		}
		if (!foundIframe) {
			iframes = options.domains ? element.querySelectorAll("iframe[src*=\"" + (options.domains || iframely.DOMAINS).join("\"], iframe[src*=\"") + "\"]") : element.querySelectorAll("iframe");
			foundIframe = findIframeByContentWindow(iframes, options.contentWindow);
		}
		return foundIframe;
	}
	function findIframeInShadowRoots(element, options) {
		let foundIframe;
		const className = "." + (iframely.config.shadow || iframely.SHADOW);
		const shadowRoots = element.querySelectorAll(className);
		for (let i = 0; i < shadowRoots.length && !foundIframe; i++) {
			const shadowRoot = shadowRoots[i].shadowRoot;
			if (shadowRoot) {
				foundIframe = findIframeInElement(shadowRoot, options);
				if (!foundIframe) foundIframe = findIframeInShadowRoots(shadowRoot, options);
			}
		}
		return foundIframe;
	}
	function boot$14() {
		if (!iframely.findIframe) iframely.findIframe = (options) => {
			let foundIframe = findIframeInElement(document, options);
			if (!foundIframe) foundIframe = findIframeInShadowRoots(document, options);
			return foundIframe;
		};
		receiveMessage((e, message) => {
			if (message && (message.method || message.type || message.context)) {
				const src = message.src || message.context;
				const foundIframe = iframely.findIframe({
					contentWindow: e.source,
					src: typeof src === "string" ? src : void 0,
					domains: message.domains !== "all" && knownDomains()
				});
				if (foundIframe) {
					const widget = getWidget(foundIframe);
					if (widget && message.url) widget.url = message.url;
					iframely.trigger("message", widget, message);
				}
			}
		});
	}
	function postMessage(message, target_url, target) {
		if (typeof message === "object") message.context = document.location.href;
		const data = JSON.stringify(message);
		target_url = target_url || "*";
		target = target || window.parent;
		target.postMessage(data, target_url.replace(/([^:]+:\/\/[^/]+).*/, "$1"));
	}

// src/utils.ts
	var ABSOLUTE_URL_RE = /^(?:https?:)?\/\//i;
	function knownDomains() {
		return iframely.DOMAINS.concat(normalizeCdn(iframely.CDN));
	}
	function normalizeCdn(cdn) {
		return cdn.trim().replace(/^(?:https?:)?\/\//i, "").replace(/\/+$/, "");
	}
	function setCdn(value) {
		const cdn = typeof value === "string" ? normalizeCdn(value) : "";
		if (cdn && cdn !== "0" && cdn !== "false") {
			iframely.CDN = cdn;
			iframely._cdnSet = true;
			return true;
		}
		return false;
	}
	function setCancelLink(value) {
		if (value === "url" || value === "text") {
			iframely.config.cancel_link = value;
			iframely.RECOVER_HREFS_ON_CANCEL = value === "url";
		} else if ([
			0,
			"0",
			false,
			"false"
		].includes(value)) {
			iframely.config.cancel_link = false;
			iframely.RECOVER_HREFS_ON_CANCEL = false;
		} else console.warn("Using iframely cancel_link with not supported value: \"" + value + "\". Supported values are: text, url, false");
	}
	function isElement(node) {
		return !!node && node.nodeType === Node.ELEMENT_NODE;
	}
	function loadRoot(el, href) {
		if (!el) return document;
		if (href !== void 0 || typeof el !== "object") return;
		const node = el;
		if (node.nodeType === Node.ELEMENT_NODE && node.nodeName !== "A" && node.nodeName !== "IFRAME" || node.nodeType === Node.DOCUMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) return node;
	}
	function iframeSelector(domains) {
		return domains.map((domain) => "iframe[src*=\"" + domain + "\"]").join(", ");
	}
	function boot$13() {
		const ownScript = findOwnScript();
		iframely.on("init", () => {
			let cdnConfigured = false;
			if (iframely.config.cdn !== void 0) {
				cdnConfigured = setCdn(iframely.config.cdn);
				delete iframely.config.cdn;
			}
			if (iframely.config.cancel_link !== void 0) setCancelLink(iframely.config.cancel_link);
			iframely.configure(readScriptSettings(ownScript, cdnConfigured));
			defineDefaultStyles();
			if (iframely.config.theme) iframely.setTheme(iframely.config.theme);
			requestSizeOfExistingIframes(knownDomains());
		});
		iframely.load = (...args) => {
			iframely.trigger("load", ...args);
		};
		iframely.on("load", (el, href) => {
			const root = loadRoot(el, href);
			if (root) requestSizeOfExistingIframes(knownDomains(), root);
		});
		iframely.unload = (el) => {
			const root = el || document;
			const selector = iframeSelector(knownDomains()) + ", iframe[data-iframely-url]";
			root.querySelectorAll(selector).forEach((iframe) => {
				const widget = getWidget(iframe);
				if (widget) {
					iframely.trigger("unload-widget", widget);
					const customParent = iframely.config.parent && findParentByClass(widget.maxWidthWrapper, String(iframely.config.parent));
					(customParent && (!el || customParent !== el && el.contains(customParent)) ? customParent : widget.maxWidthWrapper).remove();
				}
			});
			iframely.trigger("unload", el);
		};
		iframely.getElementComputedStyle = (el, style) => window.getComputedStyle(el).getPropertyValue(style);
		iframely.configure = (options) => {
			if (!options) return;
			Object.keys(options).forEach((key) => {
				const value = options[key];
				if (key === "cdn") {
					setCdn(value);
					return;
				}
				if (key === "cancel_link") {
					setCancelLink(value);
					return;
				}
				const normalized = [
					0,
					"0",
					false,
					"false"
				].includes(value) ? false : [
					1,
					"1",
					true,
					"true"
				].includes(value) ? true : value;
				if (iframely.config[key] !== false) iframely.config[key] = normalized;
				if (key === "nonce") renewDefaultStyles();
			});
		};
	}
	function getIframeWrapper(iframe, checkClass) {
		const aspectWrapper = iframe.parentElement;
		if (!aspectWrapper || aspectWrapper.nodeName !== "DIV" || nonTextChildCount(aspectWrapper) > 2 || checkClass && aspectWrapper.className !== iframely.ASPECT_WRAPPER_CLASS || !checkClass && aspectWrapper.style.position !== "relative" && aspectWrapper.className !== iframely.ASPECT_WRAPPER_CLASS) return;
		const maxWidthWrapper = aspectWrapper.parentElement;
		if (!maxWidthWrapper || maxWidthWrapper.nodeName !== "DIV" || nonTextChildCount(maxWidthWrapper) > 1 || checkClass && maxWidthWrapper.className && !maxWidthWrapper.classList.contains(iframely.MAXWIDTH_WRAPPER_CLASS) || !checkClass && maxWidthWrapper.className && !/iframely/i.test(maxWidthWrapper.className)) return;
		return {
			aspectWrapper,
			maxWidthWrapper
		};
	}
	function addDefaultWrappers(el) {
		const maxWidthWrapper = document.createElement("div");
		maxWidthWrapper.className = iframely.MAXWIDTH_WRAPPER_CLASS;
		const aspectWrapper = document.createElement("div");
		aspectWrapper.className = iframely.ASPECT_WRAPPER_CLASS;
		maxWidthWrapper.appendChild(aspectWrapper);
		el.parentNode.insertBefore(maxWidthWrapper, el);
		return {
			aspectWrapper,
			maxWidthWrapper
		};
	}
	function getWidget(iframe) {
		const wrapper = getIframeWrapper(iframe);
		if (!wrapper) return;
		const widget = {
			iframe,
			aspectWrapper: wrapper.aspectWrapper,
			maxWidthWrapper: wrapper.maxWidthWrapper
		};
		const src = iframe.getAttribute("src");
		if (iframe.nodeName === "A" && iframe.hasAttribute("href")) widget.url = iframe.getAttribute("href");
		else if (src && /url=/.test(src)) {
			const qs = parseQueryString(src);
			if (qs.url) widget.url = qs.url;
		}
		return widget;
	}
	function setStyles(el, styles) {
		if (!el) return;
		Object.keys(styles).forEach((key) => {
			let value = styles[key];
			if (typeof value === "number" || typeof value === "string" && /^(\d+)?\.?(\d+)$/.test(value)) value = value + "px";
			const elStyle = el.style;
			const currentValue = elStyle[key];
			if (iframely.getElementComputedStyle(el, key) != value && !(el.className == "iframely-responsive" && key === "paddingBottom" && !currentValue && /^56\.2\d+%$/.test(value)) && !(key === "max-width" && value === "keep")) elStyle[key] = value || "";
		});
	}
	function applyNonce(element) {
		if (iframely.config.nonce) element.nonce = iframely.config.nonce;
	}
	var DEFAULT_STYLES_ID = "iframely-styles";
	var defaultStyles;
	function createDefaultStyles() {
		const styles = document.createElement("style");
		styles.id = DEFAULT_STYLES_ID;
		applyNonce(styles);
		styles.textContent = ".iframely-responsive{top:0;left:0;width:100%;height:0;position:relative;padding-bottom:56.25%;box-sizing:border-box;}.iframely-responsive>*{top:0;left:0;width:100%;height:100%;position:absolute;border:0;box-sizing:border-box;}";
		return styles;
	}
	function defineDefaultStyles() {
		if (!document.getElementById(DEFAULT_STYLES_ID)) {
			defaultStyles = createDefaultStyles();
			document.head.appendChild(defaultStyles);
		}
	}
	function renewDefaultStyles() {
		const nonce = iframely.config.nonce;
		if (nonce && defaultStyles && defaultStyles.isConnected && defaultStyles.nonce !== nonce) {
			const styles = createDefaultStyles();
			defaultStyles.replaceWith(styles);
			defaultStyles = styles;
		}
	}
	function addQueryString(href, options) {
		const params = [];
		const query = href.indexOf("?");
		const present = (query === -1 ? "" : href.slice(query + 1)).split("&").filter((pair) => pair.indexOf("=") > -1).map((pair) => pair.slice(0, pair.indexOf("=")));
		const has = (key) => present.indexOf(key) > -1 || key === "key" && present.indexOf("api_key") > -1;
		Object.keys(options).forEach((key) => {
			let value = options[key];
			if (Array.isArray(value)) value.forEach((item) => params.push(key + "=" + encodeURIComponent(item)));
			else if (typeof value !== "undefined" && !has(key)) {
				if (typeof value === "boolean" && key.charAt(0) !== "_") value = value ? 1 : 0;
				params.push(key + "=" + encodeURIComponent(value));
			}
		});
		return params.length ? href + (href.indexOf("?") > -1 ? "&" : "?") + params.join("&") : href;
	}
	var RESERVED_EMBED_OPTIONS = [
		"url",
		"uri",
		"ids",
		"v",
		"app",
		"key",
		"api_key",
		"cdn",
		"CDN"
	];
	var warnedEmbedOptions = /* @__PURE__ */ new WeakSet();
	function getEmbedOptions(el) {
		const options = {};
		const query = (el.getAttribute("data-iframely-options") || "").trim();
		if (!query) return options;
		let unread = false;
		new URLSearchParams(query.replace(/&amp;/gi, "&")).forEach((value, key) => {
			const name = key.trim();
			if (!/^[\w-]+$/.test(name)) unread = true;
			else if (RESERVED_EMBED_OPTIONS.indexOf(name) === -1) options[name] = value.trim();
		});
		if (unread && !warnedEmbedOptions.has(el)) {
			warnedEmbedOptions.add(el);
			console.warn("Iframely cannot read \"data-iframely-options\": expected options like \"_start=30&theme=dark\" in", el);
		}
		return options;
	}
	var ownTheme = /* @__PURE__ */ new WeakSet();
	function keepOwnTheme(iframe) {
		ownTheme.add(iframe);
	}
	function hasOwnTheme(iframe) {
		return ownTheme.has(iframe);
	}
	function getEndpoint(src, options, config_params) {
		let endpoint = src;
		if (!ABSOLUTE_URL_RE.test(src)) {
			endpoint = (options && options.CDN || iframely.CDN) + endpoint;
			if (options) delete options.CDN;
		}
		if (!ABSOLUTE_URL_RE.test(endpoint)) endpoint = "//" + endpoint;
		if (options) endpoint = addQueryString(endpoint, options);
		if (config_params && config_params.length) {
			const more_options = {};
			Object.keys(iframely.config).forEach((key) => {
				if (containsString(config_params, key)) more_options[key] = iframely.config[key];
			});
			endpoint = addQueryString(endpoint, more_options);
		}
		if (endpoint.startsWith("//") && !/^https?:$/.test(document.location.protocol)) endpoint = "https:" + endpoint;
		return endpoint;
	}
	function scriptSrc(script) {
		return (script.getAttribute("src") || "").replace(/&amp;/gi, "&");
	}
	function findOwnScript() {
		const script = document.currentScript;
		return script && iframely.SCRIPT_RE.test(scriptSrc(script)) ? script : null;
	}
	var SCRIPT_TAGS = "script[src*=\"embed.js\"], script[src*=\"iframely.js\"]";
	function unreadKeyHost() {
		for (const script of document.querySelectorAll(SCRIPT_TAGS)) {
			const src = scriptSrc(script);
			const host = scriptHost(src);
			const query = parseQueryString(src, ["key", "api_key"]);
			if (host && iframely.SCRIPT_RE.test(src) && (query.key || query.api_key)) return host;
		}
		return "";
	}
	function scriptHost(src) {
		const m = src.match(/^(?:https?:)?\/\/([^/]+)\//i);
		return m ? m[1].toLowerCase() : "";
	}
	function scriptSettings(src, skip) {
		const options = parseQueryString(src, iframely.SUPPORTED_QUERY_STRING.concat("cdn", "cancel", "cancel_link", "nonce"));
		if (skip) Object.keys(options).forEach((name) => {
			if (skip(name)) delete options[name];
		});
		if (options.cancel) {
			if (options.cancel === "0" || options.cancel === "false") setCancelLink("url");
			delete options.cancel;
		}
		return options;
	}
	function readScriptSettings(ownScript, cdnConfigured) {
		let ownHost = "";
		if (ownScript) {
			const src = scriptSrc(ownScript);
			const options = scriptSettings(src);
			ownHost = scriptHost(src);
			const m = src.match(iframely.CDN_RE);
			if (m && !options.cdn && !cdnConfigured) iframely.CDN = m[1];
			if (Object.keys(options).length > 0) return options;
		}
		const hosts = knownDomains().concat(ownHost, document.location.host).map((host) => host.toLowerCase());
		const pageHas = alreadySet(cdnConfigured);
		for (const script of document.querySelectorAll(SCRIPT_TAGS)) {
			const src = scriptSrc(script);
			const host = scriptHost(src);
			if (script !== ownScript && iframely.SCRIPT_RE.test(src) && host && hosts.indexOf(host) > -1) {
				const options = scriptSettings(src, pageHas);
				if (Object.keys(options).length > 0) return options;
			}
		}
		return {};
	}
	function alreadySet(cdnSet) {
		const config = iframely.config;
		return (name) => {
			if (name === "cdn") return cdnSet;
			if (name === "key" || name === "api_key") return config.key !== void 0 || config.api_key !== void 0;
			return config[name === "cancel" ? "cancel_link" : name] !== void 0;
		};
	}
	function joinCore() {
		const ownScript = findOwnScript();
		if (!ownScript) return;
		const src = scriptSrc(ownScript);
		const isIframelyDomain = (host) => iframely.DOMAINS.indexOf(host.toLowerCase()) > -1;
		const cdnSet = !!iframely._cdnSet || !isIframelyDomain(normalizeCdn(iframely.CDN));
		const options = scriptSettings(src, alreadySet(cdnSet));
		const m = src.match(iframely.CDN_RE);
		if (m && !options.cdn && !cdnSet && !isIframelyDomain(m[1]) && m[1].toLowerCase() !== document.location.host) options.cdn = m[1];
		if (Object.keys(options).length > 0) {
			iframely.configure(options);
			if (options.theme && iframely.config.theme) iframely.setTheme(iframely.config.theme);
			if (options.key || options.api_key) loadKeylessLinks();
		}
	}
	function loadKeylessLinks() {
		const links = iframely._keylessLinks;
		delete iframely._keylessLinks;
		links?.forEach((link) => {
			if (link.isConnected) iframely.trigger("load", link);
		});
	}
	function requestSizeOfExistingIframes(domains, root = document) {
		root.querySelectorAll(iframeSelector(domains)).forEach((iframe) => {
			const src = iframe.src;
			if (/^(https?:)?\/\/[^/]+\/api\/iframe\?.+/.test(src) || /^(https?:)?\/\/[^/]+\/\w+(\?.*)?$/.test(src)) postMessage({ method: "getSize" }, "*", iframe.contentWindow);
		});
	}
	function findParentByClass(el, className) {
		let parent = el.parentElement;
		while (parent && !parent.classList.contains(className)) parent = parent.parentElement;
		return parent || false;
	}
	function nonTextChildCount(element) {
		let count = 0;
		element.childNodes.forEach((node) => {
			if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE && (node.textContent || "").trim()) count++;
		});
		return count;
	}
	function containsString(list, findValue) {
		return list.some((value) => value === findValue || value instanceof RegExp && value.test(findValue));
	}
	function parseQueryString(url, allowed_query_string) {
		const result = {};
		const query = url.slice(url.indexOf("?") + 1);
		if (query === url || !query) return result;
		query.split("&").forEach((pair) => {
			const eq = pair.indexOf("=");
			const key = eq === -1 ? pair : pair.slice(0, eq);
			const value = eq === -1 ? "" : pair.slice(eq + 1);
			if (!allowed_query_string || containsString(allowed_query_string, key)) result[key] = safeDecode(value);
		});
		return result;
	}
	function safeDecode(value) {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	}
	function createScript() {
		const script = document.createElement("script");
		applyNonce(script);
		return script;
	}

// src/intersection.ts
	var observers = {};
	function getObserver(options) {
		const optionsKey = JSON.stringify(options);
		let record = observers[optionsKey];
		if (!record) {
			const observer = new IntersectionObserver((entries) => {
				entries.forEach((entry) => {
					postMessage({
						method: "intersection",
						entry: { isIntersecting: entry.isIntersecting },
						options
					}, "*", entry.target.contentWindow);
				});
			}, getObserverOptions(options));
			record = observers[optionsKey] = {
				observer,
				targets: /* @__PURE__ */ new Set()
			};
		}
		return record;
	}
	function getObserverOptions(options) {
		const result = {};
		if (options && options.threshold) result.threshold = options.threshold;
		if (options && options.margin) result.rootMargin = options.margin + "px " + options.margin + "px " + options.margin + "px " + options.margin + "px";
		return result;
	}
	function boot$12() {
		iframely.on("init", () => {
			iframely.configure({ intersection: 1 });
		});
		iframely.on("message", (widget, message) => {
			if (message.method === "send-intersections" && widget && widget.iframe) {
				let options = message.options;
				if (!options) options = { margin: 1e3 };
				const entry = getObserver(options);
				entry.observer.observe(widget.iframe);
				entry.targets.add(widget.iframe);
			}
		});
		iframely.on("unload-widget", (widget) => {
			Object.values(observers).forEach((entry) => {
				entry.observer.unobserve(widget.iframe);
				entry.targets.delete(widget.iframe);
			});
		});
		iframely.on("unload", (el) => {
			if (!el) Object.keys(observers).forEach((key) => {
				const entry = observers[key];
				entry.targets.forEach((iframe) => {
					if (!iframe.isConnected) {
						entry.observer.unobserve(iframe);
						entry.targets.delete(iframe);
					}
				});
				if (!entry.targets.size) {
					entry.observer.disconnect();
					delete observers[key];
				}
			});
		});
	}

// src/theme.ts
	function setThemeInIframe(iframe, theme) {
		postMessage({
			method: "setTheme",
			data: theme
		}, "*", iframe.contentWindow);
	}
	function setThemeInAllIframes(parent, theme) {
		const iframes = parent.getElementsByTagName("iframe");
		for (let i = 0; i < iframes.length; i++) if (!hasOwnTheme(iframes[i])) setThemeInIframe(iframes[i], theme);
	}
	function boot$11() {
		iframely.setTheme = (theme, container) => {
			if (theme && iframely.SUPPORTED_THEMES.indexOf(theme) > -1) {
				if (container) {
					if (container.tagName === "IFRAME") setThemeInIframe(container, theme);
					else setThemeInAllIframes(container, theme);
				} else {
					iframely.configure({ theme });
					setThemeInAllIframes(document, theme);
					iframely.trigger("set-theme", theme);
				}
			} else console.warn("Using iframely.setTheme with not supported theme: \"" + theme + "\". Supported themes are: " + iframely.SUPPORTED_THEMES.join(", "));
		};
	}

// src/import.ts
	var looseEvents = iframely;
	var widgetsCache = {};
	var importRoot;
	var documentLoadPending = false;
	function boot$10() {
		iframely.on("load", (el, href) => {
			const root = loadRoot(el, href);
			if (!root) return;
			if (iframely.import) {
				if (root === document && importRoot !== document) documentLoadPending = true;
				return;
			}
			if (iframely.config.import !== false && isImportAble()) {
				const elements = root.querySelectorAll("a[data-iframely-url]:not([data-import-uri])");
				if (elements.length > 1) makeImportAPICall(elements, root);
			}
		});
		looseEvents.on("load", (widget, importOptions) => {
			if (widget && !(widget instanceof Element) && widget.uri && (widget.html || widget.cancel)) {
				const els = widgetsCache[widget.uri];
				if (els) for (let i = 0; i < els.length; i++) loadImportWidget(widget, els[i], importOptions);
				delete widgetsCache[widget.uri];
			}
		});
		iframely.buildImportWidgets = (importOptions) => {
			if (!iframely.import) return;
			iframely.trigger("import-loaded", importOptions);
			importOptions.widgets.forEach((widget) => {
				looseEvents.trigger("load", widget, importOptions);
			});
			importReady();
		};
		iframely.isTouch = () => {
			return "ontouchstart" in window || navigator.maxTouchPoints > 0;
		};
		iframely.on("import-widget-ready", clearWrapperStylesAndClass);
		iframely.on("unload", (el) => {
			if (!el) {
				cancelPendingImport();
				documentLoadPending = false;
				takeQueuedAnchors().forEach(releaseAnchor);
			} else if (importRoot && importRoot !== document && isInside(importRoot, el)) {
				cancelPendingImport();
				const queued = takeQueuedAnchors();
				replayDocumentLoad();
				queued.forEach(releaseAnchor);
			}
		});
		if (!iframely.addEventListener) iframely.addEventListener = (elem, type, eventHandle) => {
			if (!elem) return;
			elem.addEventListener(type, eventHandle, false);
		};
	}
	function cancelPendingImport() {
		const script = iframely.import;
		if (script) {
			script.onerror = null;
			script.remove();
		}
		delete iframely.import;
		importRoot = void 0;
	}
	function isInside(node, ancestor) {
		let current = node;
		while (current) {
			if (current === ancestor) return true;
			current = current.parentNode || current.host || null;
		}
		return false;
	}
	function takeQueuedAnchors() {
		const queued = /* @__PURE__ */ new Set();
		Object.keys(widgetsCache).forEach((key) => {
			widgetsCache[key].forEach((el) => queued.add(el));
			delete widgetsCache[key];
		});
		document.querySelectorAll("a[data-iframely-url][data-import-uri]").forEach((el) => queued.add(el));
		return Array.from(queued).filter((el) => el.hasAttribute("data-import-uri"));
	}
	function releaseAnchor(el) {
		el.removeAttribute("data-import-uri");
	}
	function replayDocumentLoad() {
		if (documentLoadPending) {
			documentLoadPending = false;
			iframely.trigger("load");
		}
	}
	function makeImportAPICall(elements, root) {
		const script = createScript();
		const uris = [];
		const ids = [];
		let import_options = null;
		function pushElement(uri, el) {
			if (!widgetsCache[uri]) widgetsCache[uri] = [];
			widgetsCache[uri].push(el);
		}
		function queueElement(el) {
			const src = el.getAttribute("data-iframely-url");
			const mId = src.match(iframely.ID_RE);
			const id = mId && mId[1];
			const options = parseQueryString(src, iframely.SUPPORTED_QUERY_STRING.concat("url"));
			let url = options.url;
			delete options.url;
			let skipImport = options.import === "0" || options.import === "false" || options.playerjs === "1" || options.playerjs === "true" || Object.keys(getEmbedOptions(el)).length > 0;
			if (!skipImport) {
				const mBase = src.match(iframely.BASE_RE);
				options.CDN = mBase && mBase[0];
				if (!import_options) import_options = options;
				else if (JSON.stringify(options, Object.keys(options).sort()) !== JSON.stringify(import_options, Object.keys(import_options).sort())) skipImport = true;
			}
			if (skipImport) iframely.trigger("load", el);
			else if (id) {
				el.setAttribute("data-import-uri", id);
				if (ids.indexOf(id) === -1) ids.push(id);
				pushElement(id, el);
			} else {
				if (!url) url = el.getAttribute("href");
				if ((import_options.key || import_options.api_key || iframely.config.api_key || iframely.config.key) && url) {
					el.setAttribute("data-import-uri", url);
					if (uris.indexOf(url) === -1) uris.push(url);
					pushElement(url, el);
				} else iframely.trigger("load", el);
			}
		}
		for (let i = 0; i < elements.length; i++) {
			const el = elements[i];
			if (!el.getAttribute("data-import-uri") && el.hasAttribute("data-iframely-url")) queueElement(el);
		}
		if (uris.length > 0 || ids.length > 0) {
			import_options = import_options || {};
			import_options.touch = iframely.isTouch();
			import_options.flash = false;
			import_options.app = 1;
			if (iframely.config.theme) import_options.theme = iframely.config.theme;
			if (uris.length > 0) import_options.uri = uris;
			if (ids.length > 0) import_options.ids = ids.join("&");
			import_options.v = iframely.API_VERSION;
			script.src = getEndpoint("/api/import/v2", import_options, iframely.SUPPORTED_QUERY_STRING);
			script.onerror = () => {
				importReady();
			};
			document.head.appendChild(script);
			iframely.import = script;
			importRoot = root;
		}
	}
	function loadImportWidget(widgetOptions, el, importOptions) {
		const needCancelWidget = widgetOptions.cancel;
		const shadow = widgetOptions.shadow;
		const hasRenderedEvent = widgetOptions.renderEvent;
		const wrapper = getIframeWrapper(el, true);
		if (needCancelWidget) iframely.cancelWidget(getWidget(el) || {
			maxWidthWrapper: el,
			iframe: el,
			url: el.getAttribute("href")
		});
		else {
			const widget = document.createElement("div");
			widget.innerHTML = widgetOptions.html;
			let parent, replacedEl;
			if (wrapper && !hasRenderedEvent) {
				parent = wrapper.aspectWrapper.parentNode;
				replacedEl = wrapper.aspectWrapper;
				wrapper.maxWidthWrapper.removeAttribute("style");
			} else {
				parent = el.parentNode;
				replacedEl = el;
			}
			if (shadow) {
				const shadowContainer = document.createElement("div");
				const shadowRoot = shadowContainer.attachShadow({ mode: "open" });
				shadowRoot.appendChild(widget);
				const shadowWidgetOptions = {
					shadowRoot,
					shadowContainer,
					container: parent,
					context: widgetOptions.context,
					stylesIds: widgetOptions.stylesIds,
					stylesDict: importOptions.commonShadowStyles
				};
				iframely.trigger("import-shadow-widget-before-render", shadowWidgetOptions);
				parent.insertBefore(shadowContainer, replacedEl);
				iframely.trigger("import-shadow-widget-after-render", shadowWidgetOptions);
			} else {
				parent.insertBefore(widget, replacedEl);
				exec_body_scripts(widget);
			}
			parent.removeChild(replacedEl);
			if (hasRenderedEvent) setTimeout(() => {
				clearWrapperStylesAndClass(parent);
			}, iframely.CLEAR_WRAPPER_STYLES_TIMEOUT);
		}
	}
	function importReady() {
		delete iframely.import;
		importRoot = void 0;
		takeQueuedAnchors().forEach((el) => {
			releaseAnchor(el);
			iframely.trigger("load", el);
		});
		replayDocumentLoad();
	}
	function isImportAble() {
		return !!(document.location && (iframely.debug || document.location.protocol === "http:" || document.location.protocol === "https:") && !iframely.config.playerjs && !iframely.config.lazy);
	}
	function clearWrapperStylesAndClass(el) {
		let aspectWrapper = el;
		let parents = 0;
		while (aspectWrapper && !aspectWrapper.classList.contains(iframely.ASPECT_WRAPPER_CLASS)) {
			aspectWrapper = aspectWrapper.parentElement;
			parents++;
			if (parents > 4) aspectWrapper = null;
		}
		const maxWidthWrapper = aspectWrapper && aspectWrapper.parentElement;
		if (maxWidthWrapper && maxWidthWrapper.classList.contains(iframely.MAXWIDTH_WRAPPER_CLASS)) {
			aspectWrapper.removeAttribute("style");
			aspectWrapper.removeAttribute("class");
			maxWidthWrapper.removeAttribute("style");
		}
	}
	function exec_body_scripts(body_el) {
		function nodeName(elem, name) {
			return !!elem.nodeName && elem.nodeName.toUpperCase() === name.toUpperCase();
		}
		function evalScript(elem) {
			const data = elem.text || elem.textContent || elem.innerHTML || "";
			const script = createScript();
			script.type = "text/javascript";
			for (let i = 0; i < elem.attributes.length; i++) {
				const attr = elem.attributes[i];
				script.setAttribute(attr.name, attr.value);
			}
			script.appendChild(document.createTextNode(data));
			body_el.appendChild(script);
		}
		const scripts = [];
		const children_nodes = Array.from(body_el.childNodes);
		for (let i = 0; i < children_nodes.length; i++) {
			const child = children_nodes[i];
			if (nodeName(child, "script") && (!child.type || child.type.toLowerCase() === "text/javascript" || child.type.toLowerCase() === "application/javascript")) {
				scripts.push(child);
				body_el.removeChild(child);
			} else if (child.nodeType === Node.ELEMENT_NODE) exec_body_scripts(child);
		}
		for (let i = 0; i < scripts.length; i++) {
			const script = scripts[i];
			if (script.parentNode) script.parentNode.removeChild(script);
			evalScript(script);
		}
	}

// src/ahref.ts
	function boot$9() {
		iframely.on("load", (container, href) => {
			if (container && container.nodeName && typeof href === "string") {
				const a = document.createElement("a");
				a.setAttribute("href", href);
				container.appendChild(a);
				iframely.trigger("load", a);
			}
		});
		iframely.on("load", (el, href) => {
			const root = loadRoot(el, href);
			if (root && (root !== document || !iframely.import)) {
				const elements = root.querySelectorAll("a[data-iframely-url]:not([data-import-uri])");
				for (let i = 0; i < elements.length; i++) iframely.trigger("load", elements[i]);
			}
		});
		iframely.on("load", (el) => {
			if (isElement(el) && el.nodeName === "A" && (el.getAttribute("data-iframely-url") || el.getAttribute("href")) && !el.hasAttribute("data-import-uri")) unfurl(el);
		});
	}
	var KEY_HELP = "https://github.com/itteco/embedjs#using-embedjs-without-api-calls";
	function unfurl(el) {
		if (!el.getAttribute("data-iframely-url") && !el.getAttribute("href")) return;
		let src;
		const embedOptions = getEmbedOptions(el);
		const dataIframelyUrl = el.getAttribute("data-iframely-url");
		if (dataIframelyUrl && /^((?:https?:)?\/\/[^/]+)\/\w+/i.test(dataIframelyUrl)) src = getEndpoint(dataIframelyUrl, {
			v: iframely.API_VERSION,
			app: 1,
			theme: iframely.config.theme,
			...embedOptions
		});
		else if ((iframely.config.api_key || iframely.config.key) && iframely.CDN) {
			if (!el.getAttribute("href")) {
				console.warn("Iframely cannot build embeds: \"href\" attribute missing in", el);
				return;
			}
			src = getEndpoint("/api/iframe", {
				url: el.getAttribute("href"),
				v: iframely.API_VERSION,
				app: 1,
				theme: iframely.config.theme,
				...embedOptions
			}, iframely.SUPPORTED_QUERY_STRING);
		} else {
			const host = unreadKeyHost();
			console.warn("Iframely cannot build embeds: api key is required as query-string of embed.js" + (host ? `; the copy that runs the page did not read the key of the embed.js tag on ${host}. Load a single copy (omit_script=1) or pre-set the config: ${KEY_HELP}` : ""));
			(iframely._keylessLinks ||= /* @__PURE__ */ new Set()).add(el);
		}
		if (!src) el.removeAttribute("data-iframely-url");
		else {
			const iframe = document.createElement("iframe");
			iframe.setAttribute("allowfullscreen", "");
			iframe.setAttribute("allow", "autoplay *; encrypted-media *; ch-prefers-color-scheme *");
			if (el.hasAttribute("data-img")) iframe.setAttribute("data-img", el.getAttribute("data-img"));
			if (embedOptions.theme !== void 0 && !("theme" in parseQueryString(dataIframelyUrl || "", ["theme"]))) keepOwnTheme(iframe);
			const lazy = parseQueryString(src, ["lazy"]).lazy;
			const isLazy = el.hasAttribute("data-lazy") || el.hasAttribute("data-img") || (lazy ? lazy !== "0" && lazy !== "false" : iframely.config.lazy);
			const text = el.textContent;
			if (text && text !== "") iframe.textContent = text;
			let wrapper = getIframeWrapper(el, true);
			if (wrapper) while (wrapper.aspectWrapper.lastChild) wrapper.aspectWrapper.removeChild(wrapper.aspectWrapper.lastChild);
			else {
				wrapper = addDefaultWrappers(el);
				el.parentNode.removeChild(el);
			}
			wrapper.aspectWrapper.appendChild(iframe);
			if (isLazy) {
				iframe.setAttribute("data-iframely-url", src);
				iframely.trigger("load", iframe);
			} else {
				iframe.setAttribute("src", src);
				iframely.trigger("iframe-ready", iframe);
			}
		}
	}

// src/lazy-img-placeholder.ts
	function boot$8() {
		iframely.on("load", (el) => {
			if (isElement(el) && el.nodeName === "IFRAME" && el.hasAttribute("data-iframely-url") && el.hasAttribute("data-img") && !el.getAttribute("src")) {
				const dataImg = el.getAttribute("data-img");
				el.removeAttribute("data-img");
				el.setAttribute("data-img-created", "");
				const widget = getWidget(el);
				let src = el.getAttribute("data-iframely-url");
				if (widget) {
					addPlaceholderThumbnail(widget, src, dataImg);
					src = addQueryString(src, { img: 1 });
					el.setAttribute("data-iframely-url", src);
					new WaitingWidget(widget);
				}
				iframely.trigger("load", el);
			}
		});
		iframely.on("message", (widget, message) => {
			if (!widget) return;
			let waitingWidget;
			if (message.method === "widgetRendered") {
				hidePlaceholderThumbnail(widget);
				waitingWidget = findWaitingWidget(widget);
				waitingWidget?.deactivate();
			}
			if (message.method === "begin-waiting-widget-render") {
				waitingWidget = findWaitingWidget(widget);
				waitingWidget?.clearLoadingTimeout();
			}
			if (message.method === "end-waiting-widget-render") {
				waitingWidget = findWaitingWidget(widget);
				waitingWidget?.registerLoadingTimeout();
			}
		});
		iframely.on("unload-widget", (widget) => {
			findWaitingWidget(widget)?.deactivate();
		});
	}
	function addPlaceholderThumbnail(widget, href, imageUrl) {
		let thumbHref;
		if (imageUrl && /^(https?:)?\/\//.test(imageUrl)) thumbHref = imageUrl;
		else {
			const query = parseQueryString(href);
			const _params = {};
			for (const param in query) if (param.indexOf("_") === 0) _params[param] = query[param];
			if (query.media) _params.media = query.media;
			if (href.match(/\/api\/iframe/)) thumbHref = getEndpoint(href.match(/^(.+)\/api\/iframe/i)[1] + "/api/thumbnail", Object.assign({
				url: query.url,
				api_key: query.api_key,
				key: query.key
			}, _params));
			else if (href.match(iframely.ID_RE)) thumbHref = getEndpoint(href.replace(/^((?:https?:)?\/\/[^/]+\/(\w+-?\w+))(?:\?.*)?$/, "$1/thumbnail"), _params);
			else return;
		}
		const thumb = document.createElement("div");
		setStyles(thumb, {
			position: "absolute",
			width: "100%",
			height: "100%",
			backgroundImage: "url('" + thumbHref + "')",
			backgroundSize: "cover",
			backgroundPosition: "center"
		});
		const iframelyLoaderDiv = document.createElement("div");
		iframelyLoaderDiv.setAttribute("class", iframely.LOADER_CLASS);
		thumb.appendChild(iframelyLoaderDiv);
		const paddingTop = iframely.getElementComputedStyle(widget.aspectWrapper, "padding-top");
		const paddingBottom = iframely.getElementComputedStyle(widget.aspectWrapper, "padding-bottom");
		const paddingTopMatch = paddingTop && paddingTop.match(/^(\d+)px$/);
		if (paddingTopMatch && parseInt(paddingTopMatch[1]) && paddingBottom) {
			const thumbWrapper = document.createElement("div");
			setStyles(thumbWrapper, {
				top: "-" + paddingTop,
				width: "100%",
				height: 0,
				position: "relative",
				paddingBottom
			});
			thumbWrapper.appendChild(thumb);
			widget.aspectWrapper.appendChild(thumbWrapper);
		} else widget.aspectWrapper.appendChild(thumb);
	}
	function getNthNonTextChildNode(nth, element) {
		let count = 0;
		for (let i = 0; i < element.childNodes.length; i++) {
			const el = element.childNodes[i];
			if (el.nodeType === Node.ELEMENT_NODE) {
				if (nth === count) return el;
				count++;
			}
		}
	}
	function hidePlaceholderThumbnail(widget) {
		const thumb = widget.aspectWrapper && nonTextChildCount(widget.aspectWrapper) > 1 && getNthNonTextChildNode(1, widget.aspectWrapper);
		if (thumb && thumb.nodeName === "DIV") widget.aspectWrapper.removeChild(thumb);
	}
	var waitingWidgets = [];
	function findWaitingWidgetIdx(widget) {
		let i = 0;
		while (i < waitingWidgets.length && waitingWidgets[i].widget.iframe !== widget.iframe) i++;
		if (i < waitingWidgets.length && waitingWidgets[i].widget.iframe === widget.iframe) return i;
	}
	function findWaitingWidget(widget) {
		const idx = findWaitingWidgetIdx(widget);
		if (idx || idx === 0) return waitingWidgets[idx];
	}
	function removeWaitingWidget(widget) {
		const idx = findWaitingWidgetIdx(widget);
		if (idx || idx === 0) waitingWidgets.splice(idx, 1);
	}
	var WaitingWidget = class {
		widget;
		loadCount = 0;
		timeoutId = null;
		constructor(widget) {
			this.widget = widget;
			iframely.addEventListener(widget.iframe, "load", () => {
				this.iframeOnLoad();
			});
			this.registerLoadingTimeout();
			waitingWidgets.push(this);
		}
		iframeOnLoad() {
			this.loadCount++;
			if (this.loadCount !== 2) return;
			this.deactivate();
			setTimeout(() => {
				hidePlaceholderThumbnail(this.widget);
			}, iframely.LAZY_IFRAME_FADE_TIMEOUT);
		}
		deactivate() {
			this.clearLoadingTimeout();
			removeWaitingWidget(this.widget);
		}
		clearLoadingTimeout() {
			if (this.timeoutId) clearTimeout(this.timeoutId);
			this.timeoutId = null;
		}
		registerLoadingTimeout() {
			if (this.timeoutId) return;
			this.timeoutId = setTimeout(() => {
				this.iframeOnLoad();
			}, iframely.LAZY_IFRAME_SHOW_TIMEOUT);
		}
	};

// src/lazy-iframe.ts
	function boot$7() {
		iframely.on("load", (el, href) => {
			const root = loadRoot(el, href);
			if (root) {
				const elements = root.querySelectorAll("iframe[data-iframely-url]");
				for (let i = 0; i < elements.length; i++) iframely.trigger("load", elements[i]);
			}
		});
		iframely.on("load", (el) => {
			if (isElement(el) && el.nodeName === "IFRAME" && el.hasAttribute("data-iframely-url") && !el.hasAttribute("data-img") && !el.getAttribute("src")) loadLazyIframe(el);
		});
	}
	function loadLazyIframe(el) {
		const widget = getWidget(el);
		let src = el.getAttribute("data-iframely-url");
		const dataImg = el.hasAttribute("data-img-created") || el.hasAttribute("data-img");
		const nativeLazyLoad = !dataImg && iframely.SUPPORT_IFRAME_LOADING_ATTR;
		if (widget && src) {
			const options = {
				v: iframely.API_VERSION,
				app: 1,
				theme: iframely.config.theme
			};
			if (!nativeLazyLoad && iframely.config.intersection) options.lazy = 1;
			src = getEndpoint(src, options);
		}
		if (nativeLazyLoad) el.setAttribute("loading", "lazy");
		if (dataImg && iframely.SUPPORT_IFRAME_LOADING_ATTR) el.setAttribute("loading", "edge");
		el.setAttribute("src", src || "");
		el.removeAttribute("data-iframely-url");
		iframely.trigger("iframe-ready", el);
	}

// src/widget-cancel.ts
	function boot$6() {
		iframely.on("message", (widget, message) => {
			if (message.method === "cancelWidget") iframely.cancelWidget(widget);
		});
		iframely.cancelWidget = (widget) => {
			if (!widget) {
				console.warn("iframely.cancelWidget called without widget param");
				return;
			}
			let parentNode = widget.maxWidthWrapper && widget.maxWidthWrapper.parentNode;
			let naNode = widget.maxWidthWrapper;
			if (iframely.config && iframely.config.parent) {
				const parentElement = findParentByClass(widget.maxWidthWrapper, String(iframely.config.parent));
				if (parentElement) {
					parentNode = parentElement.parentNode;
					naNode = parentElement;
				}
			}
			if (widget.url) {
				const text = widget.iframe && widget.iframe.textContent;
				iframely.triggerAsync("cancel", widget.url, parentNode, text, naNode.nextSibling);
			}
			iframely.trigger("unload-widget", widget);
			naNode.remove();
		};
		iframely.on("cancel", (url, parentNode, text, nextSibling) => {
			if (iframely.config.cancel_link === false) return;
			if (iframely.RECOVER_HREFS_ON_CANCEL && !text) text = url;
			if (url && parentNode && text && text !== "") {
				const a = document.createElement("a");
				a.setAttribute("href", url);
				a.setAttribute("target", "_blank");
				a.setAttribute("rel", "noopener");
				a.textContent = text;
				if (nextSibling) parentNode.insertBefore(a, nextSibling);
				else parentNode.appendChild(a);
			}
		});
	}

// src/widget-resize.ts
	var resetWrapperBorderStyles = {
		border: "",
		"border-radius": "",
		"box-shadow": "",
		overflow: ""
	};
	var resetIframeBorderStyles = {
		border: "0",
		"border-radius": "",
		"box-shadow": "",
		overflow: ""
	};
	function boot$5() {
		iframely.on("message", (widget, message) => {
			if (message.method === "setIframelyWidgetSize" || message.method === "resize" || message.method === "setIframelyEmbedData" || message.type === "embed-size" || message.context === "iframe.resize") {
				let frame_styles = null;
				if (message.data && message.data.media && message.data.media.frame_style) {
					message.data.media.frame_style.split(";").forEach((str) => {
						if (str.trim() !== "" && str.indexOf(":") > -1) {
							const props = str.split(":");
							if (props.length === 2) {
								frame_styles = frame_styles || {};
								frame_styles[props[0].trim()] = props[1].trim();
							}
						}
					});
					widgetDecorate(widget, frame_styles);
				} else if (message.method === "setIframelyEmbedData") widgetDecorate(widget, null);
				let media = message.data && message.data.media;
				if (!media && message.height) media = {
					height: message.height,
					"max-width": "keep"
				};
				widgetResize(widget, media);
			}
		});
	}
	function widgetDecorate(widget, styles) {
		if (styles && widget && widget.iframe) {
			if (styles["border-radius"]) {
				styles.overflow = "hidden";
				setStyles(widget.aspectWrapper, styles);
			} else setStyles(widget.iframe, styles);
		} else if (!styles && widget && widget.iframe) {
			setStyles(widget.aspectWrapper, resetWrapperBorderStyles);
			setStyles(widget.iframe, resetIframeBorderStyles);
		}
	}
	function getTotalBorderWidth(widget) {
		const frameStylesBorder = widget.iframe && widget.iframe.style.border || widget.aspectWrapper && widget.aspectWrapper.style.border;
		const borderMatch = frameStylesBorder && frameStylesBorder.match(/(\d+)px/);
		if (borderMatch) return parseInt(borderMatch[1]) * 2;
		return 0;
	}
	function widgetResize(widget, media) {
		if (media && Object.keys(media).length > 0 && widget) {
			const borderWidth = getTotalBorderWidth(widget);
			const oldIframeHeight = window.getComputedStyle(widget.iframe).getPropertyValue("height");
			let maxWidth = media["max-width"];
			if (typeof maxWidth === "number") maxWidth += borderWidth;
			setStyles(widget.maxWidthWrapper, {
				"max-width": maxWidth,
				"min-width": media["min-width"] && media["min-width"] + borderWidth,
				width: media.width && media.width + borderWidth
			});
			if (media.scrolling && widget.iframe) widget.iframe.setAttribute("scrolling", media.scrolling);
			const aspectRatio = media["aspect-ratio"];
			if (aspectRatio || media.height) setStyles(widget.aspectWrapper, {
				paddingBottom: aspectRatio ? Math.round(1e5 / aspectRatio) / 1e3 + "%" : 0,
				paddingTop: aspectRatio && media["padding-bottom"],
				height: aspectRatio ? 0 : media.height && media.height + borderWidth
			});
			const currentHeight = window.getComputedStyle(widget.iframe).getPropertyValue("height");
			if (oldIframeHeight && oldIframeHeight !== currentHeight) {
				iframely.triggerAsync("height-changed", widget.iframe, oldIframeHeight, currentHeight);
				iframely.triggerAsync("heightChanged", widget.iframe, oldIframeHeight, currentHeight);
			}
			iframely.trigger("iframe-sized", widget.iframe, media);
		}
	}

// src/posts.ts
	var POSTS = {
		"https://platform.twitter.com": (data) => {
			const said = data["twttr.embed"];
			return {
				height: said?.method === "twttr.private.resize" && said.params?.[0]?.height,
				gone: said?.method === "twttr.private.no_results"
			};
		},
		"https://embed.bsky.app": (data) => ({ height: data.height })
	};
	function boot$4() {
		window.addEventListener("message", (e) => {
			const read = Object.hasOwn(POSTS, e.origin) ? POSTS[e.origin] : void 0;
			if (!read || !e.data || typeof e.data !== "object") return;
			const { height, gone } = read(e.data);
			const sized = typeof height === "number" && Number.isFinite(height) && height > 0;
			if (!sized && !gone) return;
			const iframe = iframely.findIframe({
				contentWindow: e.source,
				domains: [new URL(e.origin).host]
			});
			const widget = iframe && getWidget(iframe);
			if (!widget) return;
			if (sized) {
				iframely.trigger("message", widget, {
					method: "resize",
					height: Math.ceil(height)
				});
				return;
			}
			const { id } = parseQueryString(iframe.getAttribute("src") ?? "");
			if (id) widget.url = "https://x.com/i/web/status/" + id;
			iframely.trigger("message", widget, { method: "cancelWidget" });
		});
	}

// src/widget-click.ts
	function boot$3() {
		iframely.on("message", (widget, message) => {
			if (message.method === "open-href" || message.method === "click") iframely.trigger(message.method, message.href);
		});
		if (!iframely.openHref) iframely.openHref = (href) => {
			if (href.indexOf(window.location.origin) === 0) window.location.href = href;
			else window.open(href, "_blank", "noopener");
		};
		iframely.on("open-href", (href) => {
			iframely.triggerAsync("click", href);
			iframely.openHref(href);
		});
	}

// src/widget-options.ts
	function boot$2() {
		iframely.on("message", (widget, message) => {
			if (message.method === "setIframelyEmbedOptions") iframely.trigger("options", widget, message.data);
		});
	}

// src/deprecated.ts
	function boot$1() {
		iframely.widgets = iframely.widgets || {};
		iframely.widgets.load = iframely.load;
		iframely.extendOptions = iframely.configure;
		if (!iframely.events) {
			iframely.events = {};
			iframely.events.on = iframely.on;
			iframely.events.trigger = iframely.trigger;
		}
	}

// src/boot-core.ts
	function bootCore() {
		if (typeof window === "undefined") return false;
		if (iframely._loaded) {
			if (!checkCore()) joinCore();
			return false;
		}
		iframely._loaded = true;
		boot$16();
		boot$15();
		boot$13();
		boot$14();
		boot$12();
		boot$11();
		boot$10();
		boot$9();
		boot$8();
		boot$7();
		boot$6();
		boot$5();
		boot$4();
		boot$3();
		boot$2();
		boot$1();
		iframely.trigger("init");
		return true;
	}
	var SINGLE_COPY = "https://github.com/itteco/embedjs#omit-cloud-embedjs-from-api-responses";
	var warned = false;
	function checkCore() {
		const missing = CORE_API.filter((name) => typeof iframely[name] !== "function");
		const theirs = iframely.LIB_VERSION;
		const known = typeof theirs === "string";
		const otherMajor = known && major(theirs) !== major("2.1.0-next.1");
		const foreign = missing.length > 0 || otherMajor;
		const older = known && minor(theirs) < minor("2.1.0-next.1");
		if ((foreign || older) && !warned) {
			warned = true;
			const problem = missing.length ? "that copy lacks " + missing.join("(), ") + "()" : otherMajor ? "that copy is a different major version" : "the page runs without what later releases added";
			console.warn(`[iframely] embed.js ${LIB_VERSION} found window.iframely already initialised by embed.js ${known ? theirs : "1.x"} and did not start; ${problem}. Load a single copy (omit_script=1): ${SINGLE_COPY}`);
		}
		return foreign;
	}
	function major(version) {
		return version.split(".")[0];
	}
	function minor(version) {
		return Number(version.split(".")[1]);
	}

// src/options/form-generator.ts
	var _RE = /^_./;
	var translate = (label, translator) => {
		return translator && typeof translator === "function" && label ? translator(label) || label : label;
	};
	function getFormElements(options, translator) {
		if (!options) return [];
		options = Object.assign({}, options);
		delete options.query;
		const items = [];
		const keys = Object.keys(options);
		let checkboxCount = 0;
		keys.forEach((key) => {
			const context = {};
			let getQuery;
			const option = options[key];
			option.key = key;
			let forceCheckboxForSingleKeyValue = false;
			const valuesKeys = option.values ? Object.keys(option.values) : void 0;
			let singleKey, singleLabel;
			if (valuesKeys && valuesKeys.length === 1) {
				forceCheckboxForSingleKeyValue = true;
				singleKey = valuesKeys[0];
				singleLabel = option.values[singleKey];
			}
			context.label = translate(singleLabel || option.label, translator);
			context.key = option.key;
			if (forceCheckboxForSingleKeyValue || typeof option.value === "boolean") {
				if (forceCheckboxForSingleKeyValue) context.checked = singleKey === option.value || !singleKey && !option.value;
				else context.checked = option.value;
				checkboxCount++;
				items.push({
					type: "checkbox",
					context,
					order: _RE.test(key) ? 0 : 1,
					getQuery: (checked) => {
						let value;
						if (forceCheckboxForSingleKeyValue) value = checked ? singleKey : "";
						else value = checked;
						const result = {};
						if (forceCheckboxForSingleKeyValue) {
							if (value === "") {} else result[option.key] = value;
						} else result[option.key] = checked;
						return result;
					}
				});
			} else if ((typeof option.value === "number" || typeof option.value === "string") && !option.values) {
				const useSlider = option.range && typeof option.range.min === "number" && typeof option.range.max === "number";
				const useNumber = typeof option.value === "number";
				context.value = option.value;
				getQuery = (inputValue) => {
					const result = {};
					if (inputValue === "") {} else result[option.key] = inputValue;
					return result;
				};
				if (useSlider) {
					const numeric = Number(option.value);
					context.value = Number.isFinite(numeric) ? numeric : option.range.min;
					context.min = option.range.min;
					context.max = option.range.max;
					items.push({
						type: "range",
						context,
						order: 9,
						getQuery
					});
				} else {
					context.placeholder = translate(option.placeholder || "", translator);
					context.inputType = useNumber ? "number" : "text";
					items.push({
						type: "text",
						context,
						order: /start/i.test(key) ? 7 : 8,
						getQuery
					});
				}
			} else if (option.values) {
				context.value = option.value + "";
				getQuery = (inputValue) => {
					const result = {};
					if (inputValue === "") {} else result[option.key] = inputValue;
					return result;
				};
				if (Object.keys(option.values).length <= 3) {
					if (option.label) context.label = translate(option.label, translator);
					else context.label = false;
					let i = 0;
					let hasLongLabel = false;
					const values = Object.values(option.values);
					while (i < values.length && !hasLongLabel) {
						hasLongLabel = values[i].length > 8;
						i++;
					}
					context.inline = !hasLongLabel;
					context.items = [];
					Object.keys(option.values).forEach((key, idx2) => {
						context.items.push({
							id: context.key + "-" + idx2,
							value: key,
							label: translate(option.values[key], translator),
							checked: context.value === key
						});
					});
					items.push({
						type: "radio",
						context,
						order: hasLongLabel ? -3 : !/theme/.test(key) ? -2 : -1,
						getQuery
					});
				} else {
					context.items = [];
					Object.keys(option.values).forEach((key) => {
						context.items.push({
							value: key,
							label: translate(option.values[key], translator),
							checked: context.value === key
						});
					});
					items.push({
						type: "select",
						context,
						order: 5,
						getQuery
					});
				}
			}
		});
		items.sort((a, b) => a.order - b.order);
		items.forEach((item) => {
			delete item.order;
		});
		if (checkboxCount > 0) {
			const groupedItems = [];
			let subItems;
			items.forEach((item, idx) => {
				if (item.type === "checkbox") {
					const newCheckboxGroup = checkboxCount > 2 && idx > 0 && !_RE.test(item.context.key) && items[idx - 1].type === "checkbox" && _RE.test(items[idx - 1].context.key);
					if (!subItems || newCheckboxGroup) {
						subItems = [];
						groupedItems.push({
							type: "group",
							context: { elements: subItems }
						});
					}
					subItems.push(item);
				} else groupedItems.push(item);
			});
			return groupedItems;
		} else return items;
	}

// src/options/form-builder.ts
	var UIelements = {
		checkbox: { getValue: (inputs) => {
			return inputs[0].checked;
		} },
		text: {
			getValue: (inputs) => {
				const input = inputs[0];
				let value = input.value;
				if (input.type === "number") {
					value = parseInt(value);
					if (isNaN(value)) value = "";
				}
				return value;
			},
			customEvents: (inputs, submitOptionsCb) => {
				const input = inputs[0];
				iframely.addEventListener(input, "click", () => {
					input.select();
				});
				iframely.addEventListener(input, "blur", submitOptionsCb);
				iframely.addEventListener(input, "keyup", (e) => {
					if (e.key === "Enter") submitOptionsCb();
				});
			}
		},
		radio: { getValue: (inputs) => {
			let selectedInput;
			Array.prototype.forEach.call(inputs, (input) => {
				if (input.checked) selectedInput = input;
			});
			return selectedInput ? selectedInput.value : void 0;
		} }
	};
	var defaultQueryById = {};
	function formBuilder(params) {
		const options = params.options;
		const formContainer = params.formContainer;
		if (!formContainer) {
			console.warn("No formContainer in form-builder options", params);
			return;
		}
		if (!options) {
			formContainer.innerHTML = "";
			return;
		}
		const elements = getFormElements(options, params.translator);
		const id = params.id;
		const renderer = params.renderer;
		const defaultQuery = defaultQueryById[id] = defaultQueryById[id] || {};
		Object.keys(options).forEach((key) => {
			if (!options.query || options.query.indexOf(key) === -1) defaultQuery[key] = options[key].value;
		});
		function getQueryFromForm() {
			const query = {};
			const getOptionsFromElements = (elements) => {
				elements.forEach((element) => {
					if (element.context && element.context.elements) getOptionsFromElements(element.context.elements);
					else if (element.inputs) {
						const elementUI = UIelements[element.type];
						let inputValue;
						if (elementUI && elementUI.getValue) inputValue = elementUI.getValue(element.inputs);
						else inputValue = element.inputs[0].value;
						Object.assign(query, element.getQuery(inputValue));
					}
				});
			};
			getOptionsFromElements(elements);
			return query;
		}
		function getAndSubmitOptions() {
			const query = getQueryFromForm();
			Object.keys(defaultQuery).forEach((key) => {
				if (defaultQuery[key] === query[key] || query[key] === void 0) delete query[key];
			});
			iframely.trigger("options-changed", id, formContainer, query);
		}
		const renderElements = (elements) => {
			let html = "";
			elements.forEach((element) => {
				if (element.context && element.context.elements) element.context.elementsHtml = renderElements(element.context.elements);
				else if (element.context) {
					element.context.id = id + "-" + element.context.key;
					element.context.items?.forEach((item) => {
						item.id = id + "-" + item.id;
					});
				}
				html += renderer(element.type, element.context || {});
			});
			return html;
		};
		formContainer.innerHTML = renderElements(elements);
		const bindElements = (elements) => {
			elements.forEach((element) => {
				if (element.context && element.context.elements) bindElements(element.context.elements);
				else {
					const elementUI = UIelements[element.type];
					if (element.context) {
						const inputs = formContainer.querySelectorAll("[name=\"" + String(element.context.key).replace(/["\\]/g, "\\$&") + "\"]");
						element.inputs = inputs;
						if (inputs.length > 0) {
							if (elementUI && elementUI.customEvents) elementUI.customEvents(inputs, getAndSubmitOptions);
							else inputs.forEach((input) => {
								iframely.addEventListener(input, "change", getAndSubmitOptions);
							});
						} else console.warn("No inputs found for option", element.context.key);
					}
				}
			});
		};
		bindElements(elements);
	}

// src/options/renderer.ts
	var ESCAPE_MAP = {
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		"\"": "&quot;",
		"'": "&#39;"
	};
	var esc = (value) => value == null ? "" : String(value).replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
	var domId = (ctx) => esc(ctx.id ?? ctx.key);
	var templates = {
		checkbox: (ctx) => `
        <div class="iframely-option-check iframely-option-checkbox">
            <input type="checkbox" class="iframely-option-check__input" id="${domId(ctx)}" name="${esc(ctx.key)}"${ctx.checked ? " checked=\"checked\"" : ""}>
            <label class="iframely-option-check__label" for="${domId(ctx)}">${esc(ctx.label)}</label>
        </div>`,
		group: (ctx) => `
        <div class="iframely-option">
            <div class="iframely-option__group">${ctx.elementsHtml ?? ""}</div>
        </div>`,
		radio: (ctx) => `
        <div class="iframely-option">
            ${ctx.label ? `<label class="iframely-option__label">${esc(ctx.label)}:</label>` : ""}
            <div class="iframely-option__group${ctx.inline ? " iframely-option__group-inline" : ""}">
                ${(ctx.items || []).map((item) => `
                <div class="iframely-option-check iframely-option-radio">
                    <input type="radio" class="iframely-option-check__input" id="${esc(item.id)}" name="${esc(ctx.key)}" value="${esc(item.value)}"${item.checked ? " checked=\"checked\"" : ""}>
                    <label class="iframely-option-check__label" for="${esc(item.id)}">${esc(item.label)}</label>
                </div>`).join("")}
            </div>
        </div>`,
		range: (ctx) => `
        <div class="iframely-option">
            <label class="iframely-option__label" for="${domId(ctx)}">${esc(ctx.label)}:</label>
            <div class="iframely-option__group">
                <input type="range" class="iframely-option__range" id="${domId(ctx)}" name="${esc(ctx.key)}" min="${esc(ctx.min)}" max="${esc(ctx.max)}" step="1" value="${esc(ctx.value)}" style="--min: ${esc(ctx.min)}; --max: ${esc(ctx.max)}; --val: ${esc(ctx.value)};">
            </div>
        </div>`,
		select: (ctx) => `
        <div class="iframely-option">
            <label class="iframely-option__label" for="${domId(ctx)}">${esc(ctx.label)}:</label>
            <div class="iframely-option__group">
                <select class="iframely-option__input iframely-option__select" id="${domId(ctx)}" name="${esc(ctx.key)}">
                    ${(ctx.items || []).map((item) => `<option value="${esc(item.value)}"${item.checked ? " selected" : ""}>${esc(item.label)}</option>`).join("")}
                </select>
            </div>
        </div>`,
		text: (ctx) => `
        <div class="iframely-option">
            <label class="iframely-option__label" for="${domId(ctx)}">${esc(ctx.label)}:</label>
            <div class="iframely-option__group">
                <input type="${esc(ctx.inputType)}" class="iframely-option__input iframely-option__text" id="${domId(ctx)}" name="${esc(ctx.key)}" placeholder="${esc(ctx.placeholder)}" value="${esc(ctx.value)}">
            </div>
        </div>`
	};
	var render = (type, context) => templates[type](context);

// src/options/index.ts
	function boot() {
		iframely.buildOptionsForm = (id, formContainer, options, translator) => {
			if (typeof iframely.trigger !== "function" || typeof iframely.addEventListener !== "function") {
				console.warn("iframely.buildOptionsForm requires embed.js (or embed-options.js) to be loaded");
				return;
			}
			formBuilder({
				id,
				formContainer,
				options,
				renderer: render,
				translator
			});
		};
	}

// src/index-options.ts
	if (typeof window !== "undefined") boot();
	bootCore();

})();