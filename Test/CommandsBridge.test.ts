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
 *   answered through `ResolveUIRequest`.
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

import { describe, expect, it, vi } from "vitest";

import InstallCommands from "../Source/Function/Sky/Bridge/InstallCommands.js";

import { CreateFakeBridge, Flush, InstallFakeServices } from "./FakeBridge.js";

const Install = async (Services: Record<string, unknown>) => {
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

	it("forwards registered extension commands to Mountain commands:execute", async () => {
		const Dispose = vi.fn();

		const RegisterCommand = vi.fn((..._Args: any[]) => ({
			dispose: Dispose,
		}));

		const { Bridge, Invoke, ResolveUIRequest } = await Install({
			CommandRegistry: { registerCommand: RegisterCommand },
		});

		await Bridge.Emit("sky://command/register", {
			commands: [{ commandId: "ext.hello", id: "ext.hello" }],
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
});
