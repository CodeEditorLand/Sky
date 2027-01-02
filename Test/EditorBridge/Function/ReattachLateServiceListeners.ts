/**
 * # Sky/Test/EditorBridge/Function/ReattachLateServiceListeners.ts: test body for late cel:services-ready listener re-attachment.
 *
 * @module Test/EditorBridge/Function/ReattachLateServiceListeners
 */

import { expect, vi } from "vitest";

import InstallEditorOperations from "../../../Source/Function/Sky/Bridge/InstallEditorOperations.js";
import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "../../FakeBridge.js";

/** Assert late cel:services-ready re-attaches every workbench listener once without double-subscribing. */
export default async (): Promise<void> => {
	const { Window } = InstallFakeDOM();

	// Install with an empty service bag: every workbench listener section
	// must skip without throwing and wait for `cel:services-ready`.
	const Services: Record<string, any> = {};

	InstallFakeServices(Services);

	const Bridge = CreateFakeBridge();

	const Invoke = vi.fn(async () => undefined);

	await InstallEditorOperations({
		GetServices: () => Services,

		Invoke,

		Register: Bridge.Register,
	});

	let ActiveEditorCallback: ((Editor: any) => void) | undefined;

	const onDidChangeActiveCodeEditor = vi.fn((Callback: any) => {
		ActiveEditorCallback = Callback;

		return { dispose: vi.fn() };
	});

	let SaveCallback: ((Event: any) => void) | undefined;

	const onDidSave = vi.fn((Callback: any) => {
		SaveCallback = Callback;
	});

	const onDidActiveEditorChange = vi.fn(() => ({ dispose: vi.fn() }));

	const onDidVisibleEditorsChange = vi.fn(() => ({ dispose: vi.fn() }));

	const onDidCloseEditor = vi.fn(() => ({ dispose: vi.fn() }));

	const Group: any = {
		closeEditors: vi.fn(async () => true),

		count: 0,

		editors: [],

		id: 1,

		index: 0,

		onDidModelChange: vi.fn(),

		onDidMoveEditor: vi.fn(),
	};

	const onDidChangeActiveGroup = vi.fn();

	const onDidAddGroup = vi.fn();

	const onDidRemoveGroup = vi.fn();

	const EditorGroups: any = {
		activeGroup: Group,

		getGroup: vi.fn(() => Group),

		groups: [Group],

		onDidAddGroup,

		onDidChangeActiveGroup,

		onDidCloseEditor,

		onDidRemoveGroup,
	};

	const Editor: any = {
		activeEditor: null,

		activeEditorPane: undefined,

		onDidActiveEditorChange,

		onDidCloseEditor,

		onDidVisibleEditorsChange,

		visibleTextEditorControls: [],
	};

	const CodeEditorService: any = {
		listCodeEditors: vi.fn(() => []),

		onCodeEditorAdd: vi.fn(),

		onCodeEditorRemove: vi.fn(),

		onDidChangeActiveCodeEditor,
	};

	Object.assign(Services, {
		CodeEditorService,

		Editor,

		EditorGroups,

		TextFile: { files: { onDidSave } },
	});

	Window.Dispatch("cel:services-ready");

	expect(onDidChangeActiveCodeEditor).toHaveBeenCalledTimes(1);

	expect(onDidSave).toHaveBeenCalledTimes(1);

	expect(onDidActiveEditorChange).toHaveBeenCalledTimes(1);

	expect(onDidVisibleEditorsChange).toHaveBeenCalledTimes(1);

	expect(onDidChangeActiveGroup).toHaveBeenCalledTimes(1);

	expect(onDidRemoveGroup).toHaveBeenCalledTimes(1);

	expect(onDidAddGroup).toHaveBeenCalledTimes(2);

	expect(onDidCloseEditor).toHaveBeenCalledTimes(2);

	// A second `cel:services-ready` must not double-subscribe any section.
	Window.Dispatch("cel:services-ready");

	expect(onDidChangeActiveCodeEditor).toHaveBeenCalledTimes(1);

	expect(onDidSave).toHaveBeenCalledTimes(1);

	expect(onDidActiveEditorChange).toHaveBeenCalledTimes(1);

	expect(onDidVisibleEditorsChange).toHaveBeenCalledTimes(1);

	expect(onDidChangeActiveGroup).toHaveBeenCalledTimes(1);

	expect(onDidRemoveGroup).toHaveBeenCalledTimes(1);

	expect(onDidAddGroup).toHaveBeenCalledTimes(2);

	expect(onDidCloseEditor).toHaveBeenCalledTimes(2);

	// The late-attached listeners are live: an active-editor change emits
	// `sky:editor:activeChanged` and a workbench save emits `textFile:save`.
	const FakeEditor: any = {
		getModel: () => ({ uri: { toString: () => "file:///late.ts" } }),

		getSelections: () => [],

		onDidChangeConfiguration: vi.fn(() => ({ dispose: vi.fn() })),

		onDidChangeCursorSelection: vi.fn(() => ({ dispose: vi.fn() })),

		onDidScrollChange: vi.fn(() => ({ dispose: vi.fn() })),
	};

	ActiveEditorCallback?.(FakeEditor);

	SaveCallback?.({
		model: {
			resource: {
				fsPath: "C:/late.ts",

				path: "/late.ts",

				toString: () => "file:///late.ts",
			},
		},
	});

	await Flush();

	const Methods = Invoke.mock.calls
		.filter((Call) => Call[0] === "MountainIPCInvoke")
		.map((Call) => (Call[1] as any)?.method);

	expect(Methods).toContain("sky:editor:activeChanged");

	expect(Methods).toContain("textFile:save");
};
