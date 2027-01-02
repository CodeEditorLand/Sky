/**
 * # Sky/Test/EditorBridge/Function/CreateModel.ts: builds a fake Monaco text model whose URI string is percent-encoded like upstream URI.toString().
 *
 * @module Test/EditorBridge/Function/CreateModel
 */

import { vi } from "vitest";

/** Builds a fake Monaco text model whose URI string is percent-encoded like upstream `URI.toString()`. */
export default (URIText: string, Path: string, VersionID = 1) => {
	const ModelURI: any = {
		authority: "",

		fragment: "",

		fsPath: Path.replace(/^\//, "").replace(/\//g, "\\"),

		path: Path,

		query: "",

		scheme: "file",

		toString: () => URIText,

		with: (Change: any) => ({ ...ModelURI, ...Change }),
	};

	return {
		applyEdits: vi.fn(),

		getVersionId: vi.fn(() => VersionID),

		uri: ModelURI,
	};
};
