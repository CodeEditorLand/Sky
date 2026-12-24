/**
 * # Sky/Test/WebviewBridge.test.ts: behavior tests for the webview bridge installer.
 *
 * @module Test/WebviewBridge
 *
 * ## Contract
 *
 * - `InstallWebView` registers the webview panel/view/custom-editor channels
 *   and is the sole owner of the `cel:webview:message` relay.
 * - `WebviewPostMessage` decodes base64 `buffers` into `ArrayBuffer`s, revives
 *   `$$vscode_array_buffer_reference$$` placeholders in the JSON message,
 *   posts the message with its transfer list into the parked webview, and
 *   relays `cel:webview:post-message`.
 * - `WebviewMessage` posts the legacy `{ method, panelId, params }` message to
 *   the parked panel and relays `cel:webview:message`.
 * - Custom editors dispatch the `webview.customEditor.*` effect family
 *   (`create`, `resolve`, `dispose`, `save`, `saveAs`, `undo`, `redo`,
 *   `revert`, `disposeEdits`) through `DispatchFrontendCommand` and keep a
 *   lightweight `ICustomEditorModel` (`canHotExit` false); Mountain's
 *   `Webview` effect routes the same family and `CustomEditorProvider` emits
 *   `sky://editor/apply-text-edits` (cross-package source contract checks;
 *   the workbench custom-editor service is not executed).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The parked webview is a fake object with `postMessage`; the real iframe
 *   and message-port plumbing are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallWebView from "../Source/Function/Sky/Bridge/InstallWebView.js";

import { CreateFakeBridge, InstallFakeDom } from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

/** Reads `<Relative>.rs` plus every `.rs` file under `<Relative>/` in sorted order. */
const ReadTree = (Relative: string): string => {
	const Files: string[] = [];

	const File = path.join(LandRoot, `${Relative}.rs`);

	if (fs.existsSync(File)) {
		Files.push(File);
	}

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Dir: string): void => {
			for (const Entry of fs.readdirSync(Dir, { withFileTypes: true })) {
				const At = path.join(Dir, Entry.name);

				if (Entry.isDirectory()) {
					Walk(At);
				} else if (Entry.isFile() && Entry.name.endsWith(".rs")) {
					Files.push(At);
				}
			}
		};

		Walk(Tree);
	}

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};

const Webview = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallWebView.ts",
);

const WebviewEffect = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Webview",
);

const CustomEditorProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/Workspace/CustomEditorProvider.rs",
);

const Install = async () => {
	const { Dispatched } = InstallFakeDom();

	const PostMessage = vi.fn();

	const WebviewHandle = { postMessage: PostMessage };

	(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ = new Map([
		[7, { webview: WebviewHandle }],
	]);

	const Invoke = vi.fn(async () => undefined);

	const Bridge = CreateFakeBridge();

	await InstallWebView({
		ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

		Invoke,

		Register: Bridge.Register,
	});

	return { Bridge, Dispatched, Invoke, PostMessage, WebviewHandle };
};

describe("webview bridge behavior", () => {
	it("registers the webview channels", async () => {
		const { Bridge } = await Install();

		for (const Channel of [
			"sky://webview/create",

			"sky://webview/set-html",

			"sky://webview/post-message",

			"sky://webview/message",

			"sky://webview/registerView",

			"sky://webview/unregisterView",

			"sky://webview/reveal",

			"sky://webview/dispose",

			"sky://webview/registerCustomEditor",

			"sky://webview/unregisterCustomEditor",

			"sky://webview/registerSerializer",

			"sky://webview/unregisterSerializer",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}
	});

	it("decodes base64 buffers and revives array-buffer placeholders for postMessage", async () => {
		const { Bridge, Dispatched, PostMessage } = await Install();

		const RawMessage = JSON.stringify({
			buf: {
				$$vscode_array_buffer_reference$$: true,

				index: 0,

				view: { byteLength: 3, byteOffset: 0, type: 2 },
			},
		});

		await Bridge.Emit("sky://webview/post-message", {
			buffers: ["AQID"],

			handle: 7,

			message: RawMessage,
		});

		expect(PostMessage).toHaveBeenCalledTimes(1);

		const [Message, Transfer] = PostMessage.mock.calls[0]!;

		expect(Message.buf).toBeInstanceOf(Uint8Array);

		expect(Array.from(Message.buf)).toEqual([1, 2, 3]);

		expect(Transfer).toHaveLength(1);

		expect(Transfer[0]).toBeInstanceOf(ArrayBuffer);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:webview:post-message",
			),
		).toBe(true);
	});

	it("posts the legacy webview message and relays cel:webview:message", async () => {
		const { Bridge, Dispatched, PostMessage } = await Install();

		await Bridge.Emit("sky://webview/message", {
			method: "webview.postMessage",

			panelId: 7,

			params: { text: "hello" },
		});

		expect(PostMessage).toHaveBeenCalledWith({ text: "hello" });

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:webview:message" &&
					(Event.Detail as any)?.panelId === 7 &&
					(Event.Detail as any)?.method === "webview.postMessage",
			),
		).toBe(true);
	});
});

describe("custom editor effect family contracts", () => {
	it("Sky and Mountain route the same webview.customEditor.* effects", () => {
		for (const Effect of [
			"create",

			"resolve",

			"dispose",

			"save",

			"saveAs",

			"undo",

			"redo",

			"revert",

			"disposeEdits",
		]) {
			expect(Webview, Effect).toContain(`webview.customEditor.${Effect}`);

			expect(WebviewEffect, Effect).toContain(
				`webview.customEditor.${Effect}`,
			);
		}

		expect(Webview).toContain("ICustomEditorService");

		expect(Webview).toContain("canHotExit");

		expect(Webview).toContain("DispatchFrontendCommand");

		expect(CustomEditorProvider).toContain("sky://editor/apply-text-edits");
	});
});
