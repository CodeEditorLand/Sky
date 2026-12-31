/**
 * # Sky/Source/Function/RestBundle/Function.ts: function category router for the Rest bundle manifest.
 *
 * @module Function/RestBundle/Function
 */

export { ValidateRestBundleManifest } from "@codeeditorland/common/Generated/RestBundle.js";

export { default as RestBundleManifestPath } from "./Function/RestBundleManifestPath.js";

export {
	ReadRestBundleManifest,
	default as ReadRestBundle,
} from "./Function/ReadRestBundle.js";

export { default as RestBundleRuntime } from "./Function/RestBundleRuntime.js";

export { default as CopyRestBundle } from "./Function/CopyRestBundle.js";
