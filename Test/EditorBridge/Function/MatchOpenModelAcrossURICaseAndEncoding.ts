/**
 * # Sky/Test/EditorBridge/Function/MatchOpenModelAcrossURICaseAndEncoding.ts: test body for matching open models across URI case and encoding differences.
 *
 * @module Test/EditorBridge/Function/MatchOpenModelAcrossURICaseAndEncoding
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

import CreateModel from "./CreateModel.js";

/** Assert open models match across URI case and encoding differences and use the model URI. */
export default async (): Promise<void> => {
	const ModelA = CreateModel(
		"file:///c%3A/Users/Nikola/Work/file.ts",

		"/c:/Users/Nikola/Work/file.ts",
	);

	const ModelB = CreateModel(
		"file:///d%3A/Users/Nikola/Work/other%20file.ts",

		"/d:/Users/Nikola/Work/other file.ts",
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
						newText: "case",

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

			{
				edits: [
					{
						newText: "encoded",

						range: {
							end: { character: 0, line: 0 },

							start: { character: 0, line: 0 },
						},
					},
				],

				resource: "file:///D:/Users/Nikola/Work/other file.ts",
			},
		],
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]).toHaveLength(2);

	expect(Captured[0]![0].resource).toBe(ModelA.uri);

	expect(Captured[0]![0].resource.toString()).toBe(
		"file:///c%3A/Users/Nikola/Work/file.ts",
	);

	expect(Captured[0]![1].resource).toBe(ModelB.uri);

	expect(Captured[0]![1].resource.toString()).toBe(
		"file:///d%3A/Users/Nikola/Work/other%20file.ts",
	);
};
