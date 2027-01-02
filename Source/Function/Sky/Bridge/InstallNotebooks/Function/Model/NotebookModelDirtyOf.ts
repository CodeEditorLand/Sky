/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookModelDirtyOf.ts: reads the current dirty flag of one bound workbench notebook model
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookModelDirtyOf
 */

import type NotebookModelBinding from "../../Type/NotebookModelBinding.js";

import ReadServices from "../Bridge/ReadServices.js";

/** Reads the current dirty flag of one bound workbench notebook model. */
const NotebookModelDirtyOf = (Binding: NotebookModelBinding): boolean => {
	try {
		const Bag = ReadServices();

		const Resolver =
			Bag?.NotebookModelResolver ??
			Bag?.NotebookEditorModelResolverService;

		if (Resolver && typeof Resolver.isDirty === "function") {
			const Dirty = Resolver.isDirty(Binding.uri);

			if (typeof Dirty === "boolean") return Dirty;
		}
	} catch {
		/* fall back to dirty */
	}

	return true;
};

export default NotebookModelDirtyOf;

