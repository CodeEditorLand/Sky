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
 * - `SettingsSync` is `Disabled` for every shell variant in this pass, with a reason
 *   that names the missing backend: the Tauri shells run the desktop workbench whose
 *   stock userDataSync engine lives in the upstream shared process, which Land does
 *   not host; browser shells have the stock in-renderer engine but no sync store
 *   server; `Element/Sky/Public/product.json` keeps `configurationSync.store: null`.
 *   The existing local snapshot owner
 *   (`Environment::Workspace::SynchronizationProvider`) persists one local user-data
 *   snapshot and is not a sync store.
 * - `MUST` stay truthful: a `Disabled` cell never enables the workbench flow and a
 *   `Stock` cell always enables it.
 *
 * ## Limits
 *
 * - Does not implement the sync store or the shared-process engine; it exposes the
 *   capability cell so the enablement switch has one owner when that backend lands.
 */

import type Variant from "../Type/Variant.js";

import type WorkbenchCapability from "../Type/WorkbenchCapability.js";

const SettingsSyncReasonOf = (Variant: Variant): string => {
	if (Variant === "Node") {
		return (
			"no Land sync store backend: the upstream webClientServer enables " +
			"settingsSyncOptions only for non-built builds with --enable-sync and " +
			"Element/Sky/Public/product.json configurationSync.store is null"
		);
	}

	if (Variant === "Electron" || Variant === "Bundled/Electron") {
		return (
			"no Land sync store backend: Element/Sky/Public/product.json " +
			"configurationSync.store is null and this shell runs the desktop workbench " +
			"whose stock userDataSync engine lives in the upstream shared process, " +
			"which Land does not host"
		);
	}

	return (
		"no Land sync store backend: Element/Sky/Public/product.json " +
		"configurationSync.store is null; the stock in-renderer userDataSync engine " +
		"has no sync store server"
	);
};

export default (Variant: Variant): WorkbenchCapability => ({
	WorkspaceTrust: "Stock",

	SettingsSync: "Disabled",

	SettingsSyncReason: SettingsSyncReasonOf(Variant),
});
