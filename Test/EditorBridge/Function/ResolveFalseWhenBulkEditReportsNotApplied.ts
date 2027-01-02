/**
 * # Sky/Test/EditorBridge/Function/ResolveFalseWhenBulkEditReportsNotApplied.ts: test body for resolving false when BulkEdit reports isApplied false.
 *
 * @module Test/EditorBridge/Function/ResolveFalseWhenBulkEditReportsNotApplied
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert BulkEdit reporting isApplied false resolves the request false. */
export default async (): Promise<void> => {
	const Model = CreateModel(
		"file:///c%3A/Work/file.ts",

		"/c:/Work/file.ts",
	);

	const BulkEdit = {
		apply: vi.fn(async () => ({
			ariaSummary: "not applied",

			isApplied: false,
		})),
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
							newText: "x",

							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},
						},
					],

					resource: "file:///c%3A/Work/file.ts",
				},
			],
		},

		RequestIdentifier: "apply-not-applied",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Model.applyEdits).not.toHaveBeenCalled();

	expect(ResolveUIRequest).toHaveBeenCalledWith(
		"apply-not-applied",

		false,
	);
};
