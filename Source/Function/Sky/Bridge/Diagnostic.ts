/**
 * @module Function/Sky/Bridge/Diagnostic
 * @description
 * Fire-and-forget diagnostic line into Mountain's dev-log sink
 * (`diagnostic:log` via `MountainIPCInvoke`). One helper for the `ToMountain`
 * copies the bridge installers carried.
 */

import { InvokeMountain } from "../../Polyfill/Tauri.js";

/** Send a diagnostic line to Mountain; never throws, never awaits. */
export function ToMountain(
	Tag: string,
	Message: string,
	...Extras: unknown[]
): void {
	try {
		void InvokeMountain("diagnostic:log", [
			Tag,
			Message,
			...Extras,
		]).catch(() => {});
	} catch {
		/* swallow */
	}
}

export default ToMountain;
