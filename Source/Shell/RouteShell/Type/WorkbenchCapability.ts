/**
 * # Sky/Source/Shell/RouteShell/Type/WorkbenchCapability.ts: per-variant workbench feature cells.
 *
 * @module Shell/RouteShell/Type/WorkbenchCapability
 */

/** One workbench feature capability cell baked into the workbench web configuration. */
type WorkbenchCapability = {
	/** Workspace trust runs through the stock workbench trust flow. */
	readonly WorkspaceTrust: "Stock" | "Disabled";

	/** Settings Sync runs through the stock workbench user-data-sync flow. */
	readonly SettingsSync: "Stock" | "Disabled";

	/** Why the Settings Sync cell is Disabled; empty when it is Stock. */
	readonly SettingsSyncReason: string;
};

export type { WorkbenchCapability as default };
