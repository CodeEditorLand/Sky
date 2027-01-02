/**
 * # Sky/Test/EditorBridge/Function/ApplyWorkspaceEditUnderNativeRPC.ts: test body for applying WorkspaceEdit through BulkEdit.apply under native RPC.
 *
 * @module Test/EditorBridge/Function/ApplyWorkspaceEditUnderNativeRPC
 */

import { expect, vi } from "vitest";

import { Flush } from "../../FakeBridge.js";

import Global from "../Value/NativeExtensionHostRPCGlobal.js";

import BuildInstall from "./BuildInstall.js";

/** Assert WorkspaceEdit applies through BulkEdit.apply under native RPC and resolves only after it. */
export default async (): Promise<void> => {
	Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

	let ReleaseApply: (() => void) | undefined;

	const BulkEdit = {
		apply: vi.fn(
			() =>
				new Promise<void>((Resolve) => {
					ReleaseApply = Resolve;
				}),
		),
	};

	const { Bridge, ResolveUIRequest } = await BuildInstall({
		BulkEdit,
	});

	const Emission = Bridge.Emit("sky://workspace/applyEdit", {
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

							text: "applied",
						},
					],

					resource: "file:///native.ts",
				},
			],
		},

		RequestIdentifier: "apply-native",
	});

	await Flush();

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(ResolveUIRequest).not.toHaveBeenCalled();

	ReleaseApply?.();

	await Emission;

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-native", true);
};
