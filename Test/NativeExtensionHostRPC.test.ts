/**
 * # Sky/Test/NativeExtensionHostRPC.test.ts: native extension-host RPC accessor and build-define contract.
 *
 * @module Test/NativeExtensionHostRPC
 *
 * ## Contract
 *
 * - `IsNativeExtensionHostRPC` reads the runtime `__LAND_EXTHOST_NATIVE_RPC__`
 *   global only when the build-time define is absent, and treats only the
 *   boolean `true` as active.
 * - The generated `SkyBridgeAdapters.ts` policy guards consume the accessor:
 *   each family adapter exposes `NativeExtensionHostOwns()` (ownership rows AND
 *   native-RPC mode) and `StockOwnsExtHost` (ownership rows only); the typed
 *   adapter guard behaviour is covered in `BridgeAdaptersGeneration.test.ts`.
 *   Migrated installers no longer import `IsNativeExtensionHostRPC` directly;
 *   this file keeps the negative source scan of the installers (no direct
 *   runtime flag reads) plus the runtime accessor check. The generated policy
 *   behaviour they delegate to is covered by the owner tests:
 *   `CommandsBridge.test.ts` (round-trip ownership), `EditorBridge.test.ts`
 *   (apply paths active under native RPC), `LanguageFeatures.test.ts`,
 *   `TestingNativeYield.test.ts` and `DebugNativeYield.test.ts` (family yield),
 *   `TaskServiceBridge.test.ts` (task bootstrap) and
 *   `BridgeAdaptersGeneration.test.ts` (generated guard rows).
 * - `astro.config.ts` bakes `__LAND_EXTHOST_NATIVE_RPC__` as `false` only when
 *   no emitted page can load Wind's preload (the pages that do are
 *   Electron, Mountain, BrowserProxy, Bundled/Electron and an electron manifest).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Negative source inspection of the installers, the astro.config build-define
 *   contract, plus runtime behaviour for the accessor and the Rest IPCRenderer
 *   run-action listener; no bundler build is run here, so the define-folded
 *   branch is verified by the config contract. Owner behaviour for the yielded
 *   flows lives in the tests named above.
 * - Decision (task-158): the installer negative source scans and the
 *   astro.config define literal stay in this test as explicit negative/build
 *   contracts; moving them to a Maintain import/build gate is deferred until
 *   that gate also covers generated SkyBridgeAdapters family imports.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import IPCRendererClass from "../../Rest/Configuration/Source/Rewrite/Polyfill/IPCRenderer/Class/IPCRendererImpl.js";
import { IsNativeExtensionHostRPC } from "../Source/Function/Sky/Bridge/NativeExtensionHostRPC.js";
import { Flush } from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const BridgeRoot = path.join(
	SkyRoot,

	"Source",

	"Function",

	"Sky",

	"Bridge",
);

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(BridgeRoot, Relative), "utf8");

/** Concatenated source of the decomposed `InstallSkyBridge` leaves. */
const ReadSkyBridge = (Directory: string): string =>
	fs
		.readdirSync(Directory, { withFileTypes: true })
		.map((Entry) =>
			Entry.isDirectory()
				? ReadSkyBridge(path.join(Directory, Entry.name))
				: fs.readFileSync(path.join(Directory, Entry.name), "utf8"),
		)
		.join("\n");

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

afterEach(() => {
	if (Original === undefined) delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
});

describe("native extension-host RPC accessor", () => {
	it("reads the runtime global when the build define is absent", () => {
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;

		expect(IsNativeExtensionHostRPC()).toBe(false);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		expect(IsNativeExtensionHostRPC()).toBe(true);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = "true";

		expect(IsNativeExtensionHostRPC()).toBe(false);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = 1;

		expect(IsNativeExtensionHostRPC()).toBe(false);
	});

	it("installers use generated policy guards instead of reading the runtime flag directly", () => {
		for (const Relative of [
			"InstallCommands.ts",

			"InstallSimpleRelays.ts",

			"InstallDiagnostics.ts",

			"InstallDebug.ts",

			"InstallTaskService.ts",
		]) {
			const Source = Read(Relative);

			expect(Source, Relative).not.toContain("IsNativeExtensionHostRPC");

			expect(Source, Relative).not.toContain(
				"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
			);
		}

		const EditorAndOutput = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorAndOutput"),
		);

		expect(EditorAndOutput).not.toContain("IsNativeExtensionHostRPC");

		expect(EditorAndOutput).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const EditorOperations = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorOperations"),
		);

		expect(EditorOperations).not.toContain("IsNativeExtensionHostRPC");

		expect(EditorOperations).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const ProgressTerminalWorkSpace = ReadSkyBridge(
			path.join(BridgeRoot, "InstallProgressTerminalWorkSpace"),
		);

		expect(ProgressTerminalWorkSpace).not.toContain(
			"IsNativeExtensionHostRPC",
		);

		expect(ProgressTerminalWorkSpace).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const WebView = ReadSkyBridge(path.join(BridgeRoot, "InstallWebView"));

		expect(WebView).not.toContain("IsNativeExtensionHostRPC");

		expect(WebView).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const TestingBridge = ReadSkyBridge(
			path.join(BridgeRoot, "InstallTests"),
		);

		expect(TestingBridge).not.toContain("IsNativeExtensionHostRPC");

		expect(TestingBridge).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const TasksAndDecorations = ReadSkyBridge(
			path.join(BridgeRoot, "InstallTasksAndDecorations"),
		);

		expect(TasksAndDecorations).not.toContain("IsNativeExtensionHostRPC");

		expect(TasksAndDecorations).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		expect(Read("NativeExtensionHostRPC.ts")).toContain(
			'typeof __LAND_EXTHOST_NATIVE_RPC__ !== "undefined"',
		);
	});

	it("leaves round-trip command payloads to Sky's command bridge", async () => {
		const Calls: Array<{ Args?: unknown; Command: string }> = [];

		const Callbacks: Array<(Raw: unknown) => void> = [];

		let Next = 1;

		const Invoke = async (Command: string, Args?: unknown) => {
			Calls.push({ Args, Command });

			return Command === "plugin:event|listen" ? Next++ : undefined;
		};

		const Host = globalThis as unknown as { window?: unknown };

		const OriginalWindow = Host.window;

		Host.window = {
			__TAURI_INTERNALS__: {
				invoke: Invoke,

				transformCallback: (Callback: (Raw: unknown) => void) => {
					const ID = Next++;

					Callbacks.push(Callback);

					return ID;
				},
			},
		};

		try {
			const Renderer = new IPCRendererClass();

			let Delivered = 0;

			let Received: unknown;

			const Listener = (_Event: unknown, Payload: unknown): void => {
				Delivered += 1;

				Received = Payload;
			};

			Renderer.on("vscode:runAction", Listener as any);

			await Flush();

			expect(Calls).toContainEqual(
				expect.objectContaining({
					Args: expect.objectContaining({
						event: "sky://command/execute",
					}),

					Command: "plugin:event|listen",
				}),
			);

			const Callback = Callbacks[0];

			expect(Callback).toBeTypeOf("function");

			// A round-trip payload carries RequestIdentifier; Sky's command bridge
			// owns it, so the Rest listener must not deliver it to the workbench.
			Callback!({
				payload: {
					Payload: { args: [], id: "workbench.action.files.save" },

					RequestIdentifier: "req-1",
				},
			});

			expect(Delivered).toBe(0);

			// Fire-and-forget payloads are mapped and delivered to the listener.
			Callback!({
				payload: {
					args: ["one"],

					id: "workbench.action.files.save",
				},
			});

			expect(Delivered).toBe(1);

			expect(Received).toEqual({
				args: ["one"],

				from: "api",

				id: "workbench.action.files.save",
			});

			Renderer.cleanup();
		} finally {
			if (OriginalWindow === undefined) delete Host.window;
			else Host.window = OriginalWindow;
		}
	});

	it("bakes the flag false only when no emitted page can load Wind's preload", () => {
		const Config = fs.readFileSync(
			path.join(SkyRoot, "astro.config.ts"),

			"utf8",
		);

		expect(Config).toContain(
			"__LAND_EXTHOST_NATIVE_RPC__: JSON.stringify(false)",
		);

		expect(Config).toContain('"Bundled/Electron"');

		expect(Config).toContain(
			'RestBundleState?.Manifest.variant === "electron"',
		);
	});
});
