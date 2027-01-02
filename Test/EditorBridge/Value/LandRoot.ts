/**
 * # Sky/Test/EditorBridge/Value/LandRoot.ts: Land repository root resolved from this leaf's location under Test/EditorBridge/Value.
 *
 * @module Test/EditorBridge/Value/LandRoot
 */

import path from "node:path";

import { fileURLToPath } from "node:url";

/** Land repository root resolved from this leaf's location. */
export default path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../../../../..",
);
