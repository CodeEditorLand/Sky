/**
 * # Sky/Test/EditorBridge/Value/EditorFlow.ts: concatenated Cocoon EditorFlow tab input sources read at module load.
 *
 * @module Test/EditorBridge/Value/EditorFlow
 */

import ReadSource from "../Function/ReadSource.js";

/** Concatenated Cocoon EditorFlow tab input sources read at module load. */
export default [
	ReadSource(
		"Element/Cocoon/Source/Protocol/EditorFlow/State/Value/TabInputKind.ts",
	),

	ReadSource(
		"Element/Cocoon/Source/Protocol/EditorFlow/Normalize/Tab/Function/NormalizeTabInput.ts",
	),

	ReadSource(
		"Element/Cocoon/Source/Protocol/EditorFlow/Normalize/Tab/Function/NormalizeTabDTO.ts",
	),
].join("\n");
