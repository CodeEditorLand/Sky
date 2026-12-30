/**
 * # Sky/Test/DebugNativeYield.test.ts: Debug installer stock-ownership yield and DOM-only DAP mirror retirement.
 *
 * @module Test/DebugNativeYield
 *
 * ## Contract
 *
 * - Under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__` true),
 *   stock `MainThreadDebugService` owns debug sessions, breakpoints, DAP and
 *   focus. `InstallDebug` keeps `AlwaysRelays` (ext-host debug reload/close,
 *   custom-editor saved) and the breakpoint DOM relays, but does not register
 *   the DOM-only `sky://debug/sessionStart`/`sessionEnd`/`consoleAppend`/
 *   `dap-message` relays, the breakpoint model mirror or the stack-frame focus
 *   forwarder.
 * - Outside native RPC, `InstallDebug` registers the DAP/session relays and the
 *   focus forwarder for Mountain-native adapter sessions.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses fake workbench services and fake host invoke; no live Mountain or
 *   debug adapter process is executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallDebug from "../Source/Function/Sky/Bridge/InstallDebug.js";

import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const CreateServices = () => {
	const ViewModel = {
		focusedStackFrame: undefined as any,

		focusedThread: undefined as any,

		onDidFocusStackFrame: vi.fn(() => ({ dispose: vi.fn() })),

		onDidFocusThread: vi.fn(() => ({ dispose: vi.fn() })),
	};

	const DebugService = {
		addBreakpoints: vi.fn(),

		addDataBreakpoint: vi.fn(),

		addFunctionBreakpoint: vi.fn(),

		getModel: vi.fn(() => ({
			getBreakpoints: vi.fn(() => []),

			getDataBreakpoints: vi.fn(() => []),

			getFunctionBreakpoints: vi.fn(() => []),
		})),

		getViewModel: vi.fn(() => ViewModel),

		removeBreakpoints: vi.fn(),

		removeDataBreakpoints: vi.fn(),

		removeFunctionBreakpoints: vi.fn(),
	};

	const Services: Record<string, unknown> = {
		Debug: DebugService,

		URI: { parse: vi.fn((Value: string) => ({ toString: () => Value })) },
	};

	return { DebugService, Services, ViewModel };
};

afterEach(() => {
	delete Global.__LAND_EXTHOST_NATIVE_RPC__;

	InstallFakeServices(null);
});

describe("Sky debug installer native yield", () => {
	it("retires the DOM-only DAP/session relays, breakpoint mirror and focus forwarder under native RPC", async () => {
		InstallFakeDOM();

		const { DebugService, Services, ViewModel } = CreateServices();

		InstallFakeServices(Services);

		const Invoke = vi.fn(() => Promise.resolve(undefined));

		(globalThis as any).__LAND_HOST__ = { Invoke };

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		const Bridge = CreateFakeBridge();

		await InstallDebug({
			GetServices: () => Services,

			Register: Bridge.Register,
		});

		for (const Channel of [
			"sky://debug/addBreakpoints",

			"sky://debug/removeBreakpoints",

			"sky://exthost/debug-reload",

			"sky://exthost/debug-close",

			"sky://customEditor/saved",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		for (const Channel of [
			"sky://debug/dap-message",

			"sky://debug/consoleAppend",

			"sky://debug/sessionStart",

			"sky://debug/sessionEnd",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(false);
		}

		expect(ViewModel.onDidFocusStackFrame).not.toHaveBeenCalled();

		expect(ViewModel.onDidFocusThread).not.toHaveBeenCalled();

		await Bridge.Emit("sky://debug/addBreakpoints", [
			{
				character: 2,

				id: "s1",

				line: 4,

				type: "source",

				uri: "file:///a.ts",
			},
		]);

		await Flush();

		expect(DebugService.addBreakpoints).not.toHaveBeenCalled();

		expect(Invoke).not.toHaveBeenCalled();
	});

	it("keeps the DAP/session relays and focus forwarder outside native RPC", async () => {
		InstallFakeDOM();

		const { Services, ViewModel } = CreateServices();

		InstallFakeServices(Services);

		(globalThis as any).__LAND_HOST__ = {
			Invoke: vi.fn(() => Promise.resolve(undefined)),
		};

		const Bridge = CreateFakeBridge();

		await InstallDebug({
			GetServices: () => Services,

			Register: Bridge.Register,
		});

		for (const Channel of [
			"sky://debug/dap-message",

			"sky://debug/consoleAppend",

			"sky://debug/sessionStart",

			"sky://debug/sessionEnd",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		expect(ViewModel.onDidFocusStackFrame).toHaveBeenCalledTimes(1);

		expect(ViewModel.onDidFocusThread).toHaveBeenCalledTimes(1);
	});
});
