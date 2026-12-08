import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_API, LIB_VERSION, createConstants } from '../../src/constants';

// Simulates a page that loads embed.js first and embed-options.js second
// (demo/double.html), or an app that imports '@iframely/embed.js' before
// '@iframely/embed.js/options'. The core must boot exactly once, and the
// options subsystem must boot regardless of which entry came first.
describe('bootstrap entries', () => {
	it('boots the options subsystem even when the core booted first', async () => {
		// dom-ready schedules a 'load' at import time. Vitest evaluates module
		// graphs asynchronously, so that timer could fire before events boot
		// (impossible in a real bundle); disabling autorun keeps it quiet.
		(window as any).iframely = { config: { autorun: false } };

		await import('../../src/index');
		const { default: iframely } = await import('../../src/iframely');
		expect(iframely._loaded).toBe(true);
		expect(iframely.buildOptionsForm).toBeUndefined();

		const trigger = vi.spyOn(iframely, 'trigger');
		const warn = vi.spyOn(console, 'warn');
		await import('../../src/index-options');

		expect(typeof iframely.buildOptionsForm).toBe('function');
		// Same-major sharing is the supported case: no foreign-core warning.
		expect(warn).not.toHaveBeenCalled();
		// The core did not boot a second time.
		expect(trigger).not.toHaveBeenCalledWith('init');
	});
});

// A core booted by another copy of the library owns window.iframely; this
// copy must not boot onto it, and must say so when that core lacks this
// copy's methods or reports a different major version — but stay quiet for
// the supported sharing above.
describe('a core booted by another copy', () => {
	const ourMajor = Number(LIB_VERSION.split('.')[0]);
	const withMajor = (major: number) => `${major}.${LIB_VERSION.split('.').slice(1).join('.')}`;
	const completeCore = () => Object.fromEntries(CORE_API.map((name) => [name, () => {}]));

	beforeEach(() => {
		vi.resetModules();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete (window as any).iframely;
	});

	async function importWith(preset: Record<string, any>) {
		(window as any).iframely = { config: { autorun: false }, _loaded: true, ...preset };
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await import('../../src/index');
		return warn;
	}

	it('keeps CORE_API in sync with the methods a boot installs', async () => {
		(window as any).iframely = { config: { autorun: false } };
		await import('../../src/index');
		const core = (window as any).iframely;
		const installed = Object.keys(core)
			.filter((key) => typeof core[key] === 'function')
			.sort();
		expect(installed).toEqual([...CORE_API].sort());
	});

	it('warns once and does not boot when a 1.x copy owns the singleton', async () => {
		const load = () => {};
		const extendOptions = () => {};
		const warn = await importWith({ load, extendOptions });
		expect(warn).toHaveBeenCalledTimes(1);
		const message = warn.mock.calls[0][0];
		expect(message).toContain(
			`embed.js ${LIB_VERSION} found window.iframely already initialised`
		);
		expect(message).toContain('by embed.js 1.x and did not start');
		expect(message).toContain('unload()');
		expect(message).toContain('configure()');
		expect(message).not.toContain('extendOptions()');
		expect(message).toContain(
			'Load a single copy (omit_script=1): https://github.com/itteco/embedjs#'
		);
		// The 1.x object keeps its own methods and gets none of ours.
		expect((window as any).iframely.load).toBe(load);
		expect((window as any).iframely.unload).toBeUndefined();

		await import('../../src/index-options');
		expect(warn).toHaveBeenCalledTimes(1);
	});

	it('warns when an older release of the same major lacks a newer method', async () => {
		const { unload: _unload, ...older } = completeCore();
		const warn = await importWith({ ...older, LIB_VERSION: withMajor(ourMajor) + '-older' });
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('that copy lacks unload().');
		expect(warn.mock.calls[0][0]).not.toContain('configure()');
	});

	// The warning leaves the ways out to the README, so the section it names
	// has to be there under the same heading.
	it('links to a section of the README', async () => {
		const warn = await importWith({ load: () => {} });
		const anchor = /#([\w-]+)$/.exec(warn.mock.calls[0][0])![1];
		// A heading as GitHub turns it into an anchor.
		const anchors = readFileSync('README.md', 'utf8')
			.split(/\r?\n/)
			.filter((line) => line.startsWith('## '))
			.map((line) =>
				line
					.slice(3)
					.trim()
					.toLowerCase()
					.replace(/[^\w\- ]/g, '')
					.replace(/ /g, '-')
			);
		expect(anchors).toContain(anchor);
	});

	it('names both versions when another major owns the singleton, even with every method present', async () => {
		const theirs = withMajor(ourMajor + 1);
		const warn = await importWith({ ...completeCore(), LIB_VERSION: theirs });
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain(LIB_VERSION);
		expect(warn.mock.calls[0][0]).toContain(theirs);
		expect(warn.mock.calls[0][0]).toContain('different major version');
	});

	it('stays silent when a complete core of the same major owns the singleton', async () => {
		const warn = await importWith({
			...completeCore(),
			LIB_VERSION: withMajor(ourMajor) + '-other'
		});
		expect(warn).not.toHaveBeenCalled();
	});

	// A core of an earlier minor release has every method and none of the
	// later features. The version of this copy is pinned, so the test does not
	// depend on the release being built.
	describe('of an earlier release of the same major', () => {
		beforeEach(() => {
			vi.doMock('../../src/constants', async (importOriginal) => ({
				...(await importOriginal<object>()),
				LIB_VERSION: '2.3.1'
			}));
		});

		afterEach(() => {
			vi.doUnmock('../../src/constants');
		});

		it('warns once when its minor version is lower, and still does not boot', async () => {
			const warn = await importWith({ ...completeCore(), LIB_VERSION: '2.2.9' });
			expect(warn).toHaveBeenCalledTimes(1);
			const message = warn.mock.calls[0][0];
			expect(message).toContain('embed.js 2.3.1 found window.iframely already initialised');
			expect(message).toContain('by embed.js 2.2.9 and did not start');
			expect(message).toContain('the page runs without what later releases added');
			expect(message).toContain(
				'Load a single copy (omit_script=1): https://github.com/itteco/embedjs#'
			);
			expect((window as any).iframely.LIB_VERSION).toBe('2.2.9');

			await import('../../src/index-options');
			expect(warn).toHaveBeenCalledTimes(1);
		});

		it('stays silent for the same minor version, whatever the patch, and for a later one', async () => {
			for (const theirs of ['2.3.0', '2.3.1', '2.3.7', '2.4.0', '2.10.0', '2']) {
				vi.resetModules();
				const warn = await importWith({ ...completeCore(), LIB_VERSION: theirs });
				expect(warn, theirs).not.toHaveBeenCalled();
				vi.restoreAllMocks();
			}
		});
	});

	// The copy does not boot, but the tag that loaded it has the page's
	// settings; see joinCore() in utils.ts.
	describe('and the settings of its own tag', () => {
		function runFromTag(src: string): void {
			const script = document.createElement('script');
			script.setAttribute('src', src);
			Object.defineProperty(document, 'currentScript', {
				configurable: true,
				value: script
			});
		}

		afterEach(() => {
			delete (document as any).currentScript;
		});

		it('are handed to a complete core of the same major', async () => {
			const configure = vi.fn();
			runFromTag('//YOUR_CDN.example/embed.js?key=K');
			await importWith({ ...createConstants(), ...completeCore(), configure });
			expect(configure).toHaveBeenCalledTimes(1);
			expect(configure).toHaveBeenCalledWith({ key: 'K', cdn: 'YOUR_CDN.example' });
		});

		it('are not handed to a 1.x core, which reads the tags by itself', async () => {
			const extendOptions = vi.fn();
			runFromTag('//YOUR_CDN.example/embed.js?key=K');
			await importWith({ load: () => {}, extendOptions });
			expect(extendOptions).not.toHaveBeenCalled();
			expect((window as any).iframely.config).toEqual({ autorun: false });
		});
	});
});
