/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/SendNotebookModelChanged.ts: sends one converted change batch to Cocoon and mirrors it as a DOM event
 *
 * @module Bridge/InstallNotebooks/Function/Model/SendNotebookModelChanged
 */

import type NotebookModelBinding from "../../Type/NotebookModelBinding.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import NotifyCocoon from "../Bridge/NotifyCocoon.js";

import NotebookModelDirtyOf from "./NotebookModelDirtyOf.js";

/** Sends one converted change batch to Cocoon and mirrors it as a DOM event. */
const SendNotebookModelChanged = (
	Binding: NotebookModelBinding,

	RawEvents: any[],

	VersionID: number,

	MetadataChanged: boolean,

	Metadata?: any,
): void => {
	const Dirty = NotebookModelDirtyOf(Binding);

	const Args: any[] = [
		Binding.payload,

		{ value: { rawEvents: RawEvents, versionId: VersionID } },

		Dirty,
	];

	const NewMetadata = MetadataChanged
		? (Metadata ?? Binding.model?.metadata ?? {})
		: undefined;

	if (MetadataChanged) Args.push(NewMetadata);

	void NotifyCocoon(
		"ExtHostNotebookDocuments$acceptModelChanged",

		Args,
	);

	Binding.lastVersionId = VersionID;

	Binding.phase = "ChangedNotified";

	DispatchDOM("cel:notebook:document-changed", {
		dirty: Dirty,

		metadata: NewMetadata,

		rawEvents: RawEvents,

		uri: Binding.payload,

		versionId: VersionID,
	});
};

export default SendNotebookModelChanged;

