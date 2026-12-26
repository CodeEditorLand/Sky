/**
 * # Sky/Source/Function/RestBundle/Type/RuntimeInfo.ts: resolved build-time and runtime facts for one manifest.
 *
 * @module Function/RestBundle/Type/RuntimeInfo
 */

import type RestBundleManifest from "./Manifest.js";

import type RestBundleMode from "./Mode.js";

import type RestBundleVariant from "./Variant.js";

/** Resolved build-time and runtime facts for one manifest. */
export default interface RestBundleRuntimeInfo {

	/** Directory the manifest's files live in. */
	readonly Directory: string;

	/** Absolute path of the manifest file. */
	readonly ManifestPath: string;

	/** Validated manifest. */
	readonly Manifest: RestBundleManifest;

	/** Workbench variant. */
	readonly Variant: RestBundleVariant;

	/** Serving mode. */
	readonly Mode: RestBundleMode;

	/** URL base the workbench entry is loaded from (`/RestBundle/<variant>/` in bundled mode). */
	readonly Base: string;

	/** Entry chunk path relative to `Base`. */
	readonly Entry: string;

	/** Absolute URL path of the entry chunk (`Base + Entry`). */
	readonly EntryURL: string;

	/** `_VSCODE_FILE_ROOT` value (ends in `/`). */
	readonly VscodeFileRoot: string;

	/** NLS runtime URL when declared. */
	readonly Nls: string | undefined;

	/** Product descriptor URL when declared. */
	readonly Product: string | undefined;

	/** Worker runtime base when declared. */
	readonly WorkerBase: string | undefined;
}
