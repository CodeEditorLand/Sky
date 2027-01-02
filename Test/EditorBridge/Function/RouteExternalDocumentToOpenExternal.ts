/**
 * # Sky/Test/EditorBridge/Function/RouteExternalDocumentToOpenExternal.ts: test body for routing external EditorOpenDocument schemes to nativeHost:openExternal.
 *
 * @module Test/EditorBridge/Function/RouteExternalDocumentToOpenExternal
 */

import { expect } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert external EditorOpenDocument schemes route to nativeHost:openExternal without opening an editor tab. */
export default async (): Promise<void> => {
	const { Bridge, Invoke, ResolveUIRequest, Workbench } =
		await BuildInstall();

	await Bridge.Emit("sky://editor/openDocument", {
		Payload: { uri: "https://example.com/page" },

		RequestIdentifier: "open-external",
	});

	expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
		method: "nativeHost:openExternal",

		params: ["https://example.com/page"],
	});

	expect(ResolveUIRequest).toHaveBeenCalledWith("open-external", true);

	expect(Workbench.commands.executeCommand).not.toHaveBeenCalled();
};
