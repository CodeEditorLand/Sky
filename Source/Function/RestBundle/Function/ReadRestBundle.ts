/**
 * # Sky/Source/Function/RestBundle/Function/ReadRestBundle.ts: shell reader for the manifest plus its cached state.
 *
 * @module Function/RestBundle/Function/ReadRestBundle
 */

import { readFileSync } from "node:fs";

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";
import {
	ValidateRestBundleManifest,
	type RestBundleManifest,
} from "@codeeditorland/common/Generated/RestBundle.js";
import { DecodeBoundaryJSON } from "@codeeditorland/common/Target/Function/Boundary.js";

import type RestBundleState from "../Type/State.js";
import Fail from "./Fail.js";
import RestBundleManifestPath from "./RestBundleManifestPath.js";
import RestBundleRuntime from "./RestBundleRuntime.js";

let CachedPath: string | null | undefined;

let CachedState: RestBundleState | null = null;

/** Read, decode and validate the manifest; returns `null` in modules mode (env unset). */
export const ReadRestBundleManifest = (
	Env: Readonly<Record<string, string | undefined>> = ReadEnvironment(),
): RestBundleManifest | null => {
	const ManifestPath = RestBundleManifestPath(Env);

	if (ManifestPath === null) return null;

	let Text: string;

	try {
		Text = readFileSync(ManifestPath, "utf8");
	} catch (Cause) {
		return Fail(`cannot read manifest ${ManifestPath}: ${String(Cause)}`);
	}

	const Decoded = DecodeBoundaryJSON(Text);

	if (!Decoded.Accept) {
		return Fail(
			`cannot parse manifest ${ManifestPath}: ${Decoded.Diagnostic.Body.Path}: ${Decoded.Diagnostic.Body.Message}`,
		);
	}

	return ValidateRestBundleManifest(Decoded.Value, ManifestPath);
};

/** Read the manifest once per path and return the validated state, or `null` when the env is unset. */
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
