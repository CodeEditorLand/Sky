/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/SchedulePendingOutputFlush.ts: schedules a bounded 50 ms retry until the pending output for `ID` can be written.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/SchedulePendingOutputFlush
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import FlushPendingOutput from "./FlushPendingOutput.js";

/** Schedules a bounded 50 ms retry until the pending output for `ID` can be written. */
const SchedulePendingOutputFlush = (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
): void => {
	if (!Runtime.PendingOutput.has(ID)) return;

	const Retries = Runtime.PendingOutputRetries.get(ID) ?? 0;

	// ~30 s (600 * 50 ms) gives a slow workbench (or a terminal created
	// before its panel is attached) time to expose xterm.raw. The buffer
	// is kept after the budget, so later output or instance wiring can
	// still drain it.
	if (Retries >= 600) return;

	Runtime.PendingOutputRetries.set(ID, Retries + 1);

	ScheduleTimeout(
		SystemClock,

		() => {
			if (!FlushPendingOutput(Runtime, ID))
				SchedulePendingOutputFlush(Runtime, ID);
		},

		50,
	);
};

export default SchedulePendingOutputFlush;
