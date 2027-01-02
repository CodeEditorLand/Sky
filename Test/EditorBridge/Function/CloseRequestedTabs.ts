/**
 * # Sky/Test/EditorBridge/Function/CloseRequestedTabs.ts: test body for closing requested tabs through EditorGroups.closeEditors and removing emptied groups.
 *
 * @module Test/EditorBridge/Function/CloseRequestedTabs
 */

import { expect, vi } from "vitest";

import InstallEditorOperations from "../../../Source/Function/Sky/Bridge/InstallEditorOperations.js";
import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "../../FakeBridge.js";

/** Assert requested tabs close through EditorGroups.closeEditors and emptied groups are removed. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const Editor = {
		editorId: "e1",

		resource: { toString: () => "file:///a.ts" },

		typeId: "text",
	};

	const Group: any = {
		closeAllEditors: vi.fn(async () => {
			Group.count = 0;

			return true;
		}),

		closeEditors: vi.fn(async () => true),

		count: 1,

		editors: [Editor],

		id: 1,
	};

	const EditorGroups = {
		getGroup: vi.fn((ID: number) => (ID === 1 ? Group : undefined)),

		groups: [Group],

		removeGroup: vi.fn(),
	};

	const Services: Record<string, unknown> = { EditorGroups };

	InstallFakeServices(Services);

	const Bridge = CreateFakeBridge();

	await InstallEditorOperations({
		GetServices: () => Services,

		Invoke: vi.fn(async () => undefined),

		Register: Bridge.Register,
	});

	await Bridge.Emit("sky://editor/tab-close", {
		preserveFocus: true,

		tabIDs: ["1~e1-text-file:///a.ts"],
	});

	expect(Group.closeEditors).toHaveBeenCalledWith([Editor], {
		preserveFocus: true,
	});

	await Bridge.Emit("sky://editor/tab-close", {
		preserveFocus: false,

		tabs: [
			{
				groupId: 1,

				id: "1~e1-text-file:///a.ts",

				index: 0,

				uri: "file:///a.ts",
			},
		],
	});

	expect(Group.closeEditors).toHaveBeenLastCalledWith([Editor], {
		preserveFocus: false,
	});

	await Bridge.Emit("sky://editor/tab-group-close", {
		groupIDs: ["1"],

		preserveFocus: true,
	});

	expect(Group.closeAllEditors).toHaveBeenCalledTimes(1);

	Group.count = 0;

	await Flush();

	expect(EditorGroups.removeGroup).toHaveBeenCalledWith(Group);

	Group.count = 0;

	await Bridge.Emit("sky://editor/tab-group-close", {
		groups: [{ id: "1" }],
	});

	expect(Group.closeAllEditors).toHaveBeenCalledTimes(2);
};
