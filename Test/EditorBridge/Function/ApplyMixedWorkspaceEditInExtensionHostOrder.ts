/**
 * # Sky/Test/EditorBridge/Function/ApplyMixedWorkspaceEditInExtensionHostOrder.ts: test body for applying mixed WorkspaceEdit text edits and file operations in extension-host order.
 *
 * @module Test/EditorBridge/Function/ApplyMixedWorkspaceEditInExtensionHostOrder
 */

import { expect, vi } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert mixed text edits and file operations apply in extension-host order. */
export default async (): Promise<void> => {
	const Order: string[] = [];

	const BulkEdit = {
		apply: vi.fn(async () => {
			Order.push("bulk");
		}),
	};

	const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
		BulkEdit,
	});

	Invoke.mockImplementation(async (_Command: string, Args: any) => {
		if (Args?.method === "file:rename") Order.push("rename");

		return true;
	});

	await Bridge.Emit("sky://workspace/applyEdit", {
		Payload: {
			_edits: [
				{
					_type: 1,

					from: "file:///a.ts",

					to: "file:///b.ts",
				},

				{
					_type: 2,

					edit: {
						_newText: "new",

						_range: {
							_end: { _character: 0, _line: 0 },

							_start: { _character: 0, _line: 0 },
						},
					},

					uri: "file:///b.ts",
				},
			],
		},

		RequestIdentifier: "apply-mixed",
	});

	expect(Order).toEqual(["rename", "bulk"]);

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
		method: "file:rename",

		params: ["file:///a.ts", "file:///b.ts", { overwrite: false }],
	});

	expect(ResolveUIRequest).toHaveBeenCalledWith("apply-mixed", true);
};
