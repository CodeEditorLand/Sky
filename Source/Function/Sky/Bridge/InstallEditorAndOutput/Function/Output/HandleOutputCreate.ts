/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputCreate.ts: handles `sky://output/create`: registers the in-memory channel buffer and re-applies once IOutputService is ready.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputCreate
 */

import { OutputCreateDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

/** Handles one `sky://output/create` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const { GetOrCreateChannel } = Runtime.Dependencies;

	const Decoded = OutputCreateDTOCodec.decode(Payload);

	const ID = Decoded.id;

	const Name = Decoded.name || ID;

	if (!ID) return;

	GetOrCreateChannel(ID, Name);

	Runtime.OutputGate.WhenReady(() => {
		GetOrCreateChannel(ID, Name);
	});
};
