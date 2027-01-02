/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Decoration/HandleDecorationSetRanges.ts: applies `sky://decorations/set-ranges` batches to matching editor controls.
 *
 * @module Bridge/InstallEditorOperations/Function/Decoration/HandleDecorationSetRanges
 */

import RecordDiagnostic, { DiagnosticEvent } from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- setDecorations (apply ranges to a decoration type) ----
// Mountain emits this when an extension calls
// `editor.setDecorations(type, ranges)`. We route each entry to
// ICodeEditorService → find editor by URI →
// `editor.setDecorationsByType("ext", key, ranges)`. The payload is
// `{ batch: [{ decorationTypeKey, uri, rangesOrOptions }] }`.
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const { GetServices } = Runtime.Dependencies;
	// Stock renderer `MainThreadEditors` already applies the raw
	// `$trySetDecorations` / `$trySetDecorationsFast` ranges under native
	// RPC. Applying the same ranges here would paint every decoration twice
	// and race the stock owner's removal. Keep the handler for non-native
	// shells only.
	if (SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;

	const CodeEditorService = ReadCelService<any>(
		CelServiceKey.CodeEditorService,
		GetServices(),
	);

	const Entries: any[] = Array.isArray(Payload?.batch)
		? Payload.batch
		: [Payload];

	for (const Entry of Entries) {
		try {
			const Key = Entry?.decorationTypeKey;

			const URI = Entry?.uri;

			const RangesOrOptions = Entry?.rangesOrOptions ?? [];

			if (!Key || !URI) continue;

			const Editors: any[] =
				CodeEditorService?.listCodeEditors?.() ?? [];

			let Matched = false;

			for (const Ed of Editors) {
				try {
					// Full-URI equality only - suffix matching bled
					// decorations into unrelated editors that merely
					// share a basename (e.g. every `index.ts`).
					if (Ed?.getModel?.()?.uri?.toString?.() !== URI) {
						continue;
					}

					Matched = true;

					// Monaco's CodeEditor exposes `setDecorationsByType
					// (description, decorationTypeKey, decorations)` -
					// the form that resolves styling against the
					// type registered through `registerDecorationType`.
					// The earlier `editor.setDecorations(key, ranges)`
					// call hit a different API (the deprecated
					// `editor.setDecorations` no longer exists on
					// current Monaco), so decorations silently dropped.
					// "ext" matches the description we registered in
					// `InstallTasksAndDecorations.ts`.
					if (typeof Ed.setDecorationsByType === "function") {
						Ed.setDecorationsByType(
							"ext",

							Key,

							RangesOrOptions,
						);
					} else if (typeof Ed.setDecorations === "function") {
						// Older Monaco fallback - kept for graceful
						// degradation, but the registered-type path
						// above is what production paint relies on.
						Ed.setDecorations(Key, RangesOrOptions);
					}
				} catch {
					/* skip bad editor */
				}
			}

			if (!Matched) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[SkyBridge] decoration/set-ranges: no editor matches ${URI}`,

					{
						Source: "InstallEditorOperations.ts:455",
						Tag: "sky-bridge",
					},
				);
			}
		} catch {
			/* skip bad entry */
		}
	}
};
