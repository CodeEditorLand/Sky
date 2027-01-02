/**
 * # Sky/Test/EditorBridge/Function/ResolveFalseUnderNativeRPCWhenBulkEditRejects.ts: test body for resolving false under native RPC when BulkEdit.apply rejects and no model matches.
 *
 * @module Test/EditorBridge/Function/ResolveFalseUnderNativeRPCWhenBulkEditRejects
 */

import { expect, vi } from "vitest";

import Global from "../Value/NativeExtensionHostRPCGlobal.js";

import BuildInstall from "./BuildInstall.js";

/** Assert BulkEdit.apply rejection with no matching model resolves false under native RPC. */
export default async (): Promise<void> => {
	Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

	const BulkEdit = {
		apply: vi.fn(async () => {
			throw new Error("apply rejected");
		}),
	};

	const { Bridge, ResolveUIRequest } = await BuildInstall({
		BulkEdit,
	});

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			edits: [
				{
					edits: [
						{
							range: {
								endColumn: 1,

								endLineNumber: 1,

								startColumn: 1,

								startLineNumber: 1,
							},

							text: "lost",
						},
					],

					resource: "file:///missing.ts",
				},
			],
		},

		RequestIdentifier: "apply-native-fail",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(ResolveUIRequest).toHaveBeenCalledWith(
		"apply-native-fail",

		false,
	);
};
