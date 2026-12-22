import { test, expect } from '@playwright/test';

test('loading embed.js and embed-options.js together boots the core once and the options once', async ({
	page
}) => {
	// Same-major bundles share the core by design: no foreign-core warning.
	const warnings: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'warning' && msg.text().includes('[iframely]')) {
			warnings.push(msg.text());
		}
	});
	await page.goto('/demo/double.html');
	await page.waitForFunction(() => (window as any).iframely && (window as any).iframely._loaded);

	const state = await page.evaluate(() => ({
		initCount: (window as any).__initCount(),
		hasOn: typeof (window as any).iframely.on === 'function',
		hasBuildOptionsForm: typeof (window as any).iframely.buildOptionsForm === 'function'
	}));

	expect(state.initCount).toBe(1);
	expect(state.hasOn).toBe(true);
	// The second bundle must still contribute the options subsystem.
	expect(state.hasBuildOptionsForm).toBe(true);
	expect(warnings).toEqual([]);
});

test('a copy that runs second hands the key and the CDN host of its tag to the first', async ({
	page
}) => {
	// The second tag is on a made-up CDN host and gets the same bundle.
	await page.route('https://cdn.example.net/embed.js*', (route) =>
		route.fulfill({ contentType: 'text/javascript', path: 'dist/embed.js' })
	);
	await page.route('**/api/iframe*', (route) =>
		route.fulfill({ contentType: 'text/html', body: '<!doctype html><html></html>' })
	);
	await page.goto('/demo/two-copies.html');

	const iframe = page.locator('.iframely-responsive iframe');
	await expect(iframe).toHaveCount(1);
	const src = new URL((await iframe.getAttribute('src'))!, 'http://localhost');
	expect(src.host).toBe('cdn.example.net');
	expect(src.pathname).toBe('/api/iframe');
	expect(src.searchParams.get('api_key')).toBe('TEST');

	const state = await page.evaluate(() => {
		const iframely = (window as any).iframely;
		return { cdn: iframely.CDN, api_key: iframely.config.api_key };
	});
	expect(state).toEqual({ cdn: 'cdn.example.net', api_key: 'TEST' });
});

test('a link the first copy tried without a key is built when the second copy brings it', async ({
	page
}) => {
	const bundle = { contentType: 'text/javascript', path: 'dist/embed.js' };
	await page.route('https://static.example.net/js/embed.js*', (route) => route.fulfill(bundle));
	await page.route('**/api/iframe*', (route) =>
		route.fulfill({ contentType: 'text/html', body: '<!doctype html><html></html>' })
	);
	// The demo page without its second tag, which comes late here.
	await page.route('https://cdn.example.net/embed.js*', (route) => route.abort());
	const warned = page.waitForEvent('console', (msg) =>
		msg.text().includes('api key is required')
	);
	await page.goto('/demo/two-copies.html');
	await warned;
	await expect(page.locator('.iframely-responsive iframe')).toHaveCount(0);

	await page.addScriptTag({ url: 'https://static.example.net/js/embed.js?api_key=LATE' });
	const iframe = page.locator('.iframely-responsive iframe');
	await expect(iframe).toHaveCount(1);
	expect(await iframe.getAttribute('src')).toContain('api_key=LATE');
});
