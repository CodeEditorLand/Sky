/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/SkyBridgeHydratedModules.ts: DOM-bridge factories hydrated concurrently at install time.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/SkyBridgeHydratedModules
 */

import type ApplyHTMLToWebView from "../../../ApplyHTMLToWebView.js";

import type Notification from "../../../Notification.js";

import type Progress from "../../../Progress.js";

/** DOM-bridge factories hydrated concurrently by the install pass. */
export default interface SkyBridgeHydratedModules {
	/** Progress show operation. */
	ShowProgress: ReturnType<typeof Progress>["Show"];

	/** Progress update operation. */
	UpdateProgress: ReturnType<typeof Progress>["Update"];

	/** Progress dismiss operation. */
	DismissProgress: ReturnType<typeof Progress>["Dismiss"];

	/** Bound notification toast function. */
	ShowNotification: ReturnType<typeof Notification>;

	/** HTML applier for parked webviews. */
	ApplyHTMLToWebView: typeof ApplyHTMLToWebView;
}
