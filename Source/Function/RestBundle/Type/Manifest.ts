/**
 * # Sky/Source/Function/RestBundle/Type/Manifest.ts: parsed and validated manifest document.
 *
 * @module Function/RestBundle/Type/Manifest
 */

import type RestBundleFile from "./File.js";

import type RestBundleMode from "./Mode.js";

import type RestBundleRuntimeDeclaration from "./RuntimeDeclaration.js";

import type RestBundleVariant from "./Variant.js";

/** Parsed and validated manifest document. */
export default interface RestBundleManifest {

	/** `land.rest.bundle.v1`. */
	readonly schema: string;

	/** Stable bundle build identifier when the producer supplies one. */
	readonly buildId?: string;

	/** Build profile name when the producer supplies one. */
	readonly profile?: string;

	/** Route name when the producer supplies one. */
	readonly route?: string;

	/** Workbench variant. */
	readonly variant: RestBundleVariant;

	/** Serving mode. */
	readonly mode: RestBundleMode;

	/** Declared URL base of the bundle. */
	readonly base: string;

	/** Entry chunk path relative to `base`. */
	readonly entry: string;

	/** Every runtime file. */
	readonly files: readonly RestBundleFile[];

	/** Runtime URL declarations. */
	readonly runtime: RestBundleRuntimeDeclaration;
}
