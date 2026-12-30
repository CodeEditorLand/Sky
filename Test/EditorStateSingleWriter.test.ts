/**
 * # Sky/Test/EditorStateSingleWriter.test.ts: native-RPC editor-state single-writer gate.
 *
 * @module Test/EditorStateSingleWriter
 *
 * ## Contract
 *
 * - Under `__LAND_EXTHOST_NATIVE_RPC__ === true`, `InstallEditorOperations`
 *   does not subscribe the legacy active-editor, visible-editors or
 *   tab/group forwarders (`sky:editor:activeChanged`, `selectionChanged`,
 *   `visibleRangesChanged`, `optionsChanged`, `visibleChanged`,
 *   `tabsChanged`, `viewColumnChanged`), including on a later
 *   `cel:services-ready` retry.
 * - The `sky://editor/apply-text-edits` handler still applies edits in native
 *   mode (only the legacy state forwarders are skipped).
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallEditorOperations from "../Source/Function/Sky/Bridge/InstallEditorOperations.js";

import {
	CreateFakeBridge,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Global = globalThis as unknown as {

	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

afterEach(() => {
	if (Original === undefined) delete Global.__LAND_EXTHOST_NATIVE_RPC__;

	else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
});

describe("native extension-host RPC editor-state single writer", () => {
	it("skips legacy active/visible/tab forwarders but still applies text edits", async () => {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		const { Window } = InstallFakeDOM();

		const ExecuteEdits = vi.fn();

		const onDidChangeActiveCodeEditor = vi.fn(() => ({
			dispose: vi.fn(),
		}));

		const onDidVisibleEditorsChange = vi.fn(() => ({
			dispose: vi.fn(),
		}));

		const onDidChangeActiveGroup = vi.fn();

		const onDidAddGroup = vi.fn();

		const onDidRemoveGroup = vi.fn();

		const onDidModelChange = vi.fn();

		const onDidMoveEditor = vi.fn();

		const Group: any = {
			closeEditors: vi.fn(async () => true),

			count: 1,

			editors: [],

			id: 1,

			index: 0,

			onDidModelChange,

			onDidMoveEditor,
		};

		const Services: Record<string, any> = {
			CodeEditorService: {
				listCodeEditors: () => [
					{
						executeEdits: ExecuteEdits,

						getModel: () => ({
							uri: { toString: () => "file:///native.ts" },
						}),
					},
				],

				onCodeEditorAdd: vi.fn(),

				onCodeEditorRemove: vi.fn(),

				onDidChangeActiveCodeEditor,
			},

			Editor: {
				onDidVisibleEditorsChange,

				visibleTextEditorControls: [],
			},

			EditorGroups: {
				activeGroup: Group,

				groups: [Group],

				onDidAddGroup,

				onDidChangeActiveGroup,

				onDidRemoveGroup,
			},
		};

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		const Invoke = vi.fn(async () => undefined);

		await InstallEditorOperations({
			GetServices: () => Services,

			Invoke,

			Register: Bridge.Register,
		});

		Window.Dispatch("cel:services-ready");

		expect(onDidChangeActiveCodeEditor).not.toHaveBeenCalled();

		expect(onDidVisibleEditorsChange).not.toHaveBeenCalled();

		expect(onDidChangeActiveGroup).not.toHaveBeenCalled();

		expect(onDidAddGroup).not.toHaveBeenCalled();

		expect(onDidRemoveGroup).not.toHaveBeenCalled();

		expect(onDidModelChange).not.toHaveBeenCalled();

		expect(onDidMoveEditor).not.toHaveBeenCalled();

		await Bridge.Emit("sky://editor/apply-text-edits", {
			edits: [
				{
					range: {
						endColumn: 1,

						endLineNumber: 1,

						startColumn: 1,

						startLineNumber: 1,
					},

					text: "hello",
				},
			],

			uri: "file:///native.ts",
		});

		expect(ExecuteEdits).toHaveBeenCalledTimes(1);

		expect(ExecuteEdits.mock.calls[0]![0]).toBe("extension-host");

		expect(ExecuteEdits.mock.calls[0]![1]).toEqual([
			expect.objectContaining({ text: "hello" }),
		]);

		const Methods = Invoke.mock.calls
			.filter((Call) => Call[0] === "MountainIPCInvoke")
			.map((Call) => (Call[1] as any)?.method);

		expect(Methods).not.toContain("sky:editor:activeChanged");

		expect(Methods).not.toContain("sky:editor:visibleChanged");

		expect(Methods).not.toContain("sky:editor:tabsChanged");
	});
});
