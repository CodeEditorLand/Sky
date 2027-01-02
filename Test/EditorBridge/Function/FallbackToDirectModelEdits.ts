/**
 * # Sky/Test/EditorBridge/Function/FallbackToDirectModelEdits.ts: test body for falling back to direct model edits with canonical URI matching when BulkEdit rejects.
 *
 * @module Test/EditorBridge/Function/FallbackToDirectModelEdits
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert BulkEdit rejection falls back to direct model edits with canonical URI matching. */
export default async (): Promise<void> => {
	const Model = CreateModel(
		"file:///c%3A/Users/Nikola/Work/file.ts",

		"/c:/Users/Nikola/Work/file.ts",
	);

	const BulkEdit = {
		apply: vi.fn(async () => {
			throw new Error("Unsupported edit");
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
							newText: "patched",

							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},
						},
					],

					resource: {
						authority: "",

						path: "/C:/Users/Nikola/Work/file.ts",

						scheme: "file",
					},
				},
			],
		},

		RequestIdentifier: "apply-fallback",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Model.applyEdits).toHaveBeenCalledTimes(1);

	expect(Model.applyEdits).toHaveBeenCalledWith([
		{
			forceMoveMarkers: true,

			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "patched",
		},
	]);

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-fallback", true);
};
