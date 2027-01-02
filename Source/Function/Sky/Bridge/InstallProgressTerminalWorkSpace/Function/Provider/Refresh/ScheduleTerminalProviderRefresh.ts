/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Refresh/ScheduleTerminalProviderRefresh.ts: schedules one coalesced provider refresh after registration churn.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Refresh/ScheduleTerminalProviderRefresh
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import RefreshTerminalProviders from "./RefreshTerminalProviders.js";

/** Schedules one coalesced provider refresh after registration churn. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	try {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		if (Runtime.ProviderRefreshScheduled) return;

		Runtime.ProviderRefreshScheduled = true;

		queueMicrotask(() => {
			Runtime.ProviderRefreshScheduled = false;

			void RefreshTerminalProviders(Runtime);
		});
	} catch {
		/* swallow */
	}
};
