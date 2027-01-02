/**
 * # Sky/Test/EditorBridge/Function/ConvertFileEditsToFlatResourceFileEdit.ts: test body for converting file edit entries into flat ResourceFileEdit shapes.
 *
 * @module Test/EditorBridge/Function/ConvertFileEditsToFlatResourceFileEdit
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert file edit entries convert into flat ResourceFileEdit shapes for BulkEdit.apply. */
export default async (): Promise<void> => {
	const Captured: any[][] = [];

	const BulkEdit = {
		apply: vi.fn(async (Edits: any[]) => {
			Captured.push(Edits);

			return { ariaSummary: "", isApplied: true };
		}),
	};

	const { Bridge } = await BuildInstall({ BulkEdit });

	const Metadata = {
		description: "rename",

		label: "Rename file",

		needsConfirmation: false,
	};

	await Bridge.Emit("sky://editor/applyEdits", {
		edits: [
			{
				newResource: "file:///c%3A/Work/new.ts",

				options: { ignoreIfExists: true, overwrite: false },
			},

			{
				_type: 1,

				from: "file:///c%3A/Work/a.ts",

				metadata: Metadata,

				options: { overwrite: true },

				to: "file:///c%3A/Work/b.ts",
			},

			{
				newResource: "file:///c%3A/Work/copy.ts",

				oldResource: "file:///c%3A/Work/b.ts",

				options: { copy: true, overwrite: true },
			},

			{
				oldResource: "file:///c%3A/Work/old.ts",

				options: { recursive: true, skipTrashBin: true },
			},
		],
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]).toHaveLength(4);

	expect(Captured[0]![0].oldResource).toBeUndefined();

	expect(Captured[0]![0].newResource.toString()).toBe(
		"file:///c%3A/Work/new.ts",
	);

	expect(Captured[0]![0].options).toEqual({
		ignoreIfExists: true,
		overwrite: false,
	});

	expect(Captured[0]![1]).toMatchObject({
		metadata: Metadata,

		options: { overwrite: true },
	});

	expect(Captured[0]![1].oldResource.toString()).toBe(
		"file:///c%3A/Work/a.ts",
	);

	expect(Captured[0]![1].newResource.toString()).toBe(
		"file:///c%3A/Work/b.ts",
	);

	expect(Captured[0]![1]).not.toHaveProperty("from");

	expect(Captured[0]![1]).not.toHaveProperty("to");

	expect(Captured[0]![1]).not.toHaveProperty("_type");

	expect(Captured[0]![2].oldResource.toString()).toBe(
		"file:///c%3A/Work/b.ts",
	);

	expect(Captured[0]![2].newResource.toString()).toBe(
		"file:///c%3A/Work/copy.ts",
	);

	expect(Captured[0]![2].options).toEqual({
		copy: true,
		overwrite: true,
	});

	expect(Captured[0]![3].newResource).toBeUndefined();

	expect(Captured[0]![3].oldResource.toString()).toBe(
		"file:///c%3A/Work/old.ts",
	);

	expect(Captured[0]![3].options).toEqual({
		recursive: true,
		skipTrashBin: true,
	});
};
