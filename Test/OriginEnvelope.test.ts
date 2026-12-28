/**
 * # Sky/Test/OriginEnvelope.test.ts: typed request-origin provenance at Sky guards.
 *
 * @module Test/OriginEnvelope
 *
 * ## Contract
 *
 * - `Origin` / `StampOrigin` / `ReadOrigin` / `ResolveOrigin` keep the legacy
 *   shape guess only for unstamped frames; a stamped origin always wins.
 * - Under native extension-host RPC, a stamped `extHost` round-trip command,
 *   dialog or editor open is a duplicate of the raw ext-host frame the stock
 *   renderer already handled: Sky only settles Mountain's pending request and
 *   never executes/opens it a second time.
 * - A stamped `wind` (or `mountain`/`test`/`native`) round trip is owned and
 *   executed exactly once by Sky with the real result.
 * - Unstamped legacy frames keep the historical shape-based behavior.
 * - `MUST` fail on any violation; no silent skip.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
	CreateOriginEnvelope,
	LegacyOriginOf,
	Origin,
	ReadOrigin,
	ResolveOrigin,
	StampOrigin,
} from "@codeeditorland/common/Target/Function/Origin.js";

import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
	__CEL_SERVICES__?: unknown;
};

const OriginalNativeRPC = Global.__LAND_EXTHOST_NATIVE_RPC__;

const OriginalServices = Global.__CEL_SERVICES__;

afterEach(() => {
	if (OriginalNativeRPC === undefined)
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	else Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;

	if (OriginalServices === undefined) delete Global.__CEL_SERVICES__;
	else Global.__CEL_SERVICES__ = OriginalServices;

	vi.resetModules();
});

describe("shared Origin provenance helper", () => {
	it("stamps existing envelopes without adding another wrapper", () => {
		const Stamped = StampOrigin(Origin.Wind, {
			args: ["a"],
			id: "workbench.action.files.save",
		});

		expect(Stamped.Origin).toBe("wind");
		expect(ReadOrigin(Stamped)).toBe(Origin.Wind);
		expect(ReadOrigin({ id: "x" })).toBeUndefined();
		expect(ReadOrigin({ Origin: "bogus" })).toBeUndefined();

		const Envelope = CreateOriginEnvelope(
			Origin.ExtHost,
			"req-1",
			{ id: "x" },
		);

		expect(Envelope).toEqual({
			Origin: "extHost",
			Payload: { id: "x" },
			RequestIdentifier: "req-1",
		});
	});

	it("prefers a stamp over shape and falls back only when unstamped", () => {
		// Wind frame that happens to look like a wrapped ext-host request.
		expect(
			ResolveOrigin({
				Origin: "wind",
				Payload: { preserveFocus: true },
				RequestIdentifier: "req-w",
			}),
		).toMatchObject({
			Origin: Origin.Wind,
			Provenance: "stamped",
			RequestIdentifier: "req-w",
		});

		// Ext-host frame without any legacy shape hint.
		expect(
			ResolveOrigin({
				Origin: "extHost",
				Payload: { uri: "file:///a" },
			}),
		).toMatchObject({ Origin: Origin.ExtHost, Provenance: "stamped" });

		// Legacy shape fallback stays for unstamped frames.
		expect(
			LegacyOriginOf({
				Payload: { id: "x" },
				RequestIdentifier: "req-l",
			}),
		).toBe(Origin.ExtHost);

		expect(LegacyOriginOf({ preserveFocus: false })).toBe(Origin.ExtHost);

		expect(LegacyOriginOf({ id: "x" }, Origin.Mountain)).toBe(
			Origin.Mountain,
		);

		expect(ResolveOrigin({ id: "x" })).toMatchObject({
			Origin: Origin.Wind,
			Provenance: "legacy",
		});
	});
});

const InstallCommands = async (NativeRPC: boolean) => {
	if (NativeRPC) Global.__LAND_EXTHOST_NATIVE_RPC__ = true;
	else delete Global.__LAND_EXTHOST_NATIVE_RPC__;

	const Execute = vi.fn(async (..._Args: unknown[]) => "result");

	const Services = { Commands: { executeCommand: Execute } };

	InstallFakeServices(Services);

	const Bridge = CreateFakeBridge();

	const ResolveUIRequest = vi.fn(async () => undefined);

	const { default: Install } = await import(
		"../Source/Function/Sky/Bridge/InstallCommands.js"
	);

	await Install({
		GetServices: () => Services as any,
		Invoke: vi.fn(async () => undefined),
		Register: Bridge.Register,
		ResolveUIRequest,
	});

	return { Bridge, Execute, ResolveUIRequest };
};

describe("command origin guard", () => {
	it("never re-executes a stamped ext-host round trip under native RPC", async () => {
		const { Bridge, Execute, ResolveUIRequest } = await InstallCommands(true);

		await Bridge.Emit("sky://command/execute", {
			Origin: "extHost",
			Payload: { args: ["x"], id: "workbench.action.files.save" },
			RequestIdentifier: "req-ext-1",
		});

		await Flush();

		expect(Execute).not.toHaveBeenCalled();

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-ext-1", null);
	});

	it("executes a stamped Wind round trip exactly once with the real result", async () => {
		const { Bridge, Execute, ResolveUIRequest } = await InstallCommands(true);

		await Bridge.Emit("sky://command/execute", {
			Origin: "wind",
			Payload: { args: ["one", 2], id: "workbench.action.openSettings" },
			RequestIdentifier: "req-wind-1",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(Execute).toHaveBeenCalledWith(
			"workbench.action.openSettings",
			"one",
			2,
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-wind-1", "result");
	});

	it("keeps the legacy fallback for unstamped round trips", async () => {
		const { Bridge, Execute, ResolveUIRequest } = await InstallCommands(true);

		await Bridge.Emit("sky://command/execute", {
			Payload: { args: [], id: "legacy.command" },
			RequestIdentifier: "req-legacy-1",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"req-legacy-1",
			"result",
		);
	});
});

describe("dialog origin guard", () => {
	const InstallDialogs = async () => {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		InstallFakeDOM();

		vi.resetModules();

		const { default: Install } = await import(
			"../Source/Function/Sky/Bridge/InstallSimpleRelays.js"
		);

		const Bridge = CreateFakeBridge();

		await Install({ Register: Bridge.Register });

		return Bridge;
	};

	it("settles a stamped ext-host dialog without opening it again", async () => {
		const ShowOpenDialog = vi.fn(async () => ["/tmp/pick"]);

		const Bridge = await InstallDialogs();

		InstallFakeServices({ FileDialog: { showOpenDialog: ShowOpenDialog } });

		const Resolve = vi.fn(async () => undefined);

		(globalThis as any).window.__TAURI_INTERNALS__ = { invoke: Resolve };

		await Bridge.Emit("sky://dialog/open", {
			Origin: "extHost",
			Payload: { args: { canSelectFiles: true } },
			RequestIdentifier: "dlg-ext-1",
		});

		await Flush(8);

		expect(ShowOpenDialog).not.toHaveBeenCalled();

		expect(Resolve).toHaveBeenCalledWith("ResolveUIRequest", {
			RequestID: "dlg-ext-1",
			Result: [],
		});
	});

	it("opens a stamped Wind dialog exactly once", async () => {
		const ShowOpenDialog = vi.fn(async () => ["/tmp/pick"]);

		const Bridge = await InstallDialogs();

		InstallFakeServices({ FileDialog: { showOpenDialog: ShowOpenDialog } });

		const Resolve = vi.fn(async () => undefined);

		(globalThis as any).window.__TAURI_INTERNALS__ = { invoke: Resolve };

		await Bridge.Emit("sky://dialog/open", {
			Origin: "wind",
			Payload: { args: { canSelectFiles: true } },
			RequestIdentifier: "dlg-wind-1",
		});

		await Flush(12);

		expect(ShowOpenDialog).toHaveBeenCalledTimes(1);

		expect(Resolve).toHaveBeenCalledWith("ResolveUIRequest", {
			RequestID: "dlg-wind-1",
			Result: ["/tmp/pick"],
		});
	});
});

describe("editor open origin guard", () => {
	const InstallEditor = async () => {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		InstallFakeDOM();

		vi.resetModules();

		const { default: Install } = await import(
			"../Source/Function/Sky/Bridge/InstallEditorAndOutput.js"
		);

		const Bridge = CreateFakeBridge();

		const Open = vi.fn(async () => true);

		const Workbench = { commands: { executeCommand: Open } };

		const ResolveUIRequest = vi.fn(async () => undefined);

		await Install({
			BuildOpenArg: (Source: unknown) => Source,
			GetOrCreateChannel: () => [],
			GetWorkbench: () => Workbench,
			Invoke: vi.fn(async () => true),
			OutputChannels: new Map<string, string[]>(),
			Register: Bridge.Register,
			ResolveUIRequest,
		} as any);

		return { Bridge, Open, ResolveUIRequest };
	};

	it("does not reopen a stamped ext-host document and settles the duplicate round trip", async () => {
		const { Bridge, Open, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://editor/openDocument", {
			Origin: "extHost",
			Payload: { uri: "file:///a.ts", viewColumn: 1 },
			RequestIdentifier: "open-ext-1",
		});

		await Flush(8);

		expect(Open).not.toHaveBeenCalled();

		expect(ResolveUIRequest).toHaveBeenCalledWith("open-ext-1", false);
	});

	it("opens a stamped Wind document exactly once", async () => {
		const { Bridge, Open } = await InstallEditor();

		await Bridge.Emit("sky://editor/openDocument", {
			Origin: "wind",
			uri: "file:///b.ts",
			viewColumn: 1,
		});

		await Flush(12);

		expect(Open).toHaveBeenCalledTimes(1);
	});

	it("keeps the legacy preserveFocus fallback for unstamped frames", async () => {
		const { Bridge, Open } = await InstallEditor();

		await Bridge.Emit("sky://editor/openDocument", {
			preserveFocus: true,
			uri: "file:///c.ts",
		});

		await Flush(8);

		expect(Open).not.toHaveBeenCalled();
	});
});
