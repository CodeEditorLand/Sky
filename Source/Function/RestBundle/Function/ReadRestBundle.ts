/**
 * # Sky/Source/Function/RestBundle/Function/ReadRestBundle.ts: reads the manifest once per path.
 *
 * @module Function/RestBundle/Function/ReadRestBundle
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import type RestBundleState from "../Type/State.js";

import ReadRestBundleManifest from "./ReadRestBundleManifest.js";

import RestBundleManifestPath from "./RestBundleManifestPath.js";

import RestBundleRuntime from "./RestBundleRuntime.js";

let CachedPath: string | null | undefined;

let CachedState: RestBundleState | null = null;

/**
 * Read the manifest once per path and return the validated state, or `null`
 * when `LAND_REST_BUNDLE_MANIFEST` is unset.
 */
export default (
	Env: Readonly<Record<string, string | undefined>> = ReadEnvironment(),
): RestBundleState | null => {
	const ManifestPath = RestBundleManifestPath(Env);

	if (ManifestPath === null) {
		CachedPath = null;

		CachedState = null;

		return null;
	}

	if (CachedPath === ManifestPath && CachedState !== null) {
		return CachedState;
	}

	const Manifest = ReadRestBundleManifest(Env);

	if (Manifest === null) return null;

	const State: RestBundleState = {
		Manifest,

		ManifestPath,

		Runtime: RestBundleRuntime(Manifest, ManifestPath),
	};

	CachedPath = ManifestPath;

	CachedState = State;

	return State;
};
