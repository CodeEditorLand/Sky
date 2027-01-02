/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Window/ComputeEditorID.ts: recomputes the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>` for an opened document.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Window/ComputeEditorID
 */

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import { ReadCelService } from "../../../Services.Registry.js";

import OpenDocumentTarget from "../OpenDocument/OpenDocumentTarget.js";
import OpenDocumentURIText from "../OpenDocument/OpenDocumentURIText.js";

// Recomputes the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>`
// (the id `FlushTabsNow` sends) for the opened document, if the
// workbench exposes its editor groups. `Protocol/Relay` maps the URI to
// the ext-host editor id that `ExtHostDocumentsAndEditors` knows.
export default (
	Runtime: EditorAndOutputRuntime,

	URIValue: any,
): string | undefined => {
	const { BuildOpenArg } = Runtime.Dependencies;

	const Services: any = ReadCelService();

	const Groups: any[] = Array.isArray(Services?.EditorGroups?.groups)
		? Services.EditorGroups.groups
		: [];

	let Wanted = OpenDocumentURIText(URIValue);

	try {
		const Built = BuildOpenArg(OpenDocumentTarget(URIValue));

		const BuiltText =
			typeof Built?.toString === "function"
				? Built.toString()
				: "";

		if (BuiltText && BuiltText !== "[object Object]") {
			Wanted = BuiltText;
		}
	} catch {
		/* keep the plain text form */
	}

	for (let GroupIndex = 0; GroupIndex < Groups.length; GroupIndex++) {
		const Group = Groups[GroupIndex];

		const Editors: any[] = Array.isArray(Group?.editors)
			? Group.editors
			: [];

		for (const Editor of Editors) {
			let EditorURI = "";

			try {
				EditorURI =
					Editor?.resource?.toString?.() ??
					Editor?.editorInput?.resource?.toString?.() ??
					"";
			} catch {
				EditorURI = "";
			}

			if (Wanted && EditorURI !== Wanted) continue;

			return `${Group?.id ?? GroupIndex}~${
				typeof Editor?.editorId === "string"
					? Editor.editorId
					: ""
			}-${typeof Editor?.typeId === "string" ? Editor.typeId : ""}-${EditorURI || Wanted}`;
		}
	}

	return undefined;
};
