import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import iframely from '../../src/iframely';
import { boot as bootConst } from '../../src/const';
import { boot as bootEvents } from '../../src/events';
import { boot as bootUtils } from '../../src/utils';
import { boot as bootImport } from '../../src/import';
import { boot as bootAhref } from '../../src/ahref';
import { boot as bootLazyIframe } from '../../src/lazy-iframe';
import { boot as bootTheme } from '../../src/theme';

// data-iframely-options on a link: the URL options of that one embed.
beforeAll(() => {
	bootConst();
	bootEvents();
	bootUtils();
	bootImport();
	bootAhref();
	bootLazyIframe();
	bootTheme();
});

beforeEach(() => {
	iframely.config = { key: 'k' };
	document.body.innerHTML = '';
	// Drops a pending import of the previous test.
	iframely.unload();
});

const URL = 'https://x.example/1';
const ENCODED = 'https%3A%2F%2Fx.example%2F1';

function anchor(options?: unknown, iframelyUrl = '', url = URL): HTMLAnchorElement {
	const wrapper = document.createElement('div');
	wrapper.innerHTML =
		'<div class="iframely-embed"><div class="iframely-responsive"><a></a></div></div>';
	const a = wrapper.querySelector('a')!;
	a.setAttribute('href', url);
	a.setAttribute('data-iframely-url', iframelyUrl);
	if (options !== undefined) {
		a.setAttribute(
			'data-iframely-options',
			typeof options === 'string' ? options : JSON.stringify(options)
		);
	}
	document.body.appendChild(wrapper);
	return a;
}

// Unfurls one link and returns the address of its iframe.
function unfurl(a: HTMLAnchorElement): string {
	const container = a.closest('.iframely-embed')!;
	iframely.load(a);
	const iframe = container.querySelector('iframe')!;
	return iframe.getAttribute('src') || iframe.getAttribute('data-iframely-url') || '';
}

describe('data-iframely-options', () => {
	it('adds the options of the embed to its iframe address', () => {
		const src = unfurl(anchor({ _start: 30, _cc: true, card: true, media: '0' }));
		// A boolean stays true or false for a `_` option and becomes 1 or 0 for any other,
		// like the options of the page.
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&_start=30&_cc=true&card=1&media=0&key=k'
		);
	});

	it('leaves a link without the attribute, or with an empty object, as it was', () => {
		const plain = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&key=k';
		expect(unfurl(anchor())).toBe(plain);
		expect(unfurl(anchor({}))).toBe(plain);
		expect(unfurl(anchor(''))).toBe(plain);
	});

	it('applies to that embed only', () => {
		const first = anchor({ _start: 30 });
		const second = anchor();
		expect(unfurl(first)).toContain('&_start=30');
		expect(unfurl(second)).not.toContain('_start');
	});

	it('lets an option of the embed replace the same setting of the page', () => {
		iframely.config = {
			key: 'k',
			theme: 'light',
			_showcaption: true,
			media: 1,
			language: 'de'
		};
		const src = unfurl(anchor({ theme: 'dark', _showcaption: false, media: '0' }));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&theme=dark&_showcaption=false&media=0&key=k&language=de'
		);
	});

	// Builds the embed of a link and returns its iframe with a spy on the messages sent to it.
	function built(a: HTMLAnchorElement) {
		const container = a.closest('.iframely-embed')!;
		iframely.load(a);
		const iframe = container.querySelector('iframe')!;
		return { iframe, posted: vi.spyOn(iframe.contentWindow!, 'postMessage') };
	}

	it('keeps its own theme when the theme of the page or of a container is set', () => {
		const own = built(anchor({ theme: 'dark' }));
		const plain = built(anchor());

		iframely.setTheme('light');
		iframely.setTheme('light', document.body);
		expect(plain.posted).toHaveBeenCalledTimes(2);
		expect(own.posted).not.toHaveBeenCalled();

		// The next embeds follow the page. The one with a theme changes only when
		// its own iframe is given.
		expect(unfurl(anchor())).toContain('&theme=light');
		iframely.setTheme('light', own.iframe);
		expect(JSON.parse(own.posted.mock.calls[0][0] as string)).toMatchObject({
			method: 'setTheme',
			data: 'light'
		});
	});

	it('follows the theme of the page with a theme in a full data-iframely-url', () => {
		const full = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own&theme=dark';
		const fromAddress = built(anchor(undefined, full));
		const both = built(anchor({ theme: 'auto' }, full));

		iframely.setTheme('light');
		expect(fromAddress.posted).toHaveBeenCalledTimes(1);
		expect(both.posted).toHaveBeenCalledTimes(1);
	});

	it('keeps a setting of the page whose name ends an option of the embed', () => {
		iframely.config = { key: 'k', autoplay: 1 };
		const src = unfurl(anchor({ _hotkey: 1, _autoplay: true }));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&_hotkey=1&_autoplay=true&key=k&autoplay=1'
		);
	});

	// The lazy loader is handed the iframe through a `load` event; an embed that is not
	// lazy gets its address at once and no such event. Returns the addresses of the links
	// built and how many of them went to the lazy loader.
	function unfurlCountingLazy(...anchors: HTMLAnchorElement[]): { src: string[]; lazy: number } {
		let lazy = 0;
		const stop = iframely.on('load', (target) => {
			if (target instanceof HTMLIFrameElement) {
				lazy++;
			}
		});
		const src = anchors.map(unfurl);
		stop();
		return { src, lazy };
	}

	it('sends the embed to the lazy loader with "lazy": 1', () => {
		expect(unfurlCountingLazy(anchor()).lazy).toBe(0);
		const built = unfurlCountingLazy(anchor({ lazy: 1 }));
		expect(built.src[0]).toContain('&lazy=1');
		expect(built.lazy).toBe(1);
		expect(unfurlCountingLazy(anchor({ lazy: true }), anchor({ lazy: 'true' })).lazy).toBe(2);
	});

	it('keeps the embed from the lazy loader of a lazy page with "lazy": 0', () => {
		iframely.config = { key: 'k', lazy: true };
		expect(unfurlCountingLazy(anchor()).lazy).toBe(1);
		const built = unfurlCountingLazy(
			anchor({ lazy: 0 }),
			anchor({ lazy: false }),
			anchor({ lazy: 'false' })
		);
		expect(built.src[0]).toContain('&lazy=0');
		expect(built.src[0]).not.toContain('lazy=1');
		expect(built.lazy).toBe(0);
	});

	it('follows `lazy` of a full data-iframely-url, which the options do not replace', () => {
		iframely.config = { key: 'k', lazy: true };
		const full = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own';
		expect(unfurlCountingLazy(anchor(undefined, full)).lazy).toBe(1);
		expect(unfurlCountingLazy(anchor(undefined, full + '&lazy=0')).lazy).toBe(0);
		expect(unfurlCountingLazy(anchor({ lazy: 0 }, full + '&lazy=1')).lazy).toBe(1);
	});

	it('adds the options to a full data-iframely-url too, without repeating what it has', () => {
		const src = unfurl(
			anchor(
				{ _start: 30, theme: 'dark' },
				'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own&theme=light'
			)
		);
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own&theme=light&v=1&app=1&_start=30'
		);
	});

	it('cannot change the page, the key or the host of the iframe', () => {
		const src = unfurl(
			anchor({
				url: 'https://evil.example/',
				uri: 'https://evil.example/',
				ids: 'abc',
				key: 'other',
				api_key: 'other',
				cdn: 'evil.example',
				CDN: 'evil.example',
				v: 9,
				app: 0,
				'a&key': 'other',
				'b=c': 1,
				'': 1,
				ok: 1
			})
		);
		expect(src).toBe('//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&ok=1&key=k');
	});

	it('skips values that are not a string, a number or a boolean', () => {
		const src = unfurl(anchor({ a: null, b: { c: 1 }, d: [1], _e: 'x y&z' }));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&_e=x%20y%26z&key=k'
		);
	});

	it('warns about an attribute that is not a JSON object and builds the embed without it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		for (const value of ['{', '[1]', '"x"', '1', 'null', '_start=30']) {
			expect(unfurl(anchor(value))).toBe(
				'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&key=k'
			);
		}
		expect(warn).toHaveBeenCalledTimes(6);
		warn.mockRestore();
	});

	it('warns once about a link that the import loader passes on to the usual build', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		// Two links make an import. The loader reads the attribute of each, and
		// hands a link of another host back to the usual build, which reads it again.
		const full = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own';
		anchor(undefined, full);
		const broken = anchor('{', '//other.example/api/iframe?url=' + ENCODED + '&key=own');
		const container = broken.closest('.iframely-embed')!;
		const append = vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
		iframely.trigger('load');
		append.mockRestore();

		expect(container.querySelector('iframe')!.getAttribute('src')).toContain(
			'//other.example/'
		);
		const reports = warn.mock.calls.filter((call) => call[1] === broken);
		expect(reports).toHaveLength(1);
		warn.mockRestore();
	});

	it('keeps a link with options out of an import request', () => {
		anchor(undefined, '', 'https://a.example/1');
		const own = anchor({ _start: 30 }, '', 'https://b.example/2');
		const container = own.closest('.iframely-embed')!;
		anchor(undefined, '', 'https://c.example/3');
		// The JSONP <script> is kept out of the document so jsdom never fetches it.
		const append = vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
		iframely.trigger('load');
		append.mockRestore();

		expect(iframely.import.src).toContain('/api/import/v2');
		expect(iframely.import.src).not.toContain('b.example');
		expect(document.querySelectorAll('a[data-import-uri]')).toHaveLength(2);
		expect(container.querySelector('iframe')!.getAttribute('src')).toContain('&_start=30');
	});
});
