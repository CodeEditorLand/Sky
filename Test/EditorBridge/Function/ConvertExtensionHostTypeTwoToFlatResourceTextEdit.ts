/**
 * # Sky/Test/EditorBridge/Function/ConvertExtensionHostTypeTwoToFlatResourceTextEdit.ts: test body for converting extHostTypes _type:2 workspace edit entries into flat ResourceTextEdit entries.
 *
 * @module Test/EditorBridge/Function/ConvertExtensionHostTypeTwoToFlatResourceTextEdit
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert extHostTypes _type:2 workspace edit entries convert into flat ResourceTextEdit entries. */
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

	const Metadata = {
		description: "insert",

		label: "Insert probe",

		needsConfirmation: false,
	};

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			edits: [
				{
					_type: 2,

					edit: {
						_newText: "runtime-probe-applyEdit",

						_range: {
							_end: { _character: 0, _line: 0 },

							_start: { _character: 0, _line: 0 },
						},
					},

					metadata: Metadata,

					uri: {
						_path: "/c:/Users/Nikola/Work/file.ts",

						_scheme: "file",

						authority: "",

						path: "/c:/Users/Nikola/Work/file.ts",

						scheme: "file",
					},
				},
			],
		},

		RequestIdentifier: "apply-type-two",
	});

	expect(Captured[0]).toHaveLength(1);

	expect(Captured[0]![0].resource).toBe(Model.uri);

	expect(Captured[0]![0].textEdit).toEqual({
		range: {
			endColumn: 1,
			endLineNumber: 1,
			startColumn: 1,
			startLineNumber: 1,
		},

		text: "runtime-probe-applyEdit",
	});

	expect(Captured[0]![0].metadata).toBe(Metadata);

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-type-two", true);
};
