/**
 * # Sky/Test/EditorBridge/Function/ApplyTextEditsThroughBulkEditWithoutEditor.ts: test body for applying editor/apply-text-edits through BulkEdit when no editor is listed.
 *
 * @module Test/EditorBridge/Function/ApplyTextEditsThroughBulkEditWithoutEditor
 */

import { expect, vi } from "vitest";

import InstallEditorOperations from "../../../Source/Function/Sky/Bridge/InstallEditorOperations.js";
import {
	CreateFakeBridge,
	CreateFakeURI,
	InstallFakeDOM,
	InstallFakeServices,
} from "../../FakeBridge.js";

/** Assert editor/apply-text-edits applies through BulkEdit when no editor is listed. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const ModelURI: any = {
		authority: "",

		fragment: "",

		fsPath: "c:\\Work\\file.ts",

		path: "/c:/Work/file.ts",

		query: "",

		scheme: "file",

		toString: () => "file:///c%3A/Work/file.ts",

		with: (Change: any) => ({ ...ModelURI, ...Change }),
	};

	const Captured: any[][] = [];

	const BulkEdit = {
		apply: vi.fn(async (Edits: any[]) => {
			Captured.push(Edits);

			return { ariaSummary: "", isApplied: true };
		}),
	};

	const Services: Record<string, any> = {
		BulkEdit,

		CodeEditorService: {
			listCodeEditors: () => [],

			onCodeEditorAdd: vi.fn(),

			onCodeEditorRemove: vi.fn(),
		},

		Models: {
			getModel: vi.fn(),

			getModels: () => [{ applyEdits: vi.fn(), uri: ModelURI }],
		},

		TextFile: { files: { onDidSave: vi.fn() } },

		URI: CreateFakeURI(),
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
					_end: { _character: 0, _line: 0 },
					_start: { _character: 0, _line: 0 },
				},
				text: "runtime-probe-editorEdit",
			},
		],
		uri: "file:///C:/Work/file.ts",
	});

	expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

	expect(Captured[0]![0].resource).toBe(ModelURI);
};
