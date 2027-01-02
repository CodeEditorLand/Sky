/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/InstallTerminalTracking.ts: wires terminal tracking immediately when the terminal service exists, else once services are ready.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/InstallTerminalTracking
 */

import { OnServicesReady } from "../../../../ServiceReadiness.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import WireTerminalTracking from "./WireTerminalTracking.js";

/** Wires terminal tracking immediately when the terminal service exists, else once services are ready. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	if (ReadCelService(CelServiceKey.Terminal)) {
		WireTerminalTracking(Runtime);
	} else {
		OnServicesReady(() => WireTerminalTracking(Runtime));
	}
};
