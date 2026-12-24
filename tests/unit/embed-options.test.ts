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
// The address of a link without options.
const PLAIN = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&key=k';

// `options` is the attribute as it is written on the link.
function anchor(options?: string, iframelyUrl = '', url = URL): HTMLAnchorElement {
	const wrapper = document.createElement('div');
	wrapper.innerHTML =
		'<div class="iframely-embed"><div class="iframely-responsive"><a></a></div></div>';
	const a = wrapper.querySelector('a')!;
	a.setAttribute('href', url);
	a.setAttribute('data-iframely-url', iframelyUrl);
	if (options !== undefined) {
		a.setAttribute('data-iframely-options', options);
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
		const src = unfurl(anchor('_start=30&_cc=true&card=1&media=0'));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&_start=30&_cc=true&card=1&media=0&key=k'
		);
	});

	it('sends a value as it is written, `true` and `false` too', () => {
		// A boolean of the page's config becomes 1 or 0 for an option without `_`. A value of
		// the attribute is text, and is not changed.
		iframely.config = { key: 'k', autoplay: true };
		const src = unfurl(anchor('card=true&media=false&_cc=1'));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&card=true&media=false&_cc=1&key=k&autoplay=1'
		);
	});

	it('leaves a link without the attribute, or with an empty one, as it was', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(unfurl(anchor())).toBe(PLAIN);
		expect(unfurl(anchor(''))).toBe(PLAIN);
		expect(unfurl(anchor(' '))).toBe(PLAIN);
		expect(unfurl(anchor('?'))).toBe(PLAIN);
		expect(warn).not.toHaveBeenCalled();
		warn.mockRestore();
	});

	it('applies to that embed only', () => {
		const first = anchor('_start=30');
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
		const src = unfurl(anchor('theme=dark&_showcaption=false&media=0'));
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
		const own = built(anchor('theme=dark'));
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
		const both = built(anchor('theme=auto', full));

		iframely.setTheme('light');
		expect(fromAddress.posted).toHaveBeenCalledTimes(1);
		expect(both.posted).toHaveBeenCalledTimes(1);
	});

	it('keeps a setting of the page whose name ends an option of the embed', () => {
		iframely.config = { key: 'k', autoplay: 1 };
		const src = unfurl(anchor('_hotkey=1&_autoplay=true'));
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

	it('sends the embed to the lazy loader with lazy=1', () => {
		expect(unfurlCountingLazy(anchor()).lazy).toBe(0);
		const built = unfurlCountingLazy(anchor('lazy=1'));
		expect(built.src[0]).toContain('&lazy=1');
		expect(built.lazy).toBe(1);
		expect(unfurlCountingLazy(anchor('lazy=true')).lazy).toBe(1);
	});

	it('keeps the embed from the lazy loader of a lazy page with lazy=0', () => {
		iframely.config = { key: 'k', lazy: true };
		expect(unfurlCountingLazy(anchor()).lazy).toBe(1);
		const built = unfurlCountingLazy(anchor('lazy=0'), anchor('lazy=false'));
		expect(built.src[0]).toContain('&lazy=0');
		expect(built.src[0]).not.toContain('lazy=1');
		expect(built.lazy).toBe(0);
	});

	it('follows `lazy` of a full data-iframely-url, which the options do not replace', () => {
		iframely.config = { key: 'k', lazy: true };
		const full = '//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own';
		expect(unfurlCountingLazy(anchor(undefined, full)).lazy).toBe(1);
		expect(unfurlCountingLazy(anchor(undefined, full + '&lazy=0')).lazy).toBe(0);
		expect(unfurlCountingLazy(anchor('lazy=0', full + '&lazy=1')).lazy).toBe(1);
	});

	it('adds the options to a full data-iframely-url too, without repeating what it has', () => {
		const src = unfurl(
			anchor(
				'_start=30&theme=dark',
				'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own&theme=light'
			)
		);
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&key=own&theme=light&v=1&app=1&_start=30'
		);
	});

	it('cannot change the page, the key or the host of the iframe', () => {
		const src = unfurl(
			anchor(
				'url=https%3A%2F%2Fevil.example%2F&uri=https%3A%2F%2Fevil.example%2F&ids=abc' +
					'&key=other&api_key=other&cdn=evil.example&CDN=evil.example&v=9&app=0&ok=1'
			)
		);
		expect(src).toBe('//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&ok=1&key=k');
	});

	it('reads a value the way URLSearchParams does and encodes it for the address', () => {
		// `+` and `%20` are a space; `=` and a `%` that encodes nothing stay as they are.
		const src = unfurl(anchor('_a=x+y%26z&_b=x%20y&_c=1%2B1&_d=1=2&_e=50%'));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&_a=x%20y%26z&_b=x%20y&_c=1%2B1&_d=1%3D2&_e=50%25&key=k'
		);
	});

	it('reads back the query of an options form that URLSearchParams wrote', () => {
		// The form gives booleans and numbers: see `options-changed`.
		const query = { _hide: true, _height: 200, _title: 'a b&c+d' };
		const stored = new URLSearchParams(query as unknown as Record<string, string>).toString();
		expect(stored).toBe('_hide=true&_height=200&_title=a+b%26c%2Bd');
		expect(unfurl(anchor(stored))).toBe(
			'//cdn.iframe.ly/api/iframe?url=' +
				ENCODED +
				'&v=1&app=1&_hide=true&_height=200&_title=a%20b%26c%2Bd&key=k'
		);
	});

	it('reads a leading `?`, `&amp;` for `&`, and spaces around names and values', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		// Of two pairs with one name, the last is used.
		const src = unfurl(anchor(' ?_a=1&amp;_b=2&\n\t\t _c = 3 &&_d=4&_d=5& '));
		expect(src).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&_a=1&_b=2&_c=3&_d=5&key=k'
		);
		expect(warn).not.toHaveBeenCalled();
		warn.mockRestore();
	});

	it('skips a pair whose name cannot go into a query string as it is, with a warning', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		// An encoded name is decoded first: `a%26key` is the name `a&key`.
		const a = anchor('a%26key=other&b%3Dc=1&x y=1&=1&ok=1');
		expect(unfurl(a)).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + ENCODED + '&v=1&app=1&ok=1&key=k'
		);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][1]).toBe(a);
		warn.mockRestore();
	});

	it('warns about an attribute that is not written as options and builds the embed without it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		for (const value of ['{"_start": 30, "theme": "dark"}', '{"_start":30}', '{', '=30']) {
			expect(unfurl(anchor(value))).toBe(PLAIN);
		}
		expect(warn).toHaveBeenCalledTimes(4);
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
		const own = anchor('_start=30', '', 'https://b.example/2');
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
