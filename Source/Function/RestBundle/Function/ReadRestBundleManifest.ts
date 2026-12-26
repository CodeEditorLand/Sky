/**
 * # Sky/Source/Function/RestBundle/Function/ReadRestBundleManifest.ts: reads and validates the manifest.
 *
 * @module Function/RestBundle/Function/ReadRestBundleManifest
 */

import { readFileSync } from "node:fs";

import type RestBundleManifest from "../Type/Manifest.js";

import Fail from "./Fail.js";

import RestBundleManifestPath from "./RestBundleManifestPath.js";

import ValidateRestBundleManifest from "./ValidateRestBundleManifest.js";

/** Read and validate the manifest; returns `null` in modules mode (env unset). */
export default (
	Env: Readonly<Record<string, string | undefined>> = process.env,
): RestBundleManifest | null => {

	const ManifestPath = RestBundleManifestPath(Env);

	if (ManifestPath === null) return null;

	let Text: string;

	try {
		Text = readFileSync(ManifestPath, "utf8");
	} catch (Cause) {
		return Fail(`cannot read manifest ${ManifestPath}: ${String(Cause)}`);
	}

	let Parsed: unknown;

	try {
		Parsed = JSON.parse(Text);
	} catch (Cause) {
		return Fail(`cannot parse manifest ${ManifestPath}: ${String(Cause)}`);
	}

	return ValidateRestBundleManifest(Parsed, ManifestPath);
};
