/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/PublishTerminalProviderState.ts: publishes the provider state machine and refresh hook for diagnostics.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/PublishTerminalProviderState
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import RefreshTerminalProviders from "../Refresh/RefreshTerminalProviders.js";

/** Publishes the provider state machine and refresh hook for diagnostics. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	try {
		(globalThis as any).__CEL_TERMINAL_PROVIDER_STATE__ = {
			errors: Runtime.ProviderErrors,

			refresh: () => RefreshTerminalProviders(Runtime),

			states: Runtime.ProviderStates,
		};
	} catch {
		/* swallow */
	}
};
