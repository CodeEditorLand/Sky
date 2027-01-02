/**
 * # Sky/Test/EditorBridge/Function/ResolveFalseWhenMixedFileOperationFails.ts: test body for resolving false when a file operation in a mixed WorkspaceEdit fails.
 *
 * @module Test/EditorBridge/Function/ResolveFalseWhenMixedFileOperationFails
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert a failed mixed file operation resolves the request false. */
export default async (): Promise<void> => {
	const BulkEdit = { apply: vi.fn(async () => {}) };

	const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
		BulkEdit,
	});

	Invoke.mockImplementation(async (_Command: string, Args: any) => {
		if (Args?.method === "file:delete") {
			throw new Error("delete denied");
		}

		return true;
	});

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			_edits: [
				{
					_type: 2,

					edit: {
						_newText: "edited",

						_range: {
							_end: { _character: 0, _line: 0 },

							_start: { _character: 0, _line: 0 },
						},
					},

					uri: "file:///c.ts",
				},

				{ _type: 1, from: "file:///obsolete.ts" },
			],
		},

		RequestIdentifier: "apply-delete-fails",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(ResolveUIRequest).toHaveBeenCalledWith(
		"apply-delete-fails",

		false,
	);
};
