/**
 * # Sky/Test/EditorBridge/Function/ApplyFireAndForgetEditorEditsUnderNativeRPC.ts: test body for applying fire-and-forget editor/applyEdits under native RPC.
 *
 * @module Test/EditorBridge/Function/ApplyFireAndForgetEditorEditsUnderNativeRPC
 */

import { expect, vi } from "vitest";

import Global from "../Value/NativeExtensionHostRPCGlobal.js";

import BuildInstall from "./BuildInstall.js";

/** Assert fire-and-forget editor/applyEdits applies under native RPC. */
export default async (): Promise<void> => {
	Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

	const BulkEdit = { apply: vi.fn(async () => undefined) };

	const { Bridge } = await BuildInstall({ BulkEdit });

	await Bridge.Emit("sky://editor/applyEdits", {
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

						text: "fire-and-forget",
					},
				],

				resource: "file:///native.ts",
			},
		],
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);
};
