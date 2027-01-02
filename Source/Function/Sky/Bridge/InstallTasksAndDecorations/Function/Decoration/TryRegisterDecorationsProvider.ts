/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/TryRegisterDecorationsProvider.ts: retries decoration provider registration on a bounded 500 ms timer until the service is exposed.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/TryRegisterDecorationsProvider
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";
import RegisterDecorationsProvider from "./RegisterDecorationsProvider.js";

/** Attempt to register the decoration provider, retrying up to ten times at 500 ms. */
const TryRegisterDecorationsProvider = (
	Runtime: DecorationRuntime,

	Attempt: number,
): void => {
	if (RegisterDecorationsProvider(Runtime)) return;

	if (Attempt < 10) {
		ScheduleTimeout(
			SystemClock,

			() => TryRegisterDecorationsProvider(Runtime, Attempt + 1),

			500,
		);
	}
};

export default TryRegisterDecorationsProvider;
