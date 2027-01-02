/**
 * # Sky/Test/EditorBridge/Function/ShowTextDocumentNormalizeAndReply.ts: test body for showTextDocument normalizing position and options and replying with the editor id.
 *
 * @module Test/EditorBridge/Function/ShowTextDocumentNormalizeAndReply
 */

import { expect } from "vitest";

import BuildInstall from "./BuildInstall.js";

/** Assert showTextDocument normalizes position and options and replies with the editor id. */
export default async (): Promise<void> => {
	const { Bridge, ResolveUIRequest, Workbench } = await BuildInstall();

	const Selection = {
		endColumn: 3,

		endLineNumber: 2,

		startColumn: 1,

		startLineNumber: 2,
	};

	await Bridge.Emit("sky://window/showTextDocument", {
		Payload: {
			pinned: true,

			position: 2,

			preserveFocus: true,

			selection: Selection,

			uri: "file:///a.ts",
		},

		RequestIdentifier: "show-1",
	});

	expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
		"_workbench.open",

		expect.objectContaining({ path: "/a.ts" }),

		[
			2,

			{
				pinned: true,

				preserveFocus: true,

				selection: Selection,
			},
		],
	);

	expect(ResolveUIRequest).toHaveBeenCalledWith("show-1", {
		editorId: "1~e1-text-file:///a.ts",

		preserveFocus: true,

		uri: "file:///a.ts",

		viewColumn: 3,
	});
};
