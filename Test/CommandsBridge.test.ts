/**
 * # Sky/Test/CommandsBridge.test.ts: behavior tests for the command bridge installer.
 *
 * @module Test/CommandsBridge
 *
 * ## Contract
 *
 * - `sky://command/execute` runs `Services.Commands.executeCommand` for both
 *   fire-and-forget `{ id, args }` payloads and round-trip
 *   `{ RequestIdentifier, Payload }` envelopes; only the round-trip request is
 *   answered through `ResolveUIRequest` with the JSON-serialized result.
 * - Under `__LAND_EXTHOST_NATIVE_RPC__` the installer leaves fire-and-forget
 *   payloads to Rest's `IPCRenderer` listener and owns only round-trip
 *   payloads, so each request executes exactly once and provider results come
 *   back instead of `null`.
 * - A command rejection or a non-JSON-serializable result resolves `null`
 *   instead of leaving Mountain's pending request unanswered.
 * - `sky://command/register` registers each command once and its workbench
 *   handler forwards the arguments (after the services accessor) to Mountain's
 *   `commands:execute` IPC so extension-contributed commands actually run.
 * - `sky://command/unregister` disposes the registered command.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses a recording fake command service/registry and invoke; the real
 *   workbench command palette and extension host are not executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallCommands from "../Source/Function/Sky/Bridge/InstallCommands.js";
import { CreateFakeBridge, Flush, InstallFakeServices } from "./FakeBridge.js";

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const OriginalNativeRPC = Global.__LAND_EXTHOST_NATIVE_RPC__;

afterEach(() => {
	if (OriginalNativeRPC === undefined)
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	else Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
});

const Install = async (
	Services: Record<string, unknown>,

	NativeRPC = false,
) => {
	if (NativeRPC) Global.__LAND_EXTHOST_NATIVE_RPC__ = true;
	else delete Global.__LAND_EXTHOST_NATIVE_RPC__;

	InstallFakeServices(Services);

	const Bridge = CreateFakeBridge();

	const Invoke = vi.fn(async () => ({ ok: true }));

	const ResolveUIRequest = vi.fn(async () => undefined);

	await InstallCommands({
		GetServices: () => Services as any,
		Invoke,
		Register: Bridge.Register,
		ResolveUIRequest,
	});

	return { Bridge, Invoke, ResolveUIRequest };
};

describe("Sky command bridge behavior", () => {
	it("executes fire-and-forget command payloads without resolving a UI request", async () => {
		const Execute = vi.fn(async (..._Args: unknown[]) => "result");

		const { Bridge, ResolveUIRequest } = await Install({
			Commands: { executeCommand: Execute },
		});

		await Bridge.Emit("sky://command/execute", {
			args: ["one", 2],
			id: "workbench.action.files.save",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledWith(
			"workbench.action.files.save",

			"one",

			2,
		);

		expect(ResolveUIRequest).not.toHaveBeenCalled();
	});

	it("executes round-trip payloads and resolves the command result", async () => {
		const Execute = vi.fn(async (..._Args: unknown[]) => "result");

		const { Bridge, ResolveUIRequest } = await Install({
			Commands: { executeCommand: Execute },
		});

		await Bridge.Emit("sky://command/execute", {
			Payload: {
				args: { single: true },
				id: "workbench.action.openSettings",
			},
			RequestIdentifier: "req-1",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledWith(
			"workbench.action.openSettings",

			{ single: true },
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-1", "result");
	});

	it("leaves fire-and-forget commands to Rest in native-RPC mode", async () => {
		const Execute = vi.fn(async (..._Args: unknown[]) => "result");

		const { Bridge, ResolveUIRequest } = await Install(
			{ Commands: { executeCommand: Execute } },

			true,
		);

		await Bridge.Emit("sky://command/execute", {
			args: ["one", 2],
			id: "workbench.action.files.save",
		});

		await Flush();

		expect(Execute).not.toHaveBeenCalled();

		expect(ResolveUIRequest).not.toHaveBeenCalled();
	});

	it("resolves an awaited provider result once in native-RPC mode", async () => {
		const ProviderResult = [
			{
				range: {
					end: { character: 5, line: 1 },
					start: { character: 2, line: 1 },
				},
				uri: "file:///a.ts",
			},
		];

		const Execute = vi.fn(async (..._Args: unknown[]) => ProviderResult);

		const { Bridge, ResolveUIRequest } = await Install(
			{ Commands: { executeCommand: Execute } },

			true,
		);

		await Bridge.Emit("sky://command/execute", {
			Payload: {
				args: [{ uri: "file:///a.ts" }, { character: 2, line: 1 }],
				id: "_executeDefinitionProvider",
			},
			RequestIdentifier: "req-provider",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(Execute).toHaveBeenCalledWith(
			"_executeDefinitionProvider",

			{ uri: "file:///a.ts" },

			{ character: 2, line: 1 },
		);

		expect(ResolveUIRequest).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"req-provider",

			ProviderResult,
		);
	});

	it("resolves null for a non-serializable awaited result", async () => {
		const Circular: Record<string, unknown> = { pane: "settings" };

		Circular.self = Circular;

		const Execute = vi.fn(async (..._Args: unknown[]) => Circular);

		const { Bridge, ResolveUIRequest } = await Install(
			{ Commands: { executeCommand: Execute } },

			true,
		);

		await Bridge.Emit("sky://command/execute", {
			Payload: { id: "workbench.action.openSettings" },
			RequestIdentifier: "req-circular",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-circular", null);
	});

	it("resolves null when an awaited command rejects", async () => {
		const Execute = vi.fn(async (..._Args: unknown[]) => {
			throw new Error("provider failed");
		});

		const { Bridge, ResolveUIRequest } = await Install(
			{ Commands: { executeCommand: Execute } },

			true,
		);

		await expect(
			Bridge.Emit("sky://command/execute", {
				Payload: { id: "_executeHoverProvider" },
				RequestIdentifier: "req-rejected",
			}),
		).resolves.toBeUndefined();

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-rejected", null);
	});

	it("resolves null for a void awaited command", async () => {
		const Execute = vi.fn(async (..._Args: unknown[]) => undefined);

		const { Bridge, ResolveUIRequest } = await Install(
			{ Commands: { executeCommand: Execute } },

			true,
		);

		await Bridge.Emit("sky://command/execute", {
			Payload: { id: "inlineChat.start" },
			RequestIdentifier: "req-void",
		});

		await Flush();

		expect(Execute).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-void", null);
	});

	it("forwards registered extension commands to Mountain commands:execute", async () => {
		const Dispose = vi.fn();

		const RegisterCommand = vi.fn((..._Args: any[]) => ({
			dispose: Dispose,
		}));

		const { Bridge, Invoke, ResolveUIRequest } = await Install({
			CommandRegistry: { registerCommand: RegisterCommand },
		});

		await Bridge.Emit("sky://command/register", {
			commands: [{ commandID: "ext.hello", id: "ext.hello" }],
		});

		expect(RegisterCommand).toHaveBeenCalledTimes(1);

		const Handler = RegisterCommand.mock.calls[0]![1] as (
			...Args: unknown[]
		) => Promise<unknown>;

		const Result = await Handler({ accessor: true }, "one", 2);

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "commands:execute",
			params: ["ext.hello", "one", 2],
		});

		expect(Result).toEqual({ ok: true });

		expect(ResolveUIRequest).not.toHaveBeenCalled();

		await Bridge.Emit("sky://command/unregister", { id: "ext.hello" });

		expect(Dispose).toHaveBeenCalledTimes(1);
	});

	it("answers a round-trip command refused by the generated command route policy instead of dropping it", async () => {
		const { Bridge, ResolveUIRequest } = await Install({});

		await Bridge.Emit("sky://command/execute", {
			Payload: { id: "workbench.action.files.save" },
			RequestIdentifier: "req-policy-refused",
		});

		await Flush();

		expect(ResolveUIRequest).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"req-policy-refused",

			null,
		);
	});
});
