import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import iframely from '../../src/iframely';
import { boot as bootConst } from '../../src/const';
import { boot as bootEvents } from '../../src/events';
import { boot as bootUtils } from '../../src/utils';
import { boot as bootDeprecated } from '../../src/deprecated';
import * as utils from '../../src/utils';

beforeAll(() => {
	bootConst();
	bootEvents();
	bootUtils();
});

beforeEach(() => {
	iframely.config = {};
	document.body.innerHTML = '';
});

function addScript(src: string): HTMLScriptElement {
	const script = document.createElement('script');
	script.setAttribute('src', src);
	document.body.appendChild(script);
	return script;
}

// Boots utils and triggers 'init'. The 'init' handlers run once, so each call
// registers them again. `ownScript` is the tag running the bundle: what
// document.currentScript reports while boot() runs. Without it the library
// boots like the ES module, with no tag of its own.
function init(ownScript?: HTMLScriptElement): void {
	if (ownScript) {
		Object.defineProperty(document, 'currentScript', {
			configurable: true,
			value: ownScript
		});
	}
	try {
		bootUtils();
	} finally {
		// Back to the prototype getter.
		delete (document as any).currentScript;
	}
	iframely.trigger('init');
}

describe('addQueryString', () => {
	it('appends params with ? for a bare href and & for an existing query', () => {
		expect(utils.addQueryString('//host/path', { a: 'b' })).toBe('//host/path?a=b');
		expect(utils.addQueryString('//host/path?x=1', { a: 'b' })).toBe('//host/path?x=1&a=b');
	});

	it('url-encodes values', () => {
		expect(utils.addQueryString('//host/p', { url: 'https://a.com/?x=1&y=2' })).toBe(
			'//host/p?url=' + encodeURIComponent('https://a.com/?x=1&y=2')
		);
	});

	it('converts booleans to 1/0 except for _-prefixed keys', () => {
		expect(utils.addQueryString('//host/p', { lazy: true, autoplay: false })).toBe(
			'//host/p?lazy=1&autoplay=0'
		);
		expect(utils.addQueryString('//host/p', { _opt: true })).toBe('//host/p?_opt=true');
	});

	it('expands arrays into repeated params', () => {
		expect(utils.addQueryString('//host/p', { uri: ['a', 'b'] })).toBe('//host/p?uri=a&uri=b');
	});

	it('skips undefined values and keys already present in the href', () => {
		expect(utils.addQueryString('//host/p?a=1', { a: '2', b: undefined, c: '3' })).toBe(
			'//host/p?a=1&c=3'
		);
	});

	it('takes a key as present by its whole name only', () => {
		expect(utils.addQueryString('//host/p?_hotkey=1&maxwidth=5', { key: 'k', width: 3 })).toBe(
			'//host/p?_hotkey=1&maxwidth=5&key=k&width=3'
		);
		// Not in a value or in the path either.
		expect(utils.addQueryString('//host/key=/p?url=x%3Fa&b=key=1', { key: 'k' })).toBe(
			'//host/key=/p?url=x%3Fa&b=key=1&key=k'
		);
	});

	it('does not add `key` to an address that has `api_key`', () => {
		expect(utils.addQueryString('//host/p?api_key=own', { key: 'k', a: 1 })).toBe(
			'//host/p?api_key=own&a=1'
		);
	});
});

describe('parseQueryString', () => {
	it('parses all params without an allowlist', () => {
		expect(utils.parseQueryString('//host/p?a=1&b=x%20y')).toEqual({ a: '1', b: 'x y' });
	});

	it('returns an empty object without a query string', () => {
		expect(utils.parseQueryString('//host/p')).toEqual({});
	});

	it('keeps everything after the first = in the value', () => {
		expect(utils.parseQueryString('//h/p?key=abc==&x=a=b')).toEqual({ key: 'abc==', x: 'a=b' });
	});

	it('gives a key without a value an empty string', () => {
		expect(utils.parseQueryString('//h/p?lazy&a=1')).toEqual({ lazy: '', a: '1' });
	});

	it('keeps a malformed percent-encoding as written instead of throwing', () => {
		expect(utils.parseQueryString('//h/p?q=100%&a=%E0%A4%A')).toEqual({
			q: '100%',
			a: '%E0%A4%A'
		});
	});

	it('leaves + literal', () => {
		expect(utils.parseQueryString('//h/p?url=https://x.com/a+b')).toEqual({
			url: 'https://x.com/a+b'
		});
	});

	it('filters by allowlist of strings and regexps', () => {
		const parsed = utils.parseQueryString('//h/p?api_key=k&_opt=1&evil=x', ['api_key', /^_.+/]);
		expect(parsed).toEqual({ api_key: 'k', _opt: '1' });
	});
});

describe('getEndpoint', () => {
	it('prefixes relative paths with the CDN and protocol slashes', () => {
		expect(utils.getEndpoint('/api/iframe', { url: 'https://x.com' })).toBe(
			'//cdn.iframe.ly/api/iframe?url=' + encodeURIComponent('https://x.com')
		);
	});

	it('prefers an explicit CDN option and removes it from the query', () => {
		const endpoint = utils.getEndpoint('/api/iframe', { CDN: '//other.cdn', url: 'u' });
		expect(endpoint).toBe('//other.cdn/api/iframe?url=u');
	});

	it('keeps absolute urls untouched apart from the query string', () => {
		expect(utils.getEndpoint('https://cdn.iframe.ly/abc', { v: 1 })).toBe(
			'https://cdn.iframe.ly/abc?v=1'
		);
	});

	it('adds matching iframely.config values for config_params, including regex matches', () => {
		iframely.configure({ api_key: 'KEY', _theme_opt: 'x', unrelated: 'nope' });
		const endpoint = utils.getEndpoint(
			'/api/iframe',
			{ url: 'u' },
			iframely.SUPPORTED_QUERY_STRING
		);
		expect(endpoint).toContain('api_key=KEY');
		expect(endpoint).toContain('_theme_opt=x');
		expect(endpoint).not.toContain('unrelated');
	});
});

describe('configure', () => {
	it('normalizes falsy/truthy string and number values to booleans', () => {
		iframely.configure({
			a: '0',
			b: 'false',
			c: 0,
			d: false,
			e: '1',
			f: 'true',
			g: 1,
			h: true,
			i: 'text'
		});
		expect(iframely.config).toEqual({
			a: false,
			b: false,
			c: false,
			d: false,
			e: true,
			f: true,
			g: true,
			h: true,
			i: 'text'
		});
	});

	it('does not override values previously disabled with false', () => {
		iframely.configure({ lazy: false });
		iframely.configure({ lazy: true });
		expect(iframely.config.lazy).toBe(false);
	});

	it('switches autorun on when nothing disabled it', () => {
		// The npm entries keep their autorun default out of the shared config
		// (see dom-ready.ts), so configure() needs no exception for the key.
		iframely.configure({ autorun: true });
		expect(iframely.config.autorun).toBe(true);
	});

	it('treats a disabled autorun like any other disabled key', () => {
		iframely.config.autorun = false;
		iframely.configure({ autorun: true });
		expect(iframely.config.autorun).toBe(false);
	});

	it('ignores undefined options', () => {
		expect(() => iframely.configure(undefined)).not.toThrow();
	});

	it('keeps extendOptions as a deprecated alias', () => {
		bootDeprecated();
		expect(iframely.extendOptions).toBe(iframely.configure);
	});

	it('keeps the pre-2.0 widgets and events namespaces', () => {
		bootDeprecated();
		expect(iframely.widgets.load).toBe(iframely.load);
		expect(iframely.events.on).toBe(iframely.on);
		expect(iframely.events.trigger).toBe(iframely.trigger);
	});
});

describe('configure({ cancel_link })', () => {
	beforeEach(() => {
		iframely.RECOVER_HREFS_ON_CANCEL = false;
		iframely.config = {};
	});

	it("'url' is kept in config and turns RECOVER_HREFS_ON_CANCEL on", () => {
		iframely.configure({ cancel_link: 'url' });
		expect(iframely.config.cancel_link).toBe('url');
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(true);
	});

	it("'text' restores the default", () => {
		iframely.configure({ cancel_link: 'url' });
		iframely.configure({ cancel_link: 'text' });
		expect(iframely.config.cancel_link).toBe('text');
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(false);
	});

	it('a disabled value is kept as false and turns RECOVER_HREFS_ON_CANCEL off', () => {
		// Includes values the types reject, as a script src or plain JS may pass them.
		for (const value of [false, 0, '0', 'false']) {
			iframely.configure({ cancel_link: 'url' });
			iframely.configure({ cancel_link: value as any });
			expect(iframely.config.cancel_link).toBe(false);
			expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(false);
		}
	});

	it('can be changed again after false, unlike other keys', () => {
		iframely.configure({ cancel_link: false });
		iframely.configure({ cancel_link: 'url' });
		expect(iframely.config.cancel_link).toBe('url');
	});

	it('warns about an unsupported value and keeps the current one', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		iframely.configure({ cancel_link: 'url' });
		iframely.configure({ cancel_link: true as any });
		iframely.configure({ cancel_link: 'link' as any });
		expect(warn).toHaveBeenCalledTimes(2);
		expect(warn.mock.calls[1][0]).toContain('"link"');
		warn.mockRestore();
		expect(iframely.config.cancel_link).toBe('url');
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(true);
	});

	it('applies a pre-set config.cancel_link at init', () => {
		iframely.config = { cancel_link: 'url' };
		init();
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(true);

		iframely.config = { cancel_link: 0 as any };
		init();
		expect(iframely.config.cancel_link).toBe(false);
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(false);
	});

	it('takes ?cancel_link= from the script src, over a pre-set one', () => {
		iframely.config = { cancel_link: 'url' };
		init(addScript('https://self.host/js/embed.js?cancel_link=false'));
		expect(iframely.config.cancel_link).toBe(false);
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(false);
	});

	it("reads the pre-2.0 ?cancel=0 as 'url' and keeps cancel out of config", () => {
		init(addScript('https://self.host/js/embed.js?api_key=K&cancel=0'));
		expect(iframely.config.cancel_link).toBe('url');
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(true);
		expect(iframely.config.cancel).toBeUndefined();
	});

	it('lets ?cancel_link= win over ?cancel=0', () => {
		init(addScript('https://self.host/js/embed.js?cancel=0&cancel_link=text'));
		expect(iframely.config.cancel_link).toBe('text');
		expect(iframely.RECOVER_HREFS_ON_CANCEL).toBe(false);
	});
});

describe('configure({ cdn })', () => {
	const defaultCdn = 'cdn.iframe.ly';

	beforeEach(() => {
		iframely.CDN = defaultCdn;
	});

	it('sets iframely.CDN to the bare host and keeps it out of config', () => {
		iframely.configure({ cdn: ' https://my.cdn.example/ ' });
		expect(iframely.CDN).toBe('my.cdn.example');
		expect(iframely.config.cdn).toBeUndefined();
		expect(utils.getEndpoint('/api/iframe', { url: 'u' })).toBe(
			'//my.cdn.example/api/iframe?url=u'
		);
	});

	it('accepts protocol-relative and bare hosts', () => {
		iframely.configure({ cdn: '//a.example' });
		expect(iframely.CDN).toBe('a.example');
		iframely.configure({ cdn: 'b.example' });
		expect(iframely.CDN).toBe('b.example');
	});

	it('ignores empty and disabled values', () => {
		// Includes values the types reject, as a script src or plain JS may pass them.
		for (const cdn of ['', '  ', 'https://', false, 0, '0', 'false']) {
			iframely.configure({ cdn: cdn as any });
		}
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('makes unload() recognise iframes served from that host', () => {
		iframely.configure({ cdn: 'https://my.cdn.example' });
		document.body.innerHTML =
			'<div class="iframely-embed"><div class="iframely-responsive">' +
			'<iframe src="https://my.cdn.example/api/iframe?url=x"></iframe></div></div>';
		iframely.unload();
		expect(document.querySelector('iframe')).toBeNull();
	});

	it('applies a pre-set config.cdn at init', () => {
		iframely.config = { cdn: 'https://preset.example/' };
		init();
		expect(iframely.CDN).toBe('preset.example');
		expect(iframely.config.cdn).toBeUndefined();
	});

	it('lets a script src ?cdn= win over a pre-set config.cdn at init', () => {
		iframely.config = { cdn: 'preset.example' };
		init(
			addScript(
				'https://self.host/embed.js?cdn=' + encodeURIComponent('https://query.example/')
			)
		);
		expect(iframely.CDN).toBe('query.example');
		expect(iframely.config.cdn).toBeUndefined();
	});

	it('keeps a pre-set config.cdn when the script is served from a host root', () => {
		// CDN_RE matches a script at the root of its host, whose host is then
		// the fallback CDN; a configured one must survive it.
		iframely.config = { cdn: 'ABC.cloudfront.net' };
		init(addScript('https://static.example.com/embed.js?api_key=K'));
		expect(iframely.CDN).toBe('ABC.cloudfront.net');
		expect(iframely.config.api_key).toBe('K');
	});

	it('falls back to the script host when the pre-set config.cdn is disabled', () => {
		iframely.config = { cdn: false };
		init(addScript('https://self.host/embed.js'));
		expect(iframely.CDN).toBe('self.host');
	});

	it('takes the CDN from the script host when the src has no ?cdn=', () => {
		init(addScript('https://self.host/embed.js?api_key=K'));
		expect(iframely.CDN).toBe('self.host');
		expect(iframely.config.api_key).toBe('K');
	});

	it('normalises a CDN assigned directly with a protocol', () => {
		iframely.CDN = 'https://my.cdn.example';
		expect(utils.knownDomains()).toContain('my.cdn.example');
	});
});

// Other providers name their scripts embed.js too, some at the root of their
// hosts. The library takes the CDN host from its own tag only, and settings
// from another tag only when its own has none.
describe('script tags of other providers', () => {
	const defaultCdn = 'cdn.iframe.ly';
	const instagram = '//www.instagram.com/embed.js';
	const tiktok = 'https://www.tiktok.com/embed.js';

	beforeEach(() => {
		iframely.CDN = defaultCdn;
	});

	it('keeps the CDN of its own tag when a root-level embed.js follows', () => {
		const own = addScript('//cdn.iframe.ly/embed.js');
		addScript(instagram);
		init(own);
		expect(iframely.CDN).toBe(defaultCdn);
		expect(utils.knownDomains()).not.toContain('www.instagram.com');
	});

	it('keeps the default CDN when a root-level embed.js precedes a tag in a folder', () => {
		addScript(tiktok);
		init(addScript('https://your.host/js/embed.js?key=K'));
		expect(iframely.CDN).toBe(defaultCdn);
		expect(iframely.config.key).toBe('K');
		expect(utils.getEndpoint('/api/iframe', { url: 'u' })).toBe(
			'//cdn.iframe.ly/api/iframe?url=u'
		);
	});

	it('keeps the CDN with a pre-set key and a tag without a query string', () => {
		iframely.config = { key: 'K' };
		const own = addScript('//cdn.iframe.ly/embed.js');
		addScript(instagram);
		init(own);
		expect(iframely.CDN).toBe(defaultCdn);
		expect(iframely.config.key).toBe('K');
	});

	it('keeps the default CDN without a tag of its own (ES module, bundled copy)', () => {
		addScript(tiktok);
		addScript('//YOUR_CDN.example/embed.js');
		init();
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('still takes the CDN from its own tag at the root of a host', () => {
		addScript(tiktok);
		init(addScript('//YOUR_CDN.example/embed.js'));
		expect(iframely.CDN).toBe('YOUR_CDN.example');
	});

	it('reads its own settings, not those of an embed.js tag before it', () => {
		addScript('https://widgets.example.com/v2/embed.js?theme=dark&maxwidth=300');
		init(addScript('//cdn.iframe.ly/embed.js?key=K'));
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('ignores the ?cdn= of an embed.js tag before it', () => {
		addScript('https://widgets.example.com/v2/embed.js?cdn=widgets.example.com');
		init(addScript('https://your.host/js/embed.js?key=K'));
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('reads settings from another tag when its own has none', () => {
		// API embed codes add the cloud script without a query string; it may
		// boot first on a page whose own tag carries the key.
		const own = addScript('https://iframely.net/embed.js');
		addScript(tiktok);
		addScript('//cdn.iframe.ly/embed.js?key=K&maxwidth=300');
		addScript('//cdn.iframe.ly/embed.js?key=LATER');
		init(own);
		expect(iframely.config).toEqual({ key: 'K', maxwidth: '300' });
	});

	it('reads another tag only from a host that can be the page’s Iframely script', () => {
		// An Iframely domain, the configured CDN, the host of its own tag and
		// the host of the page, whatever the case of the host is written in.
		const trusted = [
			['//cdn.iframe.ly/embed.js', '//IF-CDN.com/embed.js?key=K'],
			['//cdn.iframe.ly/embed.js', 'https://my.cdn.example/js/iframely.js?key=K'],
			['https://Static.example.com/js/embed.js', '//static.example.com/v2/embed.js?key=K'],
			['//cdn.iframe.ly/embed.js', document.location.origin + '/js/embed.js?key=K']
		];
		for (const [own, other] of trusted) {
			document.body.innerHTML = '';
			iframely.config = { cdn: 'my.cdn.example' };
			const ownScript = addScript(own);
			addScript(other);
			init(ownScript);
			expect(iframely.config).toEqual({ key: 'K' });
		}
	});

	it('does not read a tag of another host when its own has no settings', () => {
		for (const other of [
			'https://widgets.example.com/v2/embed.js?key=THEIRS&theme=dark',
			'https://widgets.example.com/embed.js?cdn=widgets.example.com',
			'//not-cdn.iframe.ly/embed.js?key=THEIRS',
			'//cdn.iframe.ly.example.com/embed.js?key=THEIRS'
		]) {
			document.body.innerHTML = '';
			iframely.config = {};
			addScript(other);
			init(addScript('//cdn.iframe.ly/embed.js'));
			expect(iframely.config).toEqual({});
			expect(iframely.CDN).toBe(defaultCdn);
		}
	});

	it('without a tag of its own reads a tag on an Iframely host, not one of another host', () => {
		// The ES module and a bundled copy.
		addScript('https://widgets.example.com/v2/embed.js?key=THEIRS&theme=dark');
		init();
		expect(iframely.config).toEqual({});

		addScript('//cdn.iframe.ly/embed.js?key=K');
		init();
		expect(iframely.config).toEqual({ key: 'K' });
	});

	it('keeps what the page has set when another tag provides settings', () => {
		iframely.config = {
			api_key: 'PRESET',
			language: 'de',
			cancel_link: 'text',
			cdn: 'a.example'
		};
		const own = addScript('//cdn.iframe.ly/embed.js');
		addScript(
			'//iframe.ly/embed.js?key=K&api_key=A&language=fr&maxwidth=300&cancel=0&cdn=b.example'
		);
		init(own);
		expect(iframely.config).toEqual({
			api_key: 'PRESET',
			language: 'de',
			cancel_link: 'text',
			maxwidth: '300'
		});
		expect(iframely.CDN).toBe('a.example');
	});

	it('moves on to the next tag when the first has nothing the page has not set', () => {
		iframely.config = { language: 'de' };
		const own = addScript('//cdn.iframe.ly/embed.js');
		addScript('//iframe.ly/embed.js?language=fr');
		addScript('//iframe.ly/embed.js?key=K');
		init(own);
		expect(iframely.config).toEqual({ language: 'de', key: 'K' });
	});

	it('takes ?cdn= but not the host from the tag that provides the settings', () => {
		const own = addScript('//cdn.iframe.ly/embed.js');
		addScript('//if-cdn.com/embed.js?key=K');
		init(own);
		expect(iframely.config.key).toBe('K');
		expect(iframely.CDN).toBe(defaultCdn);

		document.body.innerHTML = '';
		iframely.config = {};
		const again = addScript('//cdn.iframe.ly/embed.js');
		addScript('//if-cdn.com/embed.js?key=K&cdn=my.cdn.example');
		init(again);
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe('my.cdn.example');
	});

	it("does not take the site's own bundle for its tag", () => {
		// A copy bundled into the site's scripts runs under the site's tag.
		init(addScript('https://site.example/app.js?theme=dark&_=1700000000'));
		expect(iframely.config).toEqual({});
		expect(iframely.CDN).toBe(defaultCdn);
	});
});

// A copy that runs after another one has started the core does not boot. It
// hands the core the settings and the CDN host of its own tag instead.
describe('a copy that finds the core started', () => {
	const defaultCdn = 'cdn.iframe.ly';
	const cloud = '//cdn.iframe.ly/embed.js';

	beforeEach(() => {
		iframely.CDN = defaultCdn;
		delete iframely._cdnSet;
	});

	// Runs joinCore() as the copy loaded by `ownScript` does.
	function join(ownScript?: HTMLScriptElement): void {
		if (ownScript) {
			Object.defineProperty(document, 'currentScript', {
				configurable: true,
				value: ownScript
			});
		}
		try {
			utils.joinCore();
		} finally {
			delete (document as any).currentScript;
		}
	}

	it('gives a page the same key and CDN whichever copy starts first', () => {
		// The cloud copy cannot tell YOUR_CDN from another provider's host and
		// starts without settings; the copy from that tag brings them.
		const first = addScript(cloud);
		const second = addScript('//YOUR_CDN.example/embed.js?key=K&maxwidth=300');
		init(first);
		expect(iframely.config).toEqual({});
		join(second);
		const cloudFirst = { config: iframely.config, cdn: iframely.CDN };
		expect(cloudFirst).toEqual({
			config: { key: 'K', maxwidth: '300' },
			cdn: 'YOUR_CDN.example'
		});

		iframely.config = {};
		iframely.CDN = defaultCdn;
		init(second);
		join(first);
		expect({ config: iframely.config, cdn: iframely.CDN }).toEqual(cloudFirst);
	});

	it('adds only the settings that are not set', () => {
		init(addScript(cloud + '?key=A&language=de'));
		join(
			addScript(
				'https://static.example.com/js/embed.js?key=B&api_key=C&language=fr&maxwidth=300'
			)
		);
		expect(iframely.config).toEqual({ key: 'A', language: 'de', maxwidth: '300' });
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('keeps a CDN that is not an Iframely domain', () => {
		iframely.config = { cdn: 'my.cdn.example' };
		init(addScript(cloud));
		join(addScript('//other.example/embed.js?key=K&cdn=x.example'));
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe('my.cdn.example');
	});

	it('keeps an Iframely domain that the page set as the CDN', () => {
		const second = () =>
			join(addScript('https://static.example.com/embed.js?key=K&cdn=x.example'));

		iframely.config = { cdn: defaultCdn };
		init(addScript(cloud));
		second();
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe(defaultCdn);

		delete iframely._cdnSet;
		init(addScript(cloud + '?cdn=iframely.net'));
		second();
		expect(iframely.CDN).toBe('iframely.net');

		delete iframely._cdnSet;
		iframely.CDN = defaultCdn;
		init(addScript(cloud));
		iframely.configure({ cdn: 'if-cdn.com' });
		second();
		expect(iframely.CDN).toBe('if-cdn.com');
	});

	it('takes ?cdn= of its tag ahead of the host of the tag', () => {
		init(addScript('https://iframely.net/embed.js'));
		expect(iframely.CDN).toBe('iframely.net');
		join(addScript('//YOUR_CDN.example/embed.js?cdn=abc.example'));
		expect(iframely.CDN).toBe('abc.example');
	});

	it('leaves the CDN alone when its tag is on an Iframely domain', () => {
		// The cloud script of API embed codes running second.
		init(addScript(cloud + '?key=K'));
		join(addScript('https://iframely.net/embed.js'));
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('does not take the host of the page for the CDN', () => {
		init(addScript(cloud));
		join(addScript(document.location.origin + '/embed.js?key=K'));
		expect(iframely.config).toEqual({ key: 'K' });
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('does nothing without a tag of its own (ES module, bundled copy)', () => {
		init(addScript(cloud));
		addScript('//YOUR_CDN.example/embed.js?key=K');
		join();
		join(addScript('https://site.example/app.js?key=K'));
		expect(iframely.config).toEqual({});
		expect(iframely.CDN).toBe(defaultCdn);
	});

	it('sends a theme it adds to the embeds already on the page', () => {
		init(addScript(cloud));
		const setTheme = vi.fn();
		iframely.setTheme = setTheme;
		try {
			join(addScript('https://static.example.com/js/embed.js?theme=dark'));
			expect(iframely.config).toEqual({ theme: 'dark' });
			expect(setTheme).toHaveBeenCalledWith('dark');

			// A theme the page has is not sent again.
			setTheme.mockClear();
			join(addScript('https://static.example.com/js/embed.js?theme=light'));
			expect(iframely.config).toEqual({ theme: 'dark' });
			expect(setTheme).not.toHaveBeenCalled();
		} finally {
			delete (iframely as any).setTheme;
		}
	});
});

describe('widget wrappers', () => {
	function buildWidgetDom(
		inner = '<iframe src="//cdn.iframe.ly/api/iframe?url=https%3A%2F%2Fx.com"></iframe>'
	) {
		document.body.innerHTML =
			'<div class="iframely-embed"><div class="iframely-responsive">' +
			inner +
			'</div></div>';
		return document.querySelector('.iframely-responsive')!.firstElementChild!;
	}

	it('getIframeWrapper finds both wrappers for a well-formed widget', () => {
		const iframe = buildWidgetDom();
		const wrapper = utils.getIframeWrapper(iframe, true)!;
		expect(wrapper.aspectWrapper.className).toBe('iframely-responsive');
		expect(wrapper.maxWidthWrapper.className).toBe('iframely-embed');
	});

	it('getIframeWrapper returns undefined without the wrapper structure', () => {
		document.body.innerHTML = '<div><iframe></iframe></div>';
		expect(utils.getIframeWrapper(document.querySelector('iframe')!, true)).toBeUndefined();
	});

	it('getWidget extracts the url from an iframe src url= param', () => {
		const iframe = buildWidgetDom();
		const widget = utils.getWidget(iframe)!;
		expect(widget.iframe).toBe(iframe);
		expect(widget.url).toBe('https://x.com');
	});

	it('getWidget extracts the url from an anchor href', () => {
		const a = buildWidgetDom('<a href="https://y.com/page" data-iframely-url></a>');
		const widget = utils.getWidget(a)!;
		expect(widget.url).toBe('https://y.com/page');
	});

	it('addDefaultWrappers inserts the two-wrapper structure before the element', () => {
		document.body.innerHTML = '<p><a id="link" href="https://x.com">x</a></p>';
		const a = document.getElementById('link')!;
		const wrapper = utils.addDefaultWrappers(a);
		expect(wrapper.maxWidthWrapper.className).toBe('iframely-embed');
		expect(wrapper.aspectWrapper.parentNode).toBe(wrapper.maxWidthWrapper);
		expect(wrapper.maxWidthWrapper.nextSibling).toBe(a);
	});
});

describe('setStyles', () => {
	it('converts numeric values to px', () => {
		const el = document.createElement('div');
		utils.setStyles(el, { height: 400, width: '250' });
		expect(el.style.height).toBe('400px');
		expect(el.style.width).toBe('250px');
	});

	it('keeps non-numeric string values as-is and skips max-width "keep"', () => {
		const el = document.createElement('div');
		el.style.maxWidth = '100px';
		utils.setStyles(el, { position: 'absolute', 'max-width': 'keep' });
		expect(el.style.position).toBe('absolute');
		expect(el.style.maxWidth).toBe('100px');
	});

	it('tolerates a missing element', () => {
		expect(() => utils.setStyles(null, { height: 1 })).not.toThrow();
	});
});

describe('createScript / applyNonce', () => {
	it('creates a script and applies the configured nonce', () => {
		iframely.config.nonce = 'abc123';
		const script = utils.createScript();
		expect(script.tagName).toBe('SCRIPT');
		expect(script.nonce).toBe('abc123');
	});

	it('leaves nonce empty when not configured', () => {
		const script = utils.createScript();
		expect(script.nonce).toBeFalsy();
	});
});

describe('configure({ nonce }) and the default styles', () => {
	const styles = () => document.querySelectorAll<HTMLStyleElement>('#iframely-styles');

	beforeEach(() => {
		styles().forEach((el) => el.remove());
		iframely.config = {};
	});

	it('inserts the default styles with a nonce configured before the boot', () => {
		iframely.config = { nonce: 'early' };
		init();
		expect(styles()).toHaveLength(1);
		expect(styles()[0].nonce).toBe('early');
	});

	it('replaces the default styles when the nonce comes after the boot', () => {
		init();
		const first = styles()[0];
		expect(first.nonce).toBeFalsy();

		iframely.configure({ nonce: 'late' });

		expect(styles()).toHaveLength(1);
		expect(styles()[0]).not.toBe(first);
		expect(styles()[0].nonce).toBe('late');
		expect(styles()[0].textContent).toBe(first.textContent);
		expect(first.isConnected).toBe(false);
	});

	it('keeps the element when the nonce is the one it has', () => {
		iframely.config = { nonce: 'same' };
		init();
		const first = styles()[0];

		iframely.configure({ nonce: 'same' });

		expect(styles()[0]).toBe(first);
	});

	it("leaves a page's own #iframely-styles alone", () => {
		const own = document.createElement('style');
		own.id = 'iframely-styles';
		own.textContent = '.iframely-responsive{position:relative}';
		document.head.appendChild(own);
		init();

		iframely.configure({ nonce: 'late' });

		expect(styles()).toHaveLength(1);
		expect(styles()[0]).toBe(own);
		expect(own.nonce).toBeFalsy();
	});

	it('does not bring back default styles the page removed', () => {
		init();
		styles()[0].remove();

		iframely.configure({ nonce: 'late' });

		expect(styles()).toHaveLength(0);
	});
});

describe('nonTextChildCount', () => {
	it('counts elements and non-blank text nodes only', () => {
		const el = document.createElement('div');
		el.innerHTML = ' <span></span>\n text <!-- comment --> <b></b> ';
		expect(utils.nonTextChildCount(el)).toBe(3);
	});
});
