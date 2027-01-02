/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/ReportProviderError.ts: records an explicit provider error and logs it; never throws.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/ReportProviderError
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Records an explicit provider error and logs it; never throws. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Key: string,
	Message: string,
): void => {
	try {
		Runtime.ProviderErrors.set(Key, Message);

		const Previous = Runtime.ProviderStates.get(Key);

		Runtime.ProviderStates.set(Key, {
			error: Message,
			phase: Previous?.phase ?? "ProviderRegistered",
		});

		console.warn(`[Sky][terminal-provider] ${Message}`);
	} catch {
		/* swallow */
	}
};
