/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ApplyTextEdits/HandleEditorApplyTextEdits.ts: handles `sky://editor/apply-text-edits`: applies `{ uri, edits }` through matching editors, BulkEdit, or direct model edits.
 *
 * @module Bridge/InstallEditorOperations/Function/ApplyTextEdits/HandleEditorApplyTextEdits
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";
import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import CanonicalResourceKey from "./CanonicalResourceKey.js";
import ConvertEditsToOperations from "./ConvertEditsToOperations.js";
import ReadResourceText from "./ReadResourceText.js";

// ---- editor.edit() text mutations ----
// Mountain emits this when an extension calls `editor.edit(cb)`.
// Payload: `{ uri, edits: [{range, text}] }`.
export default async (
	Runtime: EditorOperationsRuntime,
	Payload: any,
): Promise<void> => {
	const { GetServices } = Runtime.Dependencies;

	// Stock renderer `MainThreadTextEditors` already applies the raw
	// `$tryApplyEdits` / `$tryInsertSnippet` mutations under native RPC.
	// A stamped ext-host duplicate would insert the text twice and corrupt
	// version/undo state, so drop it. Mountain/Wind-origin and legacy
	// unstamped frames still apply here with the real editor result.
	if (
		ShouldYieldToStockRenderer(
			Payload,

			SkyEditorOperationsAdapter.EffectPolicy,

			SkyEditorOperationsAdapter.NativeExtensionHostOwns(),
		)
	)
		return;

	const Services: any = GetServices() as any;

	const CodeEditorService =
		ReadCelService<any>(CelServiceKey.CodeEditorService, Services) ??
		ReadCelService<any>(CelServiceKey.CodeEditor, Services);

	const URI = Payload?.uri;

	const Edits: any[] = Array.isArray(Payload?.edits) ? Payload.edits : [];

	if (!URI || !Edits.length) return;

	const Operations = ConvertEditsToOperations(Edits);

	if (!Operations.length) return;

	const WantedText = ReadResourceText(URI);

	const WantedKey = CanonicalResourceKey(Services, URI);

	let Models: any[] = [];

	try {
		Models =
			ReadCelService<any>(
				CelServiceKey.Models,

				Services,
			)?.getModels?.() ?? [];
	} catch {
		Models = [];
	}

	let Model: any = null;

	for (const Candidate of Models) {
		try {
			if (
				String(Candidate?.uri ?? "") === WantedText ||
				(WantedKey &&
					CanonicalResourceKey(Services, Candidate?.uri) ===
						WantedKey)
			) {
				Model = Candidate;

				break;
			}
		} catch {
			/* skip candidate */
		}
	}

	let Applied = false;

	const Editors: any[] = CodeEditorService?.listCodeEditors?.() ?? [];

	for (const Ed of Editors) {
		try {
			let EditorText = "";

			let EditorKey = "";

			try {
				EditorText = String(Ed?.getModel?.()?.uri ?? "");

				EditorKey = CanonicalResourceKey(
					Services,
					Ed?.getModel?.()?.uri,
				);
			} catch {
				continue;
			}

			if (EditorText !== WantedText && EditorKey !== WantedKey) continue;

			if (typeof Ed.executeEdits !== "function") continue;

			if (Ed.executeEdits("extension-host", Operations) !== false) {
				Applied = true;

				break;
			}
		} catch {
			/* try the next editor or the model fallback */
		}
	}

	// `executeEdits` returns false when the editor is read-only or detached,
	// and a canonical-only match may miss the editor list. Fall back to the
	// same flat ResourceTextEdit path that `sky://editor/applyEdits` uses.
	let Resource: any = Model?.uri ?? null;

	if (!Resource) {
		try {
			if (
				typeof ReadCelService<any>(CelServiceKey.URI, Services)
					?.revive === "function"
			) {
				Resource = Services.URI.revive({
					authority: URI?.authority ?? URI?._authority ?? "",

					fragment: URI?.fragment ?? URI?._fragment ?? "",

					path: URI?.path ?? URI?._path ?? "",

					query: URI?.query ?? URI?._query ?? "",

					scheme: URI?.scheme ?? URI?._scheme ?? "file",
				});
			}
		} catch {
			Resource = null;
		}
	}

	if (
		!Applied &&
		Resource &&
		typeof ReadCelService<any>(CelServiceKey.BulkEdit, Services)?.apply ===
			"function"
	) {
		try {
			const Result = await Services.BulkEdit.apply(
				Operations.map((Operation: any) => ({
					resource: Resource,

					textEdit: {
						range: Operation.range,

						text: Operation.text,
					},
				})),
			);

			Applied =
				Result &&
				typeof Result === "object" &&
				typeof Result.isApplied === "boolean"
					? Result.isApplied
					: Result === false
						? false
						: true;
		} catch {
			Applied = false;
		}
	}

	if (!Applied && Model && typeof Model.applyEdits === "function") {
		try {
			Model.applyEdits(Operations);

			Applied = true;
		} catch {
			Applied = false;
		}
	}

	if (!Applied) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[SkyBridge] editor/apply-text-edits: no editor matches ${WantedText || URI}`,

			{
				Source: "InstallEditorOperations.ts:786",
				Tag: "sky-bridge",
			},
		);
	}
};
