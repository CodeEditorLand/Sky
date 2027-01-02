/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/ApplyEntriesToModels.ts: applies normalized edit entries through IBulkEditService, falling back to direct Monaco model edits.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/ApplyEntriesToModels
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import BuildResourceFileEdit from "./BuildResourceFileEdit.js";

import BuildTextEdit from "./BuildTextEdit.js";

import FindOpenModel from "./FindOpenModel.js";

import IsFileEditEntry from "./IsFileEditEntry.js";

import NormalizeTextEditRange from "./NormalizeTextEditRange.js";

import NormalizeTextEditText from "./NormalizeTextEditText.js";

import ResolveEditResource from "./ResolveEditResource.js";

/** Applies edit entries via `BulkEdit.apply` when available, else direct Monaco model edits. */
export default async (
	Entries: any[],
): Promise<{ Bulk: boolean; Applied: boolean }> => {
	const Services: any = ReadCelService();

	const BulkEdit =
		ReadCelService<any>(CelServiceKey.BulkEdit, Services) ??
		Services?.bulkEditService;

	const ModelService =
		ReadCelService<any>(CelServiceKey.Models, Services) ??
		Services?.ModelService;

	const URI =
		ReadCelService<any>(CelServiceKey.URI, Services) ??
		(globalThis as any).__cel_URI;

	const FlatEdits: any[] = [];

	const TextEntries: {
		Edits: any[];

		Metadata: any;

		RawResource: any;

		Resolved: { URI: any; Model: any; Key: string } | null;

		VersionID: number | undefined;
	}[] = [];

	for (const Entry of Array.isArray(Entries) ? Entries : []) {
		if (!Entry || typeof Entry !== "object") continue;

		if (IsFileEditEntry(Entry)) {
			const FileEdit = BuildResourceFileEdit(URI, ModelService, Entry);

			if (FileEdit) FlatEdits.push(FileEdit);

			continue;
		}

		const RawResource = Entry.resource ?? Entry.uri;

		const GroupEdits: any[] = Array.isArray(Entry.edits)
			? Entry.edits
			: Array.isArray(Entry.textEdits)
				? Entry.textEdits
				: Entry.textEdit && typeof Entry.textEdit === "object"
					? [Entry.textEdit]
					: Entry._type !== undefined &&
						  Number(Entry._type) === 2 &&
						  (Entry.edit ?? Entry.textEdit)
						? [Entry.edit ?? Entry.textEdit]
						: [];

		if (!RawResource || GroupEdits.length === 0) continue;

		const Resolved = ResolveEditResource(URI, ModelService, RawResource);

		const VersionID =
			typeof Entry.versionId === "number"
				? Entry.versionId
				: undefined;

		const Metadata = Entry.metadata;

		TextEntries.push({
			Edits: GroupEdits,
			Metadata,
			RawResource,
			Resolved,
			VersionID,
		});

		for (const Edit of GroupEdits) {
			if (!Edit || typeof Edit !== "object") continue;

			const FlatEdit: any = {
				resource: Resolved?.URI ?? RawResource,

				textEdit: BuildTextEdit(Edit),
			};

			const EditVersionID =
				typeof Edit.versionId === "number"
					? Edit.versionId
					: VersionID;

			if (typeof EditVersionID === "number")
				FlatEdit.versionId = EditVersionID;

			const EditMetadata = Edit.metadata ?? Metadata;

			if (EditMetadata !== undefined)
				FlatEdit.metadata = EditMetadata;

			FlatEdits.push(FlatEdit);
		}
	}

	if (
		BulkEdit &&
		typeof BulkEdit.apply === "function" &&
		FlatEdits.length > 0
	) {
		try {
			const Result = await BulkEdit.apply(FlatEdits);

			const Applied =
				Result &&
				typeof Result === "object" &&
				typeof Result.isApplied === "boolean"
					? Result.isApplied
					: Result === false
						? false
						: true;

			return { Applied, Bulk: true };
		} catch {
			// Fall through to direct model path.
		}
	}

	// Direct model path: match the actual open model (tolerant URI
	// comparison) and apply the edits through Monaco.
	let AppliedAny = false;

	let FailedAny = false;

	for (const Entry of TextEntries) {
		if (!Entry.Edits.length) continue;

		let Model = Entry.Resolved?.Model ?? null;

		if (!Model)
			Model = FindOpenModel(
				URI,

				ModelService,

				Entry.Resolved?.URI ?? null,

				Entry.RawResource,
			);

		if (
			!Model &&
			Entry.Resolved?.URI &&
			typeof ModelService?.getModel === "function"
		) {
			try {
				Model = ModelService.getModel(Entry.Resolved.URI) ?? null;
			} catch {
				Model = null;
			}
		}

		if (!Model || typeof Model.applyEdits !== "function") {
			FailedAny = true;

			continue;
		}

		if (
			typeof Entry.VersionID === "number" &&
			typeof Model.getVersionId === "function" &&
			Model.getVersionId() !== Entry.VersionID
		) {
			FailedAny = true;

			continue;
		}

		const Operations = Entry.Edits.filter(
			(Edit: any) => Edit && typeof Edit === "object",
		).map((Edit: any) => ({
			forceMoveMarkers: true,
			range: NormalizeTextEditRange(Edit),
			text: NormalizeTextEditText(Edit),
		}));

		if (!Operations.length) continue;

		try {
			if (Model.applyEdits(Operations) === null) {
				FailedAny = true;

				continue;
			}

			AppliedAny = true;
		} catch {
			FailedAny = true;
		}
	}

	return { Applied: AppliedAny && !FailedAny, Bulk: false };
};
