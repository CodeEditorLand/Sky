/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/BuildResourceFileEdit.ts: converts a file edit entry into the flat upstream ResourceFileEdit shape.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/BuildResourceFileEdit
 */

import NormalizeFileOptions from "./NormalizeFileOptions.js";
import ResolveEditResource from "./ResolveEditResource.js";

/** Converts a file edit entry into the flat upstream `ResourceFileEdit` shape. */
export default (URI: any, ModelService: any, Entry: any): any | null => {
	const Options = NormalizeFileOptions(Entry.options);

	const DeclaredType =
		typeof Entry.type === "string" ? Entry.type : "";

	let OldRaw: any;

	let NewRaw: any;

	if (
		Entry.oldResource !== undefined ||
		Entry.newResource !== undefined
	) {
		OldRaw = Entry.oldResource;

		NewRaw = Entry.newResource;
	} else if (Entry._type !== undefined && Number(Entry._type) === 1) {
		OldRaw = Entry.from ?? Entry.oldResource;

		NewRaw = Entry.to ?? Entry.newResource;
	} else {
		OldRaw =
			Entry.oldUri ??
			Entry.from ??
			(DeclaredType === "delete" ||
			DeclaredType === "rename" ||
			DeclaredType === "move" ||
			DeclaredType === "copy"
				? Entry.uri
				: undefined);

		NewRaw =
			Entry.newUri ??
			Entry.to ??
			(DeclaredType === "create" || DeclaredType === "copy"
				? Entry.uri
				: undefined);
	}

	if (DeclaredType === "copy") Options["copy"] = true;

	const OldResolved =
		OldRaw !== undefined && OldRaw !== null
			? ResolveEditResource(URI, ModelService, OldRaw)
			: null;

	const NewResolved =
		NewRaw !== undefined && NewRaw !== null
			? ResolveEditResource(URI, ModelService, NewRaw)
			: null;

	const FlatEdit: any = { options: Options };

	if (OldResolved?.URI) FlatEdit.oldResource = OldResolved.URI;

	if (NewResolved?.URI) FlatEdit.newResource = NewResolved.URI;

	if (!FlatEdit.oldResource && !FlatEdit.newResource) return null;

	if (Entry.metadata !== undefined)
		FlatEdit.metadata = Entry.metadata;

	return FlatEdit;
};
