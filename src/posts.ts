import iframely from './iframely.js';
import { getWidget, parseQueryString } from './utils.js';

// The iframes of posts that X and Bluesky serve themselves. They tell their height to the page
// each time it changes, and X also that the post is gone, each in words of its own. Said in the
// words of Iframely's embeds, it does to the post what it does to one of those. Only the host
// of the post is heard, and only about the iframe the message comes from.
const POSTS: Record<string, (data: any) => { height?: unknown; gone?: boolean }> = {
	'https://platform.twitter.com': (data) => {
		const said = data['twttr.embed'];
		return {
			height: said?.method === 'twttr.private.resize' && said.params?.[0]?.height,
			gone: said?.method === 'twttr.private.no_results'
		};
	},
	// The page of a post that is gone says so to the reader itself.
	'https://embed.bsky.app': (data) => ({ height: data.height })
};

export function boot(): void {
	window.addEventListener('message', (e: MessageEvent) => {
		const read = Object.hasOwn(POSTS, e.origin) ? POSTS[e.origin] : undefined;
		if (!read || !e.data || typeof e.data !== 'object') {
			return;
		}
		const { height, gone } = read(e.data);
		const sized = typeof height === 'number' && Number.isFinite(height) && height > 0;
		if (!sized && !gone) {
			return;
		}
		const iframe = iframely.findIframe({
			contentWindow: e.source,
			domains: [new URL(e.origin).host]
		});
		const widget = iframe && getWidget(iframe);
		if (!widget) {
			return;
		}
		if (sized) {
			iframely.trigger('message', widget, { method: 'resize', height: Math.ceil(height) });
			return;
		}
		// The address of the iframe has only the ID of the post, and a cancelled widget needs a
		// URL to tell the page of. X sends this one on to the post.
		const { id } = parseQueryString(iframe.getAttribute('src') ?? '');
		if (id) {
			widget.url = 'https://x.com/i/web/status/' + id;
		}
		iframely.trigger('message', widget, { method: 'cancelWidget' });
	});
}
