import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import iframely from '../../src/iframely';
import { boot as bootConst } from '../../src/const';
import { boot as bootEvents } from '../../src/events';
import { boot as bootMessaging } from '../../src/messaging';
import { boot as bootPosts } from '../../src/posts';
import { boot as bootUtils } from '../../src/utils';
import { boot as bootWidgetCancel } from '../../src/widget-cancel';
import { boot as bootWidgetResize } from '../../src/widget-resize';

const X = 'https://platform.twitter.com';
const BLUESKY = 'https://embed.bsky.app';

beforeAll(() => {
	bootConst();
	bootEvents();
	bootUtils();
	bootMessaging();
	bootWidgetCancel();
	bootWidgetResize();
	bootPosts();
});

const post = (src: string) =>
	'<div style="max-width: 550px;"><div style="height: 300px; position: relative;">' +
	`<iframe src="${src}"></iframe></div></div>`;

beforeEach(() => {
	iframely.config = {};
	iframely.RECOVER_HREFS_ON_CANCEL = false;
	document.body.innerHTML =
		post(X + '/embed/Tweet.html?id=20') +
		post(X + '/embed/Tweet.html?id=21&dnt=true') +
		post(BLUESKY + '/embed/did:plc:a/app.bsky.feed.post/b');
});

const iframes = () => [...document.querySelectorAll('iframe')];
const heights = () => iframes().map((iframe) => iframe.parentElement!.style.height);

function say(from: number | Window, origin: string, data: unknown) {
	const source = typeof from === 'number' ? iframes()[from].contentWindow : from;
	window.dispatchEvent(new MessageEvent('message', { source, origin, data }));
}

const x = (method: string, ...params: unknown[]) => ({
	'twttr.embed': { method: 'twttr.private.' + method, params }
});

it('gives a post the height its page reports, and no other post', () => {
	say(1, X, x('resize', { width: 550, height: 224.4 }));
	expect(heights()).toEqual(['300px', '225px', '300px']);

	say(2, BLUESKY, { height: 315, id: '1' });
	expect(heights()).toEqual(['300px', '225px', '315px']);
	expect(iframes()[1].parentElement!.parentElement!.style.maxWidth).toBe('550px');
});

it('hears nothing from another host, another window or in other words', () => {
	say(0, 'https://example.com', x('resize', { height: 100 }));
	say(0, BLUESKY, { height: 100 });
	say(window, X, x('resize', { height: 100 }));
	for (const height of [0, -5, NaN, Infinity, '100', undefined]) {
		say(0, X, x('resize', { height }));
	}
	say(0, X, x('rendered', { height: 100 }));
	say(0, X, x('resize'));
	say(0, X, 'text');
	say(0, X, null);
	expect(heights()).toEqual(['300px', '300px', '300px']);
});

it('cancels a post of X that is gone', async () => {
	const cancelled = vi.fn();
	const off = iframely.on('cancel', cancelled);

	say(1, X, x('no_results'));

	expect(iframes()).toHaveLength(2);
	await vi.waitFor(() => expect(cancelled).toHaveBeenCalledTimes(1));
	off();
	expect(cancelled.mock.calls[0].slice(0, 2)).toEqual([
		'https://x.com/i/web/status/21',
		document.body
	]);
	// As for any embed that had no text to begin with.
	expect(document.querySelector('a')).toBeNull();
});

it('leaves a link to a post that is gone with cancel_link=url', async () => {
	iframely.configure({ cancel_link: 'url' });

	say(0, X, x('no_results'));

	await vi.waitFor(() => expect(document.querySelector('a')).not.toBeNull());
	expect(document.querySelector('a')!.href).toBe('https://x.com/i/web/status/20');
	// In the place of the post.
	expect(document.body.firstElementChild!.nodeName).toBe('A');
});
