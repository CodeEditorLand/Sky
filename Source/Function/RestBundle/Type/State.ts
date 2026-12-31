/**
 * # Sky/Source/Function/RestBundle/Type/State.ts: validated manifest plus its resolved runtime facts.
 *
 * @module Function/RestBundle/Type/State
 */

import type { RestBundleManifest } from "@codeeditorland/common/Generated/RestBundle.js";

import type RestBundleRuntimeInfo from "./RuntimeInfo.js";

/** Validated manifest plus its resolved runtime facts. */
export default interface RestBundleState {
	/** Validated manifest. */
	readonly Manifest: RestBundleManifest;

	/** Resolved runtime URLs. */
	readonly Runtime: RestBundleRuntimeInfo;

	/** Absolute path of the manifest file. */
	readonly ManifestPath: string;
}
