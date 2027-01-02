/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireTerminalTracking.ts: wires both active-terminal and extension-instance tracking.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireTerminalTracking
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../../Services.Registry.js";

import WireActiveTerminalTracking from "./WireActiveTerminalTracking.js";

import WireTerminalInstanceTracking from "./WireTerminalInstanceTracking.js";

import RefreshTerminalProviders from "../../Provider/Refresh/RefreshTerminalProviders.js";

import ScheduleTerminalProviderRefresh from "../../Provider/Refresh/ScheduleTerminalProviderRefresh.js";

/** Wire both active-terminal and extension-instance tracking. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	WireActiveTerminalTracking(Runtime);

	WireTerminalInstanceTracking(Runtime);

	void RefreshTerminalProviders(Runtime);

	ScheduleTerminalProviderRefresh(Runtime);

	try {
		ReadCelService(
			CelServiceKey.TerminalProfile,
		)?.onDidChangeAvailableProfiles?.(() => {
			ScheduleTerminalProviderRefresh(Runtime);
		});
	} catch {
		/* swallow - ITerminalProfileService may not expose the event */
	}
};
