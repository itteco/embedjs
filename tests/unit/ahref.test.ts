import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import iframely from '../../src/iframely';
import { boot as bootConst } from '../../src/const';
import { boot as bootEvents } from '../../src/events';
import { boot as bootUtils, joinCore } from '../../src/utils';
import { boot as bootAhref } from '../../src/ahref';

beforeAll(() => {
	bootConst();
	bootEvents();
	bootUtils();
	bootAhref();
});

beforeEach(() => {
	iframely.config = {};
	delete iframely._keylessLinks;
	document.body.innerHTML = '';
});

afterEach(() => {
	vi.restoreAllMocks();
});

const WARNING = 'Iframely cannot build embeds: api key is required as query-string of embed.js';

// Loads one link on a page with these script tags, and returns the warning.
function warningFor(...scripts: string[]): string {
	for (const src of scripts) {
		const script = document.createElement('script');
		script.setAttribute('src', src);
		document.body.appendChild(script);
	}
	const a = document.createElement('a');
	a.setAttribute('href', 'https://x.example/1');
	a.setAttribute('data-iframely-url', '');
	document.body.appendChild(a);
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	iframely.load(a);
	expect(warn).toHaveBeenCalledTimes(1);
	// The link stays a link.
	expect(a.hasAttribute('data-iframely-url')).toBe(false);
	expect(document.querySelector('iframe')).toBeNull();
	return warn.mock.calls[0][0];
}

// A link the page has no key for stays a link, with a warning. On a page with
// two copies the key can be on the tag of the copy that runs second: the
// first does not read it (see readScriptSettings in utils.ts).
describe('a link without a key', () => {
	it('gets the warning alone when no tag on the page has a key', () => {
		expect(warningFor('//cdn.iframe.ly/embed.js')).toBe(WARNING);
	});

	it('gets the host of a tag whose key the page did not get, and the ways out', () => {
		const message = warningFor(
			'//cdn.iframe.ly/embed.js',
			'https://Static.example.com/js/embed.js?theme=dark&key=SECRET'
		);
		expect(message).toBe(
			WARNING +
				'; the copy that runs the page did not read the key of the embed.js tag on ' +
				'static.example.com. Load a single copy (omit_script=1) or pre-set the config: ' +
				'https://github.com/itteco/embedjs#using-embedjs-without-api-calls'
		);
	});

	it('names a tag with the key in either spelling, under either file name', () => {
		expect(warningFor('//YOUR_CDN.example/iframely.js?api_key=A')).toContain(
			'the embed.js tag on your_cdn.example.'
		);
	});

	it("does not take another provider's tag, a tag without a key or an empty key for one", () => {
		expect(
			warningFor(
				'https://www.instagram.com/embed.js',
				'//widgets.example.com/v2/embed.js?theme=dark',
				'//cdn.iframe.ly/embed.js?key=',
				'https://site.example/app.js?key=K'
			)
		).toBe(WARNING);
	});
});

// The key can come with a copy that runs after the links were loaded.
describe('links loaded before a second copy brings the key', () => {
	// Runs joinCore() as the copy loaded by a tag with this src does.
	function join(src: string): void {
		const script = document.createElement('script');
		script.setAttribute('src', src);
		Object.defineProperty(document, 'currentScript', { configurable: true, value: script });
		try {
			joinCore();
		} finally {
			delete (document as any).currentScript;
		}
	}

	function addLink(id: number): HTMLAnchorElement {
		const a = document.createElement('a');
		a.setAttribute('href', 'https://x.example/' + id);
		a.setAttribute('data-iframely-url', '');
		document.body.appendChild(a);
		return a;
	}

	const urls = () =>
		Array.from(document.querySelectorAll('iframe')).map((iframe) => {
			const params = new URL(iframe.getAttribute('src')!, 'https://page.example')
				.searchParams;
			return [params.get('url'), params.get('key'), params.get('_start')];
		});

	beforeEach(() => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	it('are built then, once, with their own options', () => {
		addLink(1);
		addLink(2).setAttribute('data-iframely-options', '_start=30');
		iframely.load();
		expect(urls()).toEqual([]);

		join('https://static.example.com/js/embed.js?key=K');
		const built = [
			['https://x.example/1', 'K', null],
			['https://x.example/2', 'K', '30']
		];
		expect(urls()).toEqual(built);

		join('https://static.example.com/js/embed.js?key=K');
		iframely.load();
		expect(urls()).toEqual(built);
	});

	it('wait for a copy that has the key', () => {
		addLink(1);
		iframely.load();
		join('https://static.example.com/js/embed.js?maxwidth=300');
		expect(urls()).toEqual([]);
		join('https://static.example.com/js/embed.js?key=K');
		expect(urls()).toHaveLength(1);
	});

	it('are left alone when they are gone from the page or were never loaded', () => {
		const gone = addLink(1);
		iframely.load();
		gone.remove();
		const untouched = addLink(2);
		join('https://static.example.com/js/embed.js?key=K');
		expect(urls()).toEqual([]);
		expect(untouched.isConnected).toBe(true);
	});
});
