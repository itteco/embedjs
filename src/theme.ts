import iframely from './iframely.js';
import * as messaging from './messaging.js';
import * as utils from './utils.js';

function setThemeInIframe(iframe: HTMLIFrameElement, theme: string): void {
	messaging.postMessage(
		{
			method: 'setTheme',
			data: theme
		},
		'*',
		iframe.contentWindow
	);
}

// An embed whose link set a theme of its own (data-iframely-options) keeps it:
// the theme of the page or of a container is for the embeds without one. Only
// setTheme(theme, iframe) on that iframe changes it.
function setThemeInAllIframes(parent: Document | Element, theme: string): void {
	const iframes = parent.getElementsByTagName('iframe');
	for (let i = 0; i < iframes.length; i++) {
		if (!utils.hasOwnTheme(iframes[i])) {
			setThemeInIframe(iframes[i], theme);
		}
	}
}

export function boot(): void {
	iframely.setTheme = (theme, container?: Element) => {
		if (theme && iframely.SUPPORTED_THEMES.indexOf(theme) > -1) {
			if (container) {
				if (container.tagName === 'IFRAME') {
					setThemeInIframe(container as HTMLIFrameElement, theme);
				} else {
					setThemeInAllIframes(container, theme);
				}
			} else {
				// Send get param to next iframes.
				iframely.configure({
					theme: theme
				});
				setThemeInAllIframes(document, theme);
				iframely.trigger('set-theme', theme);
			}
		} else {
			console.warn(
				'Using iframely.setTheme with not supported theme: "' +
					theme +
					'". Supported themes are: ' +
					iframely.SUPPORTED_THEMES.join(', ')
			);
		}
	};
}
