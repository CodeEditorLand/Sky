/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/RevealRange/HandleEditorRevealRange.ts: handles `sky://editor/reveal-range` by revealing the Monaco range on the matching editor.
 *
 * @module Bridge/InstallEditorOperations/Function/RevealRange/HandleEditorRevealRange
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- editor.revealRange - scroll Monaco to a range ----
// Mountain emits this when an extension calls
// `editor.revealRange(range, revealType)`.
// Payload: `{ uri, range: {startLineNumber, startColumn,
// endLineNumber, endColumn}, revealType }`, or a 0-based
// `range.start`/`range.end` fallback.
// RevealType enum: 0=Simple, 1=Center, 2=CenterIfOutsideViewport,
// 3=NearTop, 4=NearTopIfOutsideViewport
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const { GetServices } = Runtime.Dependencies;

	const Services = GetServices();

	const CodeEditorService = ReadCelService<any>(
		CelServiceKey.CodeEditorService,

		Services,
	);

	if (!CodeEditorService) return;

	const URI = Payload?.uri;

	const R = Payload?.range;

	// Center
	const RevealType = Payload?.revealType ?? 1;

	if (!URI || !R) return;

	const Editors: any[] = CodeEditorService.listCodeEditors?.() ?? [];

	let Matched = false;

	for (const Ed of Editors) {
		try {
			const EdURI = Ed?.getModel?.()?.uri?.toString?.();

			// Full-URI equality only - suffix matching scrolled
			// unrelated editors that merely share a basename.
			if (EdURI !== URI) continue;

			Matched = true;

			// Payload is 1-based when endLineNumber/endColumn are
			// present; the 0-based `range.end`/`range.start` fallback
			// is converted by adding 1.
			const MonacoRange = {
				endColumn: R?.endColumn ?? (R?.end?.character ?? 0) + 1,

				endLineNumber: R?.endLineNumber ?? (R?.end?.line ?? 0) + 1,

				startColumn: R?.startColumn ?? (R?.start?.character ?? 0) + 1,

				startLineNumber:
					R?.startLineNumber ?? (R?.start?.line ?? 0) + 1,
			};

			Ed.revealRange?.(MonacoRange, RevealType);

			break;
		} catch {
			/* skip */
		}
	}

	if (!Matched) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[SkyBridge] editor/revealRange: no editor matches ${URI}`,

			{
				Source: "InstallEditorOperations.ts:2146",
				Tag: "sky-bridge",
			},
		);
	}
};
