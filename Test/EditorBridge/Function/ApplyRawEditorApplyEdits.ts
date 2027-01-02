/**
 * # Sky/Test/EditorBridge/Function/ApplyRawEditorApplyEdits.ts: test body for applying Mountain's raw { uri, edits } editor/applyEdits shape.
 *
 * @module Test/EditorBridge/Function/ApplyRawEditorApplyEdits
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert Mountain's raw { uri, edits } editor/applyEdits shape applies. */
export default async (): Promise<void> => {
	const Model = CreateModel(
		"file:///c%3A/Users/Nikola/Work/file.ts",

		"/c:/Users/Nikola/Work/file.ts",
	);

	const Captured: any[][] = [];

	const BulkEdit = {
		apply: vi.fn(async (Edits: any[]) => {
			Captured.push(Edits);

			return { ariaSummary: "", isApplied: true };
		}),
	};

	const { Bridge } = await BuildInstall({
		BulkEdit,

		Models: { getModel: vi.fn(), getModels: () => [Model] },
	});

	await Bridge.Emit("sky://editor/applyEdits", {
		edits: [
			{
				newText: "raw",

				range: {
					end: { character: 0, line: 0 },

					start: { character: 0, line: 0 },
				},
			},
		],

		uri: "file:///C:/Users/Nikola/Work/file.ts",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]).toHaveLength(1);

	expect(Captured[0]![0].resource).toBe(Model.uri);

	expect(Captured[0]![0].textEdit).toEqual({
		range: {
			endColumn: 1,
			endLineNumber: 1,
			startColumn: 1,
			startLineNumber: 1,
		},

		text: "raw",
	});
};
