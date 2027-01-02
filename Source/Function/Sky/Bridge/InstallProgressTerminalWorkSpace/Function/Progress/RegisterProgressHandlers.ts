/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/RegisterProgressHandlers.ts: registers the nine progress and notification-progress channels.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/RegisterProgressHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import HandleProgressEnd from "./HandleProgressEnd.js";
import HandleProgressStart from "./HandleProgressStart.js";
import HandleProgressUpdate from "./HandleProgressUpdate.js";

/** Registers the nine progress and notification-progress channels. */
export default async (
	Runtime: ProgressTerminalWorkSpaceRuntime,
): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.ProgressStart, (Raw: unknown) =>
		HandleProgressStart(Runtime, Raw),
	);

	// Mountain's `ProgressBegin` (`sky://progress/begin`) carries
	// `{ id, location, title, cancellable }`; the location is ignored.
	await Register(SkyEvent.ProgressBegin, (Raw: unknown) =>
		HandleProgressStart(Runtime, Raw),
	);

	await Register(SkyEvent.ProgressUpdate, (Raw: unknown) =>
		HandleProgressUpdate(Runtime, Raw),
	);

	// Mountain's `ProgressReport` (`sky://progress/report`) carries
	// `{ id, increment, message }` and reports into the same entry.
	await Register(SkyEvent.ProgressReport, (Raw: unknown) =>
		HandleProgressUpdate(Runtime, Raw),
	);

	await Register(SkyEvent.ProgressComplete, (Raw: unknown) =>
		HandleProgressEnd(Runtime, Raw),
	);

	// `sky://progress/end` is a separate SkyEvent (SkyEvent::ProgressEnd)
	// emitted by Mountain's Wind-IPC progress handlers. Without this handler
	// Wind-initiated progress bars never dismiss in Sky.
	await Register(SkyEvent.ProgressEnd, (Raw: unknown) =>
		HandleProgressEnd(Runtime, Raw),
	);

	// Mountain's notification progress channels carry the same payload shapes
	// (`{ id, title, cancellable }`, `{ id, increment, message }`, `{ id }`);
	// route them into the workbench progress handlers instead of the plain
	// DOM relays that previously lived in `InstallSimpleRelays`.
	await Register(SkyEvent.NotificationProgressBegin, (Raw: unknown) =>
		HandleProgressStart(Runtime, Raw),
	);

	await Register(SkyEvent.NotificationProgressUpdate, (Raw: unknown) =>
		HandleProgressUpdate(Runtime, Raw),
	);

	await Register(SkyEvent.NotificationProgressEnd, (Raw: unknown) =>
		HandleProgressEnd(Runtime, Raw),
	);
};
