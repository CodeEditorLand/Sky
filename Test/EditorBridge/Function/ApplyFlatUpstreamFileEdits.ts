/**
 * # Sky/Test/EditorBridge/Function/ApplyFlatUpstreamFileEdits.ts: test body for applying flat upstream file edits through Mountain IPC and routing copy through BulkEdit.
 *
 * @module Test/EditorBridge/Function/ApplyFlatUpstreamFileEdits
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert flat upstream file edits route rename through Mountain IPC and copy through BulkEdit. */
export default async (): Promise<void> => {
	const Captured: any[][] = [];

	const BulkEdit = {
		apply: vi.fn(async (Edits: any[]) => {
			Captured.push(Edits);

			return { ariaSummary: "", isApplied: true };
		}),
	};

	const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
		BulkEdit,
	});

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			edits: [
				{
					metadata: {
						label: "Rename",

						needsConfirmation: false,
					},

					newResource: "file:///c%3A/Work/b.ts",

					oldResource: "file:///c%3A/Work/a.ts",

					options: { overwrite: true },
				},

				{
					newResource: "file:///c%3A/Work/copy.ts",

					oldResource: "file:///c%3A/Work/b.ts",

					options: { copy: true },
				},
			],
		},

		RequestIdentifier: "apply-file-edits",
	});

	expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
		method: "file:rename",

		params: [
			"file:///c%3A/Work/a.ts",

			"file:///c%3A/Work/b.ts",

			{ overwrite: true },
		],
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]).toHaveLength(1);

	expect(Captured[0]![0].oldResource.toString()).toBe(
		"file:///c%3A/Work/b.ts",
	);

	expect(Captured[0]![0].newResource.toString()).toBe(
		"file:///c%3A/Work/copy.ts",
	);

	expect(Captured[0]![0].options).toEqual({ copy: true });

	expect(ResolveUIRequest).toHaveBeenCalledWith(
		"apply-file-edits",

		true,
	);
};
