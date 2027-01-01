/**
 * # Sky/Test/OriginEnvelope.test.ts: typed request-origin provenance at Sky guards.
 *
 * @module Test/OriginEnvelope
 *
 * ## Contract
 *
 * - `Origin` / `StampOrigin` / `ReadOrigin` / `ResolveOrigin` are stamp-first:
 *   a stamped origin always wins; an unstamped legacy frame takes the explicit
 *   descriptor compatibility origin (`Origin.Mountain` default) and never a
 *   frame-shape guess.
 * - Under native extension-host RPC, a stamped `extHost` round-trip command,
 *   dialog or editor open is a duplicate of the raw ext-host frame the stock
 *   renderer already handled: Sky drops it without fabricating a result and
 *   never executes/opens it a second time. The stock renderer owns the real
 *   result and settles the request.
 * - A stamped `wind` (or `mountain`/`test`/`native`) round trip is owned and
 *   executed exactly once by Sky with the real result.
 * - Unstamped legacy frames are Mountain-compatible through the descriptor
 *   policy (`LegacyCompatibleOrigin: "MountainNative"`,
 *   `LegacyYieldsToStock: false`) and execute in Sky.
 * - `MUST` fail on any violation; no silent skip.
 */

import {
	CreateOriginEnvelope,
	Origin,
	ReadOrigin,
	ResolveOrigin,
	StampOrigin,
} from "@codeeditorland/common/Target/Function/Origin.js";
import { afterEach, describe, expect, it, vi } from "vitest";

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

		expect(
			CreateOriginEnvelope(
				Origin.ExtHost,

				"req-1",

				{ id: "x" },
			),
		).toEqual({
			Origin: "extHost",
			Payload: { id: "x" },
			RequestIdentifier: "req-1",
		});
	});

	it("prefers a stamp over shape and uses only the compatibility origin when unstamped", () => {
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

		// Unstamped legacy frames take the explicit descriptor compatibility
		// origin; wrapped or preserveFocus shapes never imply extHost.
		expect(
			ResolveOrigin({
				Payload: { id: "x" },
				RequestIdentifier: "req-l",
			}),
		).toMatchObject({ Origin: Origin.Mountain, Provenance: "legacy" });

		expect(ResolveOrigin({ preserveFocus: false })).toMatchObject({
			Origin: Origin.Mountain,
			Provenance: "legacy",
		});

		expect(ResolveOrigin({ id: "x" }, Origin.Wind)).toMatchObject({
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

	const { default: Install } =
		await import("../Source/Function/Sky/Bridge/InstallCommands.js");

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
		const { Bridge, Execute, ResolveUIRequest } =
			await InstallCommands(true);

		await Bridge.Emit("sky://command/execute", {
			Origin: "extHost",
			Payload: { args: ["x"], id: "workbench.action.files.save" },
			RequestIdentifier: "req-ext-1",
		});

		await Flush();

		expect(Execute).not.toHaveBeenCalled();

		expect(ResolveUIRequest).not.toHaveBeenCalled();
	});

	it("executes a stamped Wind round trip exactly once with the real result", async () => {
		const { Bridge, Execute, ResolveUIRequest } =
			await InstallCommands(true);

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

	it("executes a stamped Mountain round trip exactly once with the real result", async () => {
		const { Bridge, Execute, ResolveUIRequest } =
			await InstallCommands(true);

		await Bridge.Emit("sky://command/execute", {
			Origin: "mountain",
			Payload: { args: ["m"], id: "_executeHoverProvider" },
			RequestIdentifier: "req-mountain-1",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"req-mountain-1",

			"result",
		);
	});

	it("executes unstamped legacy command round trips as Mountain-compatible", async () => {
		const { Bridge, Execute, ResolveUIRequest } =
			await InstallCommands(true);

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

		const { default: Install } =
			await import("../Source/Function/Sky/Bridge/InstallSimpleRelays.js");

		const Bridge = CreateFakeBridge();

		await Install({ Register: Bridge.Register });

		return Bridge;
	};

	it("drops a stamped ext-host dialog without opening or settling it", async () => {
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

		expect(Resolve).not.toHaveBeenCalled();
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

	it("opens a stamped Mountain dialog once and resolves the real selection", async () => {
		const ShowOpenDialog = vi.fn(async () => ["/tmp/mountain-pick"]);

		const Bridge = await InstallDialogs();

		InstallFakeServices({ FileDialog: { showOpenDialog: ShowOpenDialog } });

		const Resolve = vi.fn(async () => undefined);

		(globalThis as any).window.__TAURI_INTERNALS__ = { invoke: Resolve };

		await Bridge.Emit("sky://dialog/open", {
			Origin: "mountain",
			Payload: { args: { canSelectFiles: true } },
			RequestIdentifier: "dlg-mountain-1",
		});

		await Flush(12);

		expect(ShowOpenDialog).toHaveBeenCalledTimes(1);

		expect(Resolve).toHaveBeenCalledWith("ResolveUIRequest", {
			RequestID: "dlg-mountain-1",
			Result: ["/tmp/mountain-pick"],
		});
	});
});

describe("editor open origin guard", () => {
	const InstallEditor = async () => {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		InstallFakeDOM();

		vi.resetModules();

		const { default: Install } =
			await import("../Source/Function/Sky/Bridge/InstallEditorAndOutput.js");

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

	it("does not reopen or settle a stamped ext-host document", async () => {
		const { Bridge, Open, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://editor/openDocument", {
			Origin: "extHost",
			Payload: { uri: "file:///a.ts", viewColumn: 1 },
			RequestIdentifier: "open-ext-1",
		});

		await Flush(8);

		expect(Open).not.toHaveBeenCalled();

		expect(ResolveUIRequest).not.toHaveBeenCalled();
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

	it("executes unstamped legacy frames as Mountain-compatible without shape sniffing", async () => {
		const { Bridge, Open } = await InstallEditor();

		await Bridge.Emit("sky://editor/openDocument", {
			preserveFocus: true,
			uri: "file:///c.ts",
		});

		await Flush(8);

		// Descriptor compatibility: unstamped legacy frames are Mountain-origin
		// relays (LegacyYieldsToStock false), so Sky opens them once.
		expect(Open).toHaveBeenCalledTimes(1);
	});

	it("opens a stamped Mountain showTextDocument and resolves the real editor result", async () => {
		const { Bridge, Open, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://window/showTextDocument", {
			Origin: "mountain",
			Payload: {
				preserveFocus: true,
				uri: "file:///shown.ts",
				viewColumn: 1,
			},
			RequestIdentifier: "show-mountain-1",
		});

		await Flush(12);

		expect(Open).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith("show-mountain-1", {
			editorId: undefined,
			preserveFocus: true,
			uri: "file:///shown.ts",
			viewColumn: 1,
		});
	});

	it("drops a stamped ext-host showTextDocument without fabricating a partial result", async () => {
		const { Bridge, Open, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://window/showTextDocument", {
			Origin: "extHost",
			Payload: {
				uri: "file:///duplicate.ts",
				viewColumn: 1,
			},
			RequestIdentifier: "show-ext-1",
		});

		await Flush(12);

		expect(Open).not.toHaveBeenCalled();

		expect(ResolveUIRequest).not.toHaveBeenCalled();
	});

	it("applies a stamped Mountain workspace edit and resolves the real applied result", async () => {
		const { Bridge, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://workspace/applyEdit", {
			Origin: "mountain",
			Payload: { edits: [] },
			RequestIdentifier: "apply-mountain-1",
		});

		await Flush(12);

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-mountain-1", true);
	});

	it("drops a stamped ext-host workspace edit without fabricating success", async () => {
		const { Bridge, ResolveUIRequest } = await InstallEditor();

		await Bridge.Emit("sky://workspace/applyEdit", {
			Origin: "extHost",
			Payload: { edits: [] },
			RequestIdentifier: "apply-ext-1",
		});

		await Flush(12);

		expect(ResolveUIRequest).not.toHaveBeenCalled();
	});
});

describe("shared stock-effect yield decision", () => {
	it("yields only stamped ext-host frames under the generated descriptor effect policy", async () => {
		const { IsStampedExtHostEffect, ShouldYieldToStockRenderer } =
			await import("../Source/Function/Sky/Bridge/StockEffect.js");

		const Policy = {
			Family: "Test",
			Guard: {
				Condition: "NativeExtensionHostRPC" as const,
				YieldTo: "Stock" as const,
			},
			LegacyCompatibleOrigin: "MountainNative" as const,
			LegacyYieldsToStock: false,
			Origin: "ExtHost" as const,
			YieldToStock: true,
		};

		expect(
			ShouldYieldToStockRenderer(
				{ Origin: "extHost", Payload: {}, RequestIdentifier: "r" },

				Policy,

				true,
			),
		).toBe(true);

		expect(
			ShouldYieldToStockRenderer(
				{ Origin: "mountain", Payload: {}, RequestIdentifier: "r" },

				Policy,

				true,
			),
		).toBe(false);

		expect(
			ShouldYieldToStockRenderer(
				{ Origin: "wind", Payload: {}, RequestIdentifier: "r" },

				Policy,

				true,
			),
		).toBe(false);

		expect(
			ShouldYieldToStockRenderer(
				{ Origin: "extHost", Payload: {}, RequestIdentifier: "r" },

				Policy,

				false,
			),
		).toBe(false);

		// Legacy unstamped frames are Mountain-compatible: never yielded, no shape sniffing.
		expect(
			ShouldYieldToStockRenderer({ preserveFocus: true }, Policy, true),
		).toBe(false);

		expect(
			ShouldYieldToStockRenderer({ uri: "file:///a" }, Policy, true),
		).toBe(false);

		expect(
			ShouldYieldToStockRenderer(
				{ Origin: "extHost", Payload: {}, RequestIdentifier: "r" },

				{ ...Policy, YieldToStock: false },

				true,
			),
		).toBe(false);

		expect(IsStampedExtHostEffect({ Origin: "extHost" })).toBe(true);

		expect(IsStampedExtHostEffect({ preserveFocus: true })).toBe(false);
	});

	it("exposes descriptor-derived effect policy rows on the generated adapters", async () => {
		const { SkyCommandsAdapter } =
			await import("../Source/Generated/Bridge/SkyBridgeAdapters/Commands.js");

		expect(SkyCommandsAdapter.EffectPolicy.YieldToStock).toBe(true);

		expect(SkyCommandsAdapter.EffectPolicy.LegacyCompatibleOrigin).toBe(
			"MountainNative",
		);

		expect(SkyCommandsAdapter.EffectPolicy.LegacyYieldsToStock).toBe(false);
	});
});
