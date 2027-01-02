/**
 * # Sky/Test/EditorBridge/Function/BuildInstall.ts: installs the editor/output bridge with fake workbench, IPC and service doubles.
 *
 * @module Test/EditorBridge/Function/BuildInstall
 */

import { vi } from "vitest";

import InstallEditorAndOutput from "../../../Source/Function/Sky/Bridge/InstallEditorAndOutput.js";

import { CreateFakeBridge, CreateFakeURI, InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";

/** Install the editor/output bridge with fake workbench, IPC and service doubles. */
export default async (
	ExtraServices: Record<string, unknown> = {},
) => {
	InstallFakeDOM();

	InstallFakeServices({
		EditorGroups: {
			groups: [
				{
					editors: [
						{
							editorId: "e1",

							resource: { toString: () => "file:///a.ts" },

							typeId: "text",
						},
					],
					id: 1,
				},
			],
		},

		URI: CreateFakeURI(),

		...ExtraServices,
	} satisfies Record<string, unknown>);

	const URI = CreateFakeURI();

	const Workbench = {
		commands: { executeCommand: vi.fn(async () => true) },

		env: { openUri: vi.fn(async () => true) },
	};

	const Bridge = CreateFakeBridge();

	const Invoke = vi.fn(async () => true);

	const ResolveUIRequest = vi.fn();

	const OutputChannels = new Map<string, string[]>();

	await InstallEditorAndOutput({
		BuildOpenArg: (Source: any) => {
			const Base =
				typeof Source === "string" ? URI.parse(Source) : Source;

			return {
				...Base,

				toString: () => Base?.toString?.() ?? "file:///a.ts",
			};
		},

		GetOrCreateChannel: (ID: string) => {
			if (!OutputChannels.has(ID)) OutputChannels.set(ID, []);

			return OutputChannels.get(ID)!;
		},

		GetWorkbench: () => Workbench as any,

		Invoke,

		OutputChannels,

		Register: Bridge.Register,

		ResolveUIRequest,
	});

	return { Bridge, Invoke, ResolveUIRequest, Workbench };
};
