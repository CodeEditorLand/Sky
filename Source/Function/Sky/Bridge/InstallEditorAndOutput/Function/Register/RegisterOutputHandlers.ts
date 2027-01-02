/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Register/RegisterOutputHandlers.ts: creates the output readiness gate and registers the seven output channel handlers.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Register/RegisterOutputHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { CreateServiceGate } from "../../../ServiceReadiness.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import HandleOutputAppend from "../Output/HandleOutputAppend.js";
import HandleOutputClear from "../Output/HandleOutputClear.js";
import HandleOutputCreate from "../Output/HandleOutputCreate.js";
import HandleOutputDispose from "../Output/HandleOutputDispose.js";
import HandleOutputHide from "../Output/HandleOutputHide.js";
import HandleOutputReplace from "../Output/HandleOutputReplace.js";
import HandleOutputShow from "../Output/HandleOutputShow.js";

/** Registers the output channel handlers behind the shared readiness gate. */
export default async (Runtime: EditorAndOutputRuntime): Promise<void> => {
	// `InstallSkyBridge` can run before `__CEL_SERVICES__` is published, and
	// `sky:replay-events` emits retained output channels at that moment.
	// Keep the service-side work (channel registration, append/replace/show)
	// until `IOutputService` exists; the in-memory buffer is updated
	// immediately as before. The shared gate owns the FIFO queue, ready-event
	// listeners and bounded retry.
	const Output: OutputRuntime = {
		Dependencies: Runtime.Dependencies,

		OutputGate: CreateServiceGate<any>({
			GetServices: () => ReadCelService(),

			Requires: [CelServiceKey.Output],
		}),
	};

	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.OutputCreate, (Payload: any) =>
		HandleOutputCreate(Output, Payload),
	);

	await Register(SkyEvent.OutputAppend, (Payload: any) =>
		HandleOutputAppend(Output, Payload),
	);

	await Register(SkyEvent.OutputClear, (Payload: any) =>
		HandleOutputClear(Output, Payload),
	);

	await Register(SkyEvent.OutputReplace, (Payload: any) =>
		HandleOutputReplace(Output, Payload),
	);

	await Register(SkyEvent.OutputShow, (Payload: any) =>
		HandleOutputShow(Output, Payload),
	);

	await Register(SkyEvent.OutputDispose, (Payload: any) =>
		HandleOutputDispose(Output, Payload),
	);

	await Register(SkyEvent.OutputHide, HandleOutputHide);
};
