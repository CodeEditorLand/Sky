/**
 * # Sky/Source/Function/RestBundle/Function/RestBundleManifestPath.ts: reads the manifest path from the environment.
 *
 * @module Function/RestBundle/Function/RestBundleManifestPath
 */

import { existsSync } from "node:fs";

import { isAbsolute, resolve } from "node:path";

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

/**
 * Read the manifest path from the environment, or `null` when unset. A
 * relative path is tried against the current directory first (Sky's package
 * root under `pnpm exec astro build`) and then against the Land root
 * (`../../`), because Maintain may pass either spelling.
 */
export default (
	Env: Readonly<Record<string, string | undefined>> = ReadEnvironment(),
): string | null => {
	const Raw = (Env["LAND_REST_BUNDLE_MANIFEST"] ?? "").trim();

	if (Raw.length === 0) return null;

	const Candidates = [resolve(Raw)];

	if (!isAbsolute(Raw)) {
		Candidates.push(resolve(process.cwd(), "..", "..", Raw));
	}

	for (const Candidate of Candidates) {
		if (existsSync(Candidate)) return Candidate;
	}

	return Candidates[0]!;
};
