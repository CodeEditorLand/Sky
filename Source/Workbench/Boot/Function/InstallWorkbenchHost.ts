/**
 * # Sky/Source/Workbench/Boot/Function/InstallWorkbenchHost.ts: installs the route-selected host seam before boot.
 *
 * @module Workbench/Boot/Function/InstallWorkbenchHost
 */

/** Install the route-selected host seam before the workbench boots. */
export default async (): Promise<void> => {
	try {
		const { default: InstallHost } = await import(
			"../../../Function/Sky/Bridge/Function/InstallHost.js"
		);

		InstallHost();
	} catch {
		/* the Tauri accessor fallback below still lets a Tauri page boot */
	}
};
