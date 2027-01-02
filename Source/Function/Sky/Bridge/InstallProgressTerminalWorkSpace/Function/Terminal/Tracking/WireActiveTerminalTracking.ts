/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireActiveTerminalTracking.ts: subscribes to active-terminal changes so `localPty:setActive` follows tab switches; swallows every error.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireActiveTerminalTracking
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import InvokeMountainWithRetry from "../../Bridge/InvokeMountainWithRetry.js";
import RefreshTerminalProviders from "../../Provider/Refresh/RefreshTerminalProviders.js";

/** Subscribe to active-terminal changes so `localPty:setActive` follows tab switches; swallows every error. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	// Stock `MainThreadTerminalService` owns `$acceptActiveTerminalChanged`
	// on the native path; Sky's `localPty:setActive` relay is fallback only.
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	try {
		const TerminalSvc = ReadCelService(CelServiceKey.Terminal);

		if (!TerminalSvc?.onDidChangeActiveInstance) {
			return;
		}

		TerminalSvc.onDidChangeActiveInstance((Instance) => {
			try {
				void InvokeMountainWithRetry("localPty:setActive", [
					typeof Instance?.instanceId === "number"
						? (Runtime.HostIDByInstanceID.get(
								Instance.instanceId,
							) ?? Instance.instanceId)
						: (null satisfies number | null),
				]);
			} catch {
				/* swallow - never let tracking break the terminal */
			}

			void RefreshTerminalProviders(Runtime);
		});
	} catch {
		/* swallow - ITerminalService may not be populated yet */
	}
};
