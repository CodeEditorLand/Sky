/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Register/RegisterDecorationChannels.ts: registers the decoration change, create-type and dispose-type channels.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Register/RegisterDecorationChannels
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type { Handler } from "../../../Relay.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";

import HandleDecorationCreate from "../Handler/HandleDecorationCreate.js";

import HandleDecorationDispose from "../Handler/HandleDecorationDispose.js";

import HandleDecorationsChanged from "../Handler/HandleDecorationsChanged.js";

/** Register the decoration refresh, create-type and dispose-type handlers. */
const RegisterDecorationChannels = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,
	Runtime: DecorationRuntime,
): Promise<void> => {
	await Register(SkyEvent.DecorationsChanged, HandleDecorationsChanged);

	// `sky://task/execute` and `sky://task/terminate` were dead channels: their
	// only emitters were the legacy unreachable typed gRPC handlers under
	// `RPC/CocoonService/Task/`, while the live Track task flow executes
	// local/reverse tasks in Mountain and reports completion through
	// `sky://task/completed` (relayed by `InstallDeadChannelListeners`). Both
	// listeners were removed together with their SkyEvent entries and catalog
	// rows; every catalog row now has a live emitter and every listener a
	// producer. Workbench-started tasks through `ITaskService` are forwarded
	// to Cocoon by `InstallTaskService.ts` and emit `sky://task/completed`
	// themselves; Mountain's own task registry still does not track them.

	// sky://workspace/applyEdit and sky://window/showTextDocument have real
	// handlers in InstallEditorAndOutput.ts that wire BulkEditService and
	// EditorService. Registering SimpleRelays here caused double-handling:
	// both the DOM relay and the real handler fired on every Mountain emit.

	await Register(
		SkyEvent.DecorationCreateTextEditorDecorationType,

		(Payload: any) => HandleDecorationCreate(Runtime, Payload),
	);

	await Register(
		SkyEvent.DecorationDisposeTextEditorDecorationType,

		(Payload: any) => HandleDecorationDispose(Runtime, Payload),
	);
};

export default RegisterDecorationChannels;
