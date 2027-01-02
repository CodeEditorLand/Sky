/**
 * # Sky/Test/EditorBridge/Function/ShowTextDocumentBesideAndExternal.ts: test body for showTextDocument mapping position -2 to Beside and external schemes to openExternal.
 *
 * @module Test/EditorBridge/Function/ShowTextDocumentBesideAndExternal
 */

import { expect } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert showTextDocument maps position -2 to Beside and external schemes to openExternal. */
export default async (): Promise<void> => {
	const { Bridge, Invoke, ResolveUIRequest, Workbench } =
		await BuildInstall();

	await Bridge.Emit("sky://window/showTextDocument", {
		Payload: {
			position: -2,

			uri: "file:///a.ts",
		},

		RequestIdentifier: "show-beside",
	});

	expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
		"_workbench.open",

		expect.anything(),

		[-2, { preserveFocus: false }],
	);

	expect(ResolveUIRequest).toHaveBeenCalledWith(
		"show-beside",

		expect.objectContaining({ viewColumn: -2 }),
	);

	Workbench.commands.executeCommand.mockClear();

	await Bridge.Emit("sky://window/showTextDocument", {
		Payload: { uri: "https://example.com" },

		RequestIdentifier: "show-external",
	});

	expect(
		Invoke.mock.calls.some(
			([Command, Args]) =>
				Command === "MountainIPCInvoke" &&
				Args?.method === "nativeHost:openExternal" &&
				Args?.params?.[0] === "https://example.com",
		),
	).toBe(true);

	expect(ResolveUIRequest).toHaveBeenCalledWith("show-external", {
		uri: "https://example.com",

		viewColumn: null,
	});

	expect(Workbench.commands.executeCommand).not.toHaveBeenCalled();
};
