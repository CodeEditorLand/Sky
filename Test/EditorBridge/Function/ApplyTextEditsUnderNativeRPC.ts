/**
 * # Sky/Test/EditorBridge/Function/ApplyTextEditsUnderNativeRPC.ts: test body for applying editor/apply-text-edits under native RPC with stock-renderer forwarders skipped.
 *
 * @module Test/EditorBridge/Function/ApplyTextEditsUnderNativeRPC
 */

import { expect, vi } from "vitest";

import InstallEditorOperations from "../../../Source/Function/Sky/Bridge/InstallEditorOperations.js";
import {
	CreateFakeBridge,
	InstallFakeDOM,
	InstallFakeServices,
} from "../../FakeBridge.js";
import Global from "../Value/NativeExtensionHostRPCGlobal.js";

/** Assert editor/apply-text-edits applies under native RPC while the stock-renderer forwarders stay skipped. */
export default async (): Promise<void> => {
	Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

	InstallFakeDOM();

	const ExecuteEdits = vi.fn();

	const onDidChangeModelContent = vi.fn();

	const FakeEditor: any = {
		executeEdits: ExecuteEdits,

		getModel: () => ({
			uri: { toString: () => "file:///native.ts" },
		}),

		onDidChangeModelContent,
	};

	const onCodeEditorAdd = vi.fn();

	const onCodeEditorRemove = vi.fn();

	const onDidSave = vi.fn();

	const Services: Record<string, any> = {
		CodeEditorService: {
			listCodeEditors: () => [FakeEditor],

			onCodeEditorAdd,

			onCodeEditorRemove,
		},

		TextFile: { files: { onDidSave } },
	};

	InstallFakeServices(Services);

	const Bridge = CreateFakeBridge();

	await InstallEditorOperations({
		GetServices: () => Services,

		Invoke: vi.fn(async () => undefined),

		Register: Bridge.Register,
	});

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

	// Stock renderer owns document sync and save in native mode: the legacy
	// `sky:model:contentChanged` and `textFile:save` forwarders stay skipped.
	expect(onCodeEditorAdd).not.toHaveBeenCalled();

	expect(onCodeEditorRemove).not.toHaveBeenCalled();

	expect(onDidSave).not.toHaveBeenCalled();

	expect(onDidChangeModelContent).not.toHaveBeenCalled();
};
