/**
 * # Sky/Test/EditorBridge/Function/ReadSource.ts: reads one file from the Land root as UTF-8 text.
 *
 * @module Test/EditorBridge/Function/ReadSource
 */

import fs from "node:fs";

import path from "node:path";

import LandRoot from "../Value/LandRoot.js";

/** Reads `<Relative>` from the Land root as UTF-8 text. */
export default (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");
