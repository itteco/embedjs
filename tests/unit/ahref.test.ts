import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import iframely from '../../src/iframely';
import { boot as bootConst } from '../../src/const';
import { boot as bootEvents } from '../../src/events';
import { boot as bootUtils } from '../../src/utils';
import { boot as bootAhref } from '../../src/ahref';

beforeAll(() => {
	bootConst();
	bootEvents();
	bootUtils();
	bootAhref();
});

beforeEach(() => {
	iframely.config = {};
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
