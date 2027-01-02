/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/FindOpenModel.ts: finds the open Monaco model whose URI denotes the same resource.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/FindOpenModel
 */

import CanonicalizeResourceKey from "./CanonicalizeResourceKey.js";

/** Finds the open Monaco model whose URI denotes the same resource. */
export default (URI: any, ModelService: any, Hydrated: any, Raw: any): any => {
	let Models: any[] = [];

	if (typeof ModelService?.getModels === "function") {
		try {
			Models = ModelService.getModels() ?? [];
		} catch {
			Models = [];
		}
	}

	if (Models.length === 0) {
		if (Hydrated && typeof ModelService?.getModel === "function") {
			try {
				return ModelService.getModel(Hydrated) ?? null;
			} catch {
				return null;
			}
		}

		return null;
	}

	const ExactTexts = new Set<string>();

	if (typeof Raw === "string") ExactTexts.add(Raw);

	if (Hydrated && typeof Hydrated.toString === "function") {
		try {
			const Text = Hydrated.toString();

			if (Text && Text !== "[object Object]")
				ExactTexts.add(Text);
		} catch {
			/* ignore non-printing URI */
		}
	}

	if (ExactTexts.size > 0) {
		for (const Model of Models) {
			let ModelText = "";

			try {
				ModelText = Model?.uri?.toString?.() ?? "";
			} catch {
				ModelText = "";
			}

			if (ModelText && ExactTexts.has(ModelText)) return Model;
		}
	}

	const WantedKey = CanonicalizeResourceKey(URI, Hydrated ?? Raw);

	if (!WantedKey) return null;

	for (const Model of Models) {
		const ModelKey = CanonicalizeResourceKey(URI, Model?.uri);

		if (ModelKey && ModelKey === WantedKey) return Model;
	}

	return null;
};
