/**
 * # Sky/Source/Shell/RouteShell/Derive/WorkbenchCapabilityOf.ts: per-variant workbench feature cells.
 *
 * @module Shell/RouteShell/Derive/WorkbenchCapabilityOf
 *
 * ## Contract
 *
 * - `WorkbenchCapabilityOf(Variant) -> WorkbenchCapability`: the one typed source for
 *   the workbench web configuration's `enableWorkspaceTrust` and `settingsSyncOptions`
 *   flags; every shell page renders its `data-settings` from this row instead of
 *   repeating literal booleans.
 * - `WorkspaceTrust` is `Stock` for every shell variant: the shell enables the stock
 *   `enableWorkspaceTrust` option (`Shell/Mountain`, `Shell/Browser`,
 *   `Shell/BrowserProxy`, `Shell/Electron`, `pages/index.astro`) and the upstream
 *   `security.workspace.trust.enabled` default (`true`) applies; the Node shell is the
 *   upstream server template whose `webClientServer` emits
 *   `enableWorkspaceTrust: !args['disable-workspace-trust']` (default true). The
 *   Mountain `Environment::Workspace::WorkspaceProvider::Trust` owner persists and
 *   prompts the extension-API effect path.
 * - `SettingsSync` is `Stock` for every shell variant: the Land sync store backend
 *   (`Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/UserData/UserDataSync.rs`
 *   store protocol at `<FiddeeRoot>/sync/store` or `LAND_SYNC_STORE_URL`) answers the
 *   upstream `UserDataSyncStoreClient` protocol, and `Element/Sky/Public/product.json`
 *   sets `configurationSync.store.url` to `fiddee://sync-store` with the
 *   `fiddee-account` authentication provider; the Tauri shells resolve the store URL to
 *   the Land store in Mountain (`UserDataSync::State`). Browser and Node shells run the
 *   stock in-renderer engine and contact `configurationSync.store.url` directly, so
 *   their store server is a separate transport gap (recorded in task-57 RESULT).
 * - `MUST` stay truthful: a `Disabled` cell never enables the workbench flow and a
 *   `Stock` cell always enables it.
 *
 * ## Limits
 *
 * - Does not implement the sync store or the shared-process engine; it exposes the
 *   capability cell so the enablement switch has one owner.
 */

import type Variant from "../Type/Variant.js";

import type WorkbenchCapability from "../Type/WorkbenchCapability.js";

const SettingsSyncReasonOf = (Variant: Variant): string => {
	if (Variant === "Node") {
		return (
			"the upstream webClientServer enables settingsSyncOptions only for non-built " +
			"builds with --enable-sync; the Land store is not served over HTTP yet"
		);
	}

	return "";
};

export default (Variant: Variant): WorkbenchCapability => ({
	WorkspaceTrust: "Stock",

	SettingsSync: "Stock",

	SettingsSyncReason: SettingsSyncReasonOf(Variant),
});
