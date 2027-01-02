/**
 * # Sky/Test/EditorBridge/Function/PreserveVersionAndMetadataOnFlatResourceTextEdit.ts: test body for preserving version ids and metadata on flat ResourceTextEdit entries.
 *
 * @module Test/EditorBridge/Function/PreserveVersionAndMetadataOnFlatResourceTextEdit
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert flat ResourceTextEdit entries keep version ids and metadata. */
export default async (): Promise<void> => {
	const Model = CreateModel(
		"file:///c%3A/Users/Nikola/Work/file.ts",

		"/c:/Users/Nikola/Work/file.ts",

		7,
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

	const Metadata = {
		description: "replace",

		label: "Edit file",

		needsConfirmation: false,
	};

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			edits: [
				{
					metadata: Metadata,

					resource: "file:///c%3A/Users/Nikola/Work/file.ts",

					textEdit: {
						range: {
							end: { character: 0, line: 0 },

							start: { character: 0, line: 0 },
						},

						text: "versioned",
					},

					versionId: 7,
				},
			],
		},

		RequestIdentifier: "apply-flat",
	});

	expect(Captured[0]).toHaveLength(1);

	expect(Captured[0]![0].resource).toBe(Model.uri);

	expect(Captured[0]![0].versionId).toBe(7);

	expect(Captured[0]![0].metadata).toBe(Metadata);

	expect(Captured[0]![0].textEdit).toEqual({
		range: {
			endColumn: 1,
			endLineNumber: 1,
			startColumn: 1,
			startLineNumber: 1,
		},

		text: "versioned",
	});

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-flat", true);
};
