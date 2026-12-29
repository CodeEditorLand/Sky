/**
 * # Sky/Source/Function/RestBundle/Function/ReadRestBundleManifest.ts: reads and validates the manifest.
 *
 * @module Function/RestBundle/Function/ReadRestBundleManifest
 */

import { readFileSync } from "node:fs";

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import { DecodeBoundaryJSON } from "@codeeditorland/common/Target/Function/Boundary.js";

import type RestBundleManifest from "../Type/Manifest.js";

import Fail from "./Fail.js";

import RestBundleManifestPath from "./RestBundleManifestPath.js";

import ValidateRestBundleManifest from "./ValidateRestBundleManifest.js";

/** Read and validate the manifest; returns `null` in modules mode (env unset). */
export default (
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
			`cannot parse manifest ${ManifestPath}: ${Decoded.Diagnostic.Path}: ${Decoded.Diagnostic.Message}`,
		);
	}

	return ValidateRestBundleManifest(Decoded.Value, ManifestPath);
};
