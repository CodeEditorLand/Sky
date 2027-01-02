/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/ResolveEditResource.ts: resolves one incoming resource to the open model URI when possible, else the hydrated URI.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/ResolveEditResource
 */

import CanonicalizeResourceKey from "./CanonicalizeResourceKey.js";
import FindOpenModel from "./FindOpenModel.js";
import HydrateEditURI from "./HydrateEditURI.js";

/** Resolves one incoming resource to the open model URI when possible, else the hydrated URI. */
export default (
	URI: any,

	ModelService: any,

	Raw: any,
): { URI: any; Model: any; Key: string } | null => {
	const Hydrated = HydrateEditURI(URI, Raw);

	const Model = FindOpenModel(URI, ModelService, Hydrated, Raw);

	if (Model?.uri) {
		return {
			Key:
				CanonicalizeResourceKey(URI, Model.uri) ?? String(Model.uri),

			Model,

			URI: Model.uri,
		};
	}

	const Candidate =
		Hydrated ??
		(Raw &&
		typeof Raw === "object" &&
		typeof (Raw.scheme ?? Raw._scheme ?? Raw.fsPath) === "string"
			? Raw
			: null);

	if (!Candidate) return null;

	const Key = CanonicalizeResourceKey(URI, Candidate);

	if (!Key) return null;

	return { Key, Model: null, URI: Candidate };
};
