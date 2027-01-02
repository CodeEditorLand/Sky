/**
 * # Sky/Test/EditorBridge/Function/ApplyGroupedEditsForMultipleResources.ts: test body for applying grouped edits for multiple resources through one BulkEdit.apply call.
 *
 * @module Test/EditorBridge/Function/ApplyGroupedEditsForMultipleResources
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert grouped edits for multiple resources apply through one BulkEdit.apply call. */
export default async (): Promise<void> => {
	const ModelA = CreateModel(
		"file:///c%3A/Work/a.ts",

		"/c:/Work/a.ts",
	);

	const ModelB = CreateModel(
		"file:///d%3A/Work/b.ts",

		"/d:/Work/b.ts",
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

		Models: { getModel: vi.fn(), getModels: () => [ModelA, ModelB] },
	});

	await Bridge.Emit("sky://editor/applyEdits", {
		edits: [
			{
				edits: [
					{
						newText: "A",

						range: {
							endColumn: 1,
							endLineNumber: 2,
							startColumn: 1,
							startLineNumber: 2,
						},

						text: "A",
					},
				],

				resource: {
					_path: "/c:/Work/a.ts",

					_scheme: "file",

					authority: "",

					path: "/c:/Work/a.ts",

					scheme: "file",
				},
			},

			{
				edits: [
					{
						range: {
							end: { character: 0, line: 0 },

							start: { character: 0, line: 0 },
						},

						text: "B",
					},
				],

				resource: "file:///d%3A/Work/b.ts",
			},
		],
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]).toHaveLength(2);

	expect(Captured[0]![0].resource).toBe(ModelA.uri);

	expect(Captured[0]![0].textEdit).toEqual({
		range: {
			endColumn: 1,
			endLineNumber: 2,
			startColumn: 1,
			startLineNumber: 2,
		},

		text: "A",
	});

	expect(Captured[0]![1].resource).toBe(ModelB.uri);

	expect(Captured[0]![1].textEdit).toEqual({
		range: {
			endColumn: 1,
			endLineNumber: 1,
			startColumn: 1,
			startLineNumber: 1,
		},

		text: "B",
	});
};
