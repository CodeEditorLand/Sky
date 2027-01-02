/**
 * # Sky/Test/EditorBridge/Function/ResolveFalseWhenBulkEditRejectsWithoutModel.ts: test body for resolving false when BulkEdit rejects and no open model matches the URI.
 *
 * @module Test/EditorBridge/Function/ResolveFalseWhenBulkEditRejectsWithoutModel
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert BulkEdit rejection with no matching open model resolves the request false. */
export default async (): Promise<void> => {
	const BulkEdit = {
		apply: vi.fn(async () => {
			throw new Error("Unsupported edit");
		}),
	};

	const { Bridge, ResolveUIRequest } = await BuildInstall({
		BulkEdit,

		Models: { getModel: vi.fn(() => null), getModels: () => [] },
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

					resource: "file:///c%3A/Work/missing.ts",
				},
			],
		},

		RequestIdentifier: "apply-missing",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-missing", false);
};
