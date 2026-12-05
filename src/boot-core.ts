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
		if (!warnIfForeignCore()) {
			warnIfOlderCore();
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
	bootWidgetClick();
	bootWidgetOptions();
	bootDeprecated();

	iframely.trigger('init');
	return true;
}

let warnedForeignCore = false;

// Several bundles share one core by design (embed.js + embed-options.js, or
// the cloud script + the npm module). This copy cannot boot onto a core that
// another copy booted: that copy's listeners and widgets live in its own
// closure. So when the shared core is not one this copy can rely on, say so
// once instead of leaving the page to a bare "... is not a function":
// - it lacks methods this copy provides (a 1.x core, typically the cloud
//   embed.js that Iframely API embed codes append, or an older release of
//   this major missing a newer method);
// - or it reports a different major version, whose methods may behave
//   differently even where the names match.
// Returns whether the core is such a one.
function warnIfForeignCore(): boolean {
	const missing = CORE_API.filter((name) => typeof iframely[name] !== 'function');
	const theirs: unknown = iframely.LIB_VERSION;
	const otherMajor = typeof theirs === 'string' && major(theirs) !== major(LIB_VERSION);
	if (!missing.length && !otherMajor) {
		return false;
	}
	if (warnedForeignCore) {
		return true;
	}
	warnedForeignCore = true;
	const owner =
		typeof theirs === 'string' ? 'embed.js ' + theirs : 'an embed.js without LIB_VERSION (1.x)';
	const problem = missing.length
		? 'its core lacks ' +
			missing.map((name) => name + '()').join(', ') +
			', so calls to them will fail'
		: 'it is a different major version, so its methods may not behave as this version documents';
	console.warn(
		`[iframely] embed.js ${LIB_VERSION} found window.iframely already initialised by ${owner} ` +
			`and did not start; ${problem}. ${SINGLE_COPY}`
	);
	return true;
}

const SINGLE_COPY =
	'Load a single copy: remove the other <script src=".../embed.js"> ' +
	'(request API embed codes with omit_script=1) or load this one first.';

let warnedOlderCore = false;

// A core of this major from an earlier minor release has every method this
// copy looks for, so it passes the check above, and yet it runs the page
// without what the later releases added: a 2.0 core does not read
// data-iframely-options. Said once. Patch releases add no features, so a
// difference in the patch number alone is not reported.
function warnIfOlderCore(): void {
	const theirs: unknown = iframely.LIB_VERSION;
	if (warnedOlderCore || typeof theirs !== 'string' || !(minor(theirs) < minor(LIB_VERSION))) {
		return;
	}
	warnedOlderCore = true;
	console.warn(
		`[iframely] embed.js ${LIB_VERSION} found window.iframely already initialised by embed.js ${theirs} ` +
			`and did not start; the page runs ${theirs}, without what later releases added ` +
			`(see CHANGELOG.md). ${SINGLE_COPY}`
	);
}

function major(version: string): string {
	return version.split('.')[0];
}

// NaN for a version without a minor number, which compares as not older.
function minor(version: string): number {
	return Number(version.split('.')[1]);
}
