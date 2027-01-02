/**
 * # Sky/Test/EditorBridge/Function/MountainAndCocoonTabInput.ts: test body for Mountain tab input preservation and Cocoon tab input normalization.
 *
 * @module Test/EditorBridge/Function/MountainAndCocoonTabInput
 */

import { expect } from "vitest";

import DispatchMatch from "../Value/DispatchMatch.js";

import EditorFlow from "../Value/EditorFlow.js";

/** Assert Mountain preserves and Cocoon normalizes the tab input descriptor. */
export default (): void => {
	for (const Token of [
		"Input: Option<Value>",

		'DTO["input"] = Input.clone()',

		'NormalizedTab["input"] = Input.clone()',

		'Entry["input"] = Input.clone()',

		"tab_snapshot_dto_preserves_input_descriptor",
	]) {
		expect(DispatchMatch, Token).toContain(Token);
	}

	for (const Token of [
		"const TabInputKind = {",

		"NormalizeTabInput",

		"case TabInputKind.NotebookInput:",

		"case TabInputKind.NotebookDiff:",

		"case TabInputKind.TextDiff:",

		"case TabInputKind.MultiDiffEditor:",

		"kind: TabInputKind.Unknown",

		"RawInput !== undefined",
	]) {
		expect(EditorFlow, Token).toContain(Token);
	}
};
