/**
 * # Sky/Test/EditorBridge/Function/OpenFileThroughWorkbench.ts: test body for opening a file through _workbench.open with the 0-based group column.
 *
 * @module Test/EditorBridge/Function/OpenFileThroughWorkbench
 */

import { expect } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert an open file goes through _workbench.open with the 0-based group column. */
export default async (): Promise<void> => {
	const { Bridge, Invoke, ResolveUIRequest, Workbench } =
		await BuildInstall();

	await Bridge.Emit("sky://editor/openDocument", {
		Payload: { uri: "file:///a.ts", viewColumn: 2 },

		RequestIdentifier: "open-file",
	});

	expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
		"_workbench.open",

		expect.objectContaining({ path: "/a.ts" }),

		[1, { preserveFocus: false }],
	);

	expect(ResolveUIRequest).toHaveBeenCalledWith("open-file", true);

	expect(
		Invoke.mock.calls.some(
			([Command, Args]) =>
				Command === "MountainIPCInvoke" &&
				Args?.method === "nativeHost:openExternal",
		),
	).toBe(false);
};
