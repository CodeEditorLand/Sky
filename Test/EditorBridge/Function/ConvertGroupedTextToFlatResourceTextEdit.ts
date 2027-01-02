/**
 * # Sky/Test/EditorBridge/Function/ConvertGroupedTextToFlatResourceTextEdit.ts: test body for converting grouped text edits into flat ResourceTextEdit entries.
 *
 * @module Test/EditorBridge/Function/ConvertGroupedTextToFlatResourceTextEdit
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert grouped text edits convert into flat ResourceTextEdit entries for BulkEdit.apply. */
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

	const { Bridge, ResolveUIRequest } = await BuildInstall({
		BulkEdit,

		Models: { getModel: vi.fn(), getModels: () => [Model] },
	});

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			edits: [
				{
					edits: [
						{
							newText: "hello",

							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},
						},
					],

					resource: "file:///c%3A/Users/Nikola/Work/file.ts",
				},
			],
		},

		RequestIdentifier: "apply-grouped",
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

		text: "hello",
	});

	expect(Captured[0]![0]).not.toHaveProperty("edits");

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-grouped", true);
};
