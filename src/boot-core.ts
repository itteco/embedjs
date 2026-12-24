import iframely from './iframely.js';
import { CORE_API, LIB_VERSION } from './constants.js';
import { boot as bootConst } from './const.js';
import { boot as bootEvents } from './events.js';
import { boot as bootUtils, joinCore } from './utils.js';
import { boot as bootMessaging } from './messaging.js';
import { boot as bootIntersection } from './intersection.js';
import { boot as bootTheme } from './theme.js';
import { boot as bootImport } from './import.js';
import { boot as bootAhref } from './ahref.js';
import { boot as bootLazyImgPlaceholder } from './lazy-img-placeholder.js';
import { boot as bootLazyIframe } from './lazy-iframe.js';
import { boot as bootWidgetCancel } from './widget-cancel.js';
import { boot as bootWidgetResize } from './widget-resize.js';
import { boot as bootPosts } from './posts.js';
import { boot as bootWidgetClick } from './widget-click.js';
import { boot as bootWidgetOptions } from './widget-options.js';
import { boot as bootDeprecated } from './deprecated.js';

// ESM hoists imports, so unlike the old CJS entry a guard cannot skip module
// evaluation. Modules therefore defer all singleton mutations and listener
// registrations to their boot() functions, and bootCore() runs those once
// per page: when several bundles share a page (e.g. embed.js + options.js),
// only the first one boots the core and triggers 'init'. On the server
// nothing boots at all — the singleton stays an inert stub (SSR-safe import).
// Returns whether this call booted the core.
export function bootCore(): boolean {
	if (typeof window === 'undefined') {
		return false;
	}
	if (iframely._loaded) {
		// A core this copy can rely on gets the settings of this copy's tag.
		// A foreign one is left alone: a 1.x core reads every tag by itself.
		if (!checkCore()) {
			joinCore();
		}
		return false;
	}
	iframely._loaded = true;

	bootConst();
	bootEvents();
	// utils and messaging boot before the modules that were pulling them in
	// transitively under CJS, preserving 'init' handler registration order.
	bootUtils();
	bootMessaging();
	bootIntersection();
	bootTheme();
	bootImport();
	bootAhref();
	bootLazyImgPlaceholder();
	bootLazyIframe();
	bootWidgetCancel();
	bootWidgetResize();
	bootPosts();
	bootWidgetClick();
	bootWidgetOptions();
	bootDeprecated();

	iframely.trigger('init');
	return true;
}

// Where the warning below sends the reader: the section says how a page ends
// up with two copies and how to load one.
const SINGLE_COPY = 'https://github.com/itteco/embedjs#omit-cloud-embedjs-from-api-responses';

let warned = false;

// Several bundles share one core by design (embed.js + embed-options.js, or
// the cloud script + the npm module). This copy cannot boot onto a core that
// another copy booted: that copy's listeners and widgets live in its own
// closure. So when the shared core is not the one this copy would have
// booted, say so once, instead of leaving the page to a bare "... is not a
// function" or to a feature that does nothing:
// - it lacks methods this copy provides (a 1.x core, or an older release of
//   this major missing a newer method);
// - it reports a different major version, whose methods may behave
//   differently even where the names match;
// - it is an earlier minor release of this major. Every method is there, but
//   not what later releases added without a new one: a 2.0 core does not
//   read data-iframely-options. Patch releases add no features, so a
//   difference in the patch number alone is not reported.
// The text is in every bundle, so it is kept short and leaves the ways out to
// the README.
// Returns whether the core is foreign, the first two cases: one this copy
// leaves alone.
function checkCore(): boolean {
	const missing = CORE_API.filter((name) => typeof iframely[name] !== 'function');
	const theirs: unknown = iframely.LIB_VERSION;
	// A core without a version is 1.x: LIB_VERSION came with 2.0.
	const known = typeof theirs === 'string';
	const otherMajor = known && major(theirs) !== major(LIB_VERSION);
	const foreign = missing.length > 0 || otherMajor;
	const older = known && minor(theirs) < minor(LIB_VERSION);
	if ((foreign || older) && !warned) {
		warned = true;
		const problem = missing.length
			? 'that copy lacks ' + missing.join('(), ') + '()'
			: otherMajor
				? 'that copy is a different major version'
				: 'the page runs without what later releases added';
		console.warn(
			`[iframely] embed.js ${LIB_VERSION} found window.iframely already initialised by embed.js ` +
				`${known ? theirs : '1.x'} and did not start; ${problem}. ` +
				`Load a single copy (omit_script=1): ${SINGLE_COPY}`
		);
	}
	return foreign;
}

function major(version: string): string {
	return version.split('.')[0];
}

// NaN for a version without a minor number, which compares as not older.
function minor(version: string): number {
	return Number(version.split('.')[1]);
}
