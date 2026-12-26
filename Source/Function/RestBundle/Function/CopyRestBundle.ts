/**
 * # Sky/Source/Function/RestBundle/Function/CopyRestBundle.ts: verifies and copies every declared manifest file.
 *
 * @module Function/RestBundle/Function/CopyRestBundle
 */

import { createHash } from "node:crypto";

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { dirname, join, resolve } from "node:path";

import type RestBundleState from "../Type/State.js";

import Fail from "./Fail.js";

/**
 * Verify every manifest row (existence, byte length, sha256) and copy it to
 * `<TargetDir>/RestBundle/<variant>/<path>`. Throws on any mismatch.
 */
export default (
	State: RestBundleState,

	TargetDir: string,
): void => {

	const { Manifest, ManifestPath } = State;

	if (Manifest.mode !== "bundled") return;

	const SourceDir = dirname(resolve(ManifestPath));

	const DestDir = join(TargetDir, "RestBundle", Manifest.variant);

	for (const File of Manifest.files) {
		const Segments = File.path.split("/");

		const Source = join(SourceDir, ...Segments);

		const Destination = join(DestDir, ...Segments);

		let Data: Buffer;

		try {
			Data = readFileSync(Source);
		} catch (Cause) {
			return Fail(
				`manifest file missing: ${File.path} (${Source}): ${String(Cause)}`,
			);
		}

		if (Data.byteLength !== File.bytes) {
			return Fail(
				`manifest file ${File.path}: expected ${File.bytes} bytes, found ${Data.byteLength}`,
			);
		}

		const Digest = createHash("sha256").update(Data).digest("hex");

		if (Digest !== File.sha256) {
			return Fail(
				`manifest file ${File.path}: sha256 mismatch (expected ${File.sha256}, found ${Digest})`,
			);
		}

		mkdirSync(dirname(Destination), { recursive: true });

		writeFileSync(Destination, Data);
	}
};
