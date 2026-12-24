import iframely from './iframely.js';
import * as utils from './utils.js';

export function boot(): void {
	iframely.on('load', (container?: Element | DocumentFragment, href?: string) => {
		if (container && container.nodeName && typeof href === 'string') {
			const a = document.createElement('a');
			a.setAttribute('href', href);
			container.appendChild(a);
			iframely.trigger('load', a);
		}
	});

	iframely.on('load', (el?: Element | DocumentFragment, href?: string) => {
		// load() scans the document, load(container) just the container. While
		// an import is pending, a document load leaves the anchors to it (the
		// import loader runs first, and replays the load after a container's
		// import); a container load still unfurls anchors the import did not
		// take, which carry no data-import-uri.
		const root = utils.loadRoot(el, href);
		if (root && (root !== document || !iframely.import)) {
			const elements = root.querySelectorAll('a[data-iframely-url]:not([data-import-uri])');
			for (let i = 0; i < elements.length; i++) {
				iframely.trigger('load', elements[i]);
			}
		}
	});

	iframely.on('load', (el?: Element | DocumentFragment) => {
		if (
			utils.isElement(el) &&
			el.nodeName === 'A' &&
			(el.getAttribute('data-iframely-url') || el.getAttribute('href')) &&
			!el.hasAttribute('data-import-uri')
		) {
			unfurl(el as HTMLAnchorElement);
		}
	});
}

// Where the warning about a key that was not read sends the reader: the
// section says where the script takes its settings from on a page with two
// copies.
const KEY_HELP = 'https://github.com/itteco/embedjs#using-embedjs-without-api-calls';

function unfurl(el: HTMLAnchorElement): void {
	if (!el.getAttribute('data-iframely-url') && !el.getAttribute('href')) {
		return; // isn't valid
	}
	let src;

	// The embed's own options (data-iframely-options) follow the library's
	// parameters. One of them replaces the same setting of the page: `theme`
	// here, and any other in getEndpoint, which skips a config key the
	// address already has.
	const embedOptions = utils.getEmbedOptions(el);

	const dataIframelyUrl = el.getAttribute('data-iframely-url');
	if (dataIframelyUrl && /^((?:https?:)?\/\/[^/]+)\/\w+/i.test(dataIframelyUrl)) {
		src = utils.getEndpoint(dataIframelyUrl, {
			v: iframely.API_VERSION,
			app: 1,
			theme: iframely.config.theme,
			...embedOptions
		});
	} else if ((iframely.config.api_key || iframely.config.key) && iframely.CDN) {
		if (!el.getAttribute('href')) {
			console.warn('Iframely cannot build embeds: "href" attribute missing in', el);
			return;
		}

		src = utils.getEndpoint(
			'/api/iframe',
			{
				url: el.getAttribute('href'),
				v: iframely.API_VERSION,
				app: 1,
				theme: iframely.config.theme,
				...embedOptions
			},
			iframely.SUPPORTED_QUERY_STRING
		);
	} else {
		// A tag on the page may have the key, on a copy that has not run yet.
		const host = utils.unreadKeyHost();
		console.warn(
			'Iframely cannot build embeds: api key is required as query-string of embed.js' +
				(host
					? `; the copy that runs the page did not read the key of the embed.js tag on ${host}. ` +
						`Load a single copy (omit_script=1) or pre-set the config: ${KEY_HELP}`
					: '')
		);
		// That copy builds the link when it brings the key (see joinCore).
		(iframely._keylessLinks ||= new Set()).add(el);
	}

	if (!src) {
		el.removeAttribute('data-iframely-url');
	} else {
		const iframe = document.createElement('iframe');

		iframe.setAttribute('allowfullscreen', '');
		iframe.setAttribute('allow', 'autoplay *; encrypted-media *; ch-prefers-color-scheme *');

		if (el.hasAttribute('data-img')) {
			iframe.setAttribute('data-img', el.getAttribute('data-img')!);
		}

		// A theme from the link's options is the embed's own for as long as the
		// iframe lives: setTheme() for the page does not replace it. A theme in
		// a full data-iframely-url is not, and the options do not replace that one.
		if (
			embedOptions.theme !== undefined &&
			!('theme' in utils.parseQueryString(dataIframelyUrl || '', ['theme']))
		) {
			utils.keepOwnTheme(iframe);
		}

		// `lazy` in the address is the embed's own: it comes from the options
		// of the link or from its data-iframely-url, ahead of the page's
		// setting, and can turn lazy loading on or off for this embed. An
		// address without it follows the page.
		const lazy = utils.parseQueryString(src, ['lazy']).lazy;
		const isLazy =
			el.hasAttribute('data-lazy') ||
			el.hasAttribute('data-img') ||
			(lazy ? lazy !== '0' && lazy !== 'false' : iframely.config.lazy);

		// support restoring failed links by its text
		const text = el.textContent;

		if (text && text !== '') {
			iframe.textContent = text;
		}

		let wrapper = utils.getIframeWrapper(el, true);

		if (wrapper) {
			// Delete all in aspect wrapper.
			while (wrapper.aspectWrapper.lastChild) {
				wrapper.aspectWrapper.removeChild(wrapper.aspectWrapper.lastChild);
			}
		} else {
			wrapper = utils.addDefaultWrappers(el);

			el.parentNode!.removeChild(el);
		}

		wrapper.aspectWrapper.appendChild(iframe);

		if (isLazy) {
			// send to lazy iframe flow
			iframe.setAttribute('data-iframely-url', src);
			iframely.trigger('load', iframe);
		} else {
			iframe.setAttribute('src', src);
			iframely.trigger('iframe-ready', iframe);
		}
	}
}
