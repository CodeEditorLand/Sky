/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/PruneProviderFamily.ts: disposes and forgets workbench providers in one family no longer registered by Cocoon.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/PruneProviderFamily
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Disposes and forgets workbench providers in one family that are no longer registered by Cocoon. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,

	Prefix: string,

	Seen: globalThis.Set<string>,
): void => {
	for (const [Key, Disposable] of [
		...Runtime.ProviderDisposables.entries(),
	]) {
		if (!Key.startsWith(Prefix) || Seen.has(Key)) continue;

		try {
			Disposable?.dispose?.();
		} catch {
			/* swallow */
		}

		Runtime.ProviderDisposables.delete(Key);

		Runtime.ProviderStates.delete(Key);

		Runtime.ProviderErrors.delete(Key);
	}

	if (Prefix === "profile:") {
		for (const [Key, Disposable] of [...Runtime.ProfileEntries.entries()]) {
			if (Seen.has(Key)) continue;

			try {
				Disposable?.dispose?.();
			} catch {
				/* swallow */
			}

			Runtime.ProfileEntries.delete(Key);
		}
	}
};
