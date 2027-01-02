/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/MountainEffect.ts: runs one Mountain Track effect through `DispatchFrontendCommand`
 *
 * @module Bridge/InstallTests/Function/Bridge/MountainEffect
 */

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/**
 * Runs one Mountain Track effect through `DispatchFrontendCommand` (the same
 * route Sky's SCM bridge uses). Returns `{ ok: false }` when no Tauri invoke is
 * available or the effect is rejected so callers can fall back to a direct
 * Cocoon notification.
 */
const MountainEffect = async (
	Command: string,

	Argument: unknown,
): Promise<{ ok: boolean; value?: any }> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return { ok: false };

		return {
			ok: true,

			value: await Call("DispatchFrontendCommand", {
				Argument,

				Command,

				argument: Argument,

				command: Command,
			}),
		};
	} catch {
		return { ok: false };
	}
};

export default MountainEffect;
