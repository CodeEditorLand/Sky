/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputShow.ts: handles `sky://output/show`: reveals the requested output channel once IOutputService is ready.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputShow
 */

import { OutputShowDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import ShowOutput from "./ShowOutput.js";

/** Handles one `sky://output/show` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const Decoded = OutputShowDTOCodec.decode(Payload);

	if (Decoded.visible === false) return;

	Runtime.OutputGate.WhenReady(() => ShowOutput(Runtime, Decoded));
};
