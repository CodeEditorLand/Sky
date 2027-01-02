/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationDispose.ts: disposes editor decoration types from `sky://decoration/disposeTextEditorDecorationType` payloads.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationDispose
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";

import DispatchDecorationBatch from "../Decoration/DispatchDecorationBatch.js";

/** Dispose per-entry editor decoration types and relay the DOM mirror. */
const HandleDecorationDispose = (
	Runtime: DecorationRuntime,
	Payload: any,
): void => {
	if (Runtime.NativeExtensionHostOwnsDecorations) {
		DispatchDecorationBatch("cel:decoration:dispose", Payload);

		return;
	}

	const Entries: any[] = Array.isArray(Payload?.batch)
		? Payload.batch
		: [Payload];

	const CodeEditor = ReadCelService<any>(CelServiceKey.CodeEditor);

	if (CodeEditor?.removeDecorationType) {
		for (const Entry of Entries) {
			try {
				const Key = String(Entry?.key ?? "");

				if (Key) CodeEditor.removeDecorationType(Key);
			} catch {
				/* swallow */
			}
		}
	}

	DispatchDecorationBatch("cel:decoration:dispose", Payload);
};

export default HandleDecorationDispose;
