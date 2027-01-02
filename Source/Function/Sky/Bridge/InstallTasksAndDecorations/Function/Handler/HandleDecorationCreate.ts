/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationCreate.ts: registers editor decoration types from `sky://decoration/createTextEditorDecorationType` payloads.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationCreate
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";

import DispatchDecorationBatch from "../Decoration/DispatchDecorationBatch.js";

/**
 * Editor decorations - real workbench `ICodeEditorService.registerDecorationType`
 * call. The previous DOM-event-only relay was inert: the workbench never
 * learned the decoration type existed, so when `setDecorationsByType` was
 * later called with the same key, Monaco's renderer had no styling registered
 * and silently rendered nothing. Every extension that uses
 * `createTextEditorDecorationType` (ESLint squiggles, GitLens current-line
 * blame, Error Lens inline messages, Continue inline completions) appeared
 * to no-op.
 *
 * Real registration: pull `ICodeEditorService` from `__CEL_SERVICES__`,
 * call `registerDecorationType("ext", key, options)`. The "ext" description
 * is the standard MainThreadCodeEditors marker so workbench code paths that
 * inspect the parentTypeKey still recognise these as extension-origin.
 */
const HandleDecorationCreate = (
	Runtime: DecorationRuntime,
	Payload: any,
): void => {
	if (Runtime.NativeExtensionHostOwnsDecorations) {
		DispatchDecorationBatch("cel:decoration:create", Payload);

		return;
	}

	// Batch may carry many decoration registrations in one tick.
	const Entries: any[] = Array.isArray(Payload?.batch)
		? Payload.batch
		: [Payload];

	const CodeEditor = ReadCelService<any>(CelServiceKey.CodeEditor);

	if (!CodeEditor?.registerDecorationType) {
		DispatchDecorationBatch("cel:decoration:create", Payload);

		return;
	}

	for (const Entry of Entries) {
		try {
			const Key = String(Entry?.key ?? "");

			if (!Key) continue;

			CodeEditor.registerDecorationType(
				"ext",

				Key,

				Entry?.options ?? {},
			);
		} catch {
			/* swallow per-entry - one bad reg mustn't kill the rest */
		}
	}

	DispatchDecorationBatch("cel:decoration:create", Payload);
};

export default HandleDecorationCreate;
