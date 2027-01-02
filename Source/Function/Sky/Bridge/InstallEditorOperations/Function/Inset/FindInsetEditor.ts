/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/FindInsetEditor.ts: finds the live workbench code editor hosting an inset.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/FindInsetEditor
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import ReviveInsetURI from "./ReviveInsetURI.js";

/** Finds the live workbench code editor hosting an inset. */
export default (
	Runtime: EditorOperationsRuntime,
	EditorID: string,
	URI: any,
): any => {
	const { GetServices } = Runtime.Dependencies;

	const Services = GetServices() as any;

	const Editors: any[] =
		ReadCelService<any>(
			CelServiceKey.CodeEditorService,

			Services,
		)?.listCodeEditors?.() ??
		ReadCelService<any>(
			CelServiceKey.CodeEditor,

			Services,
		)?.listCodeEditors?.() ??
		[];

	const WantedID = String(EditorID ?? "").split(",")[0];

	const WantedURI = ReviveInsetURI(Runtime, URI);

	const Wanted = String(
		WantedURI?.toString?.() ?? URI?.external ?? URI?.path ?? URI ?? "",
	);

	let ByURI: any;

	for (const Candidate of Editors) {
		try {
			if (
				typeof Candidate?.getId !== "function" ||
				typeof Candidate?.getModel !== "function"
			) {
				continue;
			}

			const CandidateID = String(Candidate.getId()).split(",")[0];

			const CandidateURI = String(
				Candidate.getModel()?.uri?.toString?.() ?? "",
			);

			if (
				WantedID &&
				CandidateID === WantedID &&
				(!Wanted || CandidateURI === Wanted)
			) {
				return Candidate;
			}

			if (!ByURI && Wanted && CandidateURI === Wanted) {
				ByURI = Candidate;
			}
		} catch {
			/* skip a broken editor */
		}
	}

	return ByURI;
};
