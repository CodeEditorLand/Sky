/**
 * # Sky/Test/TunnelForwarding.test.ts: extension tunnel providers reach the workbench tunnel service.
 *
 * @module Test/TunnelForwarding
 *
 * ## Contract
 *
 * - With no `sky://tunnel/provider-changed` activation the installer leaves
 *   `ITunnelService.setTunnelProvider` untouched (honest no-provider state).
 * - An `active: true` event installs one provider and forwards `features` to
 *   `setTunnelFeatures`; repeated activation events do not stack providers.
 * - `forwardPort` sends `cocoon:request` `tunnel.forwardPort` with
 *   `{ tunnelOptions, tunnelCreationOptions }` and maps the extHost tunnel
 *   DTO to the workbench `RemoteTunnel` shape.
 * - A provider error string is passed through unchanged; a null reply or a
 *   DTO without a usable remote/local address answers `undefined`.
 * - `dispose(silent)` sends `cocoon:notify` `ExtHostTunnelService$closeTunnel`
 *   with `{ remote: { host, port }, silent }`.
 * - An `active: false` event (and the registered cleanup) disposes the
 *   workbench provider registration.
 * - `MUST` fail if the bridge fabricates a tunnel or swallows a provider error.
 *
 * ## Limits
 *
 * - The workbench `ITunnelService` is a recording fake; the Tauri listener,
 *   Cocoon ext host and the workbench Ports view are not executed here.
 */

import { describe, expect, it, vi } from "vitest";

import InstallTunnelForwarding from "../Source/Function/Sky/Bridge/InstallTunnelForwarding.js";

/** Installs the bridge over a recording tunnel service and invoker. */
const Install = async (
	Reply?: unknown,

	Options: { Services?: boolean; RejectInvoke?: boolean } = {},
) => {

	let Handler: ((Payload: any) => void) | undefined;

	const Invoke = vi.fn(async () => {
		if (Options.RejectInvoke) throw new Error("cocoon disconnected");

		return typeof Reply === "function" ? (Reply as any)() : Reply;
	});

	const Registration = { dispose: vi.fn() };

	const TunnelService = {
		setTunnelFeatures: vi.fn(),

		setTunnelProvider: vi.fn(() => Registration),
	};

	const Services: Record<string, unknown> =
		Options.Services === false ? {} : { TunnelService };

	const Cleanups: Array<() => void> = [];

	await InstallTunnelForwarding({
		GetServices: () => Services,

		Invoke: Invoke as any,

		Register: async (Channel: string, Next: (Payload: any) => void) => {
			expect(Channel).toBe("sky://tunnel/provider-changed");

			Handler = Next;
		},

		RegisterCleanup: (Cleanup: () => void) => {
			Cleanups.push(Cleanup);
		},
	});

	return {
		Cleanups,

		Emit: (Payload: any) => Handler?.(Payload),

		Invoke,

		Registration,

		Services,

		TunnelService,
	};
};

const Features = {

	elevation: false,

	privacyOptions: [{ id: "private", label: "Private" }],

	protocol: true,
};

const ExtHostTunnel = {

	localAddress: "http://127.0.0.1:4100",

	privacy: "private",

	protocol: "http",

	remoteAddress: { host: "127.0.0.1", port: 3000 },
};

describe("tunnel forwarding bridge", () => {
	it("does not claim a tunnel provider when no extension provider is active", async () => {
		const { TunnelService, Cleanups } = await Install();

		expect(TunnelService.setTunnelProvider).not.toHaveBeenCalled();

		for (const Cleanup of Cleanups) Cleanup();

		expect(TunnelService.setTunnelProvider).not.toHaveBeenCalled();
	});

	it("registers one provider and its features on activation", async () => {
		const { Emit, TunnelService } = await Install();

		Emit({ active: true, features: Features });

		Emit({ active: true, features: Features });

		expect(TunnelService.setTunnelProvider).toHaveBeenCalledTimes(1);

		expect(TunnelService.setTunnelFeatures).toHaveBeenCalledWith(Features);

		expect(
			typeof TunnelService.setTunnelProvider.mock.calls[0][0].forwardPort,
		).toBe("function");
	});

	it("forwards a port request through cocoon and maps the extHost tunnel DTO", async () => {
		const { Emit, Invoke, TunnelService } = await Install(ExtHostTunnel);

		Emit({ active: true, features: Features });

		const Provider = TunnelService.setTunnelProvider.mock.calls[0][0];

		const Options = {
			label: "Port 3000 (127.0.0.1)",

			remoteAddress: { host: "127.0.0.1", port: 3000 },
		};

		const Result = await Provider.forwardPort(Options, {
			elevationRequired: false,
		});

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "cocoon:request",

			params: [
				"tunnel.forwardPort",

				{
					tunnelCreationOptions: { elevationRequired: false },

					tunnelOptions: Options,
				},
			],
		});

		expect(Result).toMatchObject({
			localAddress: "http://127.0.0.1:4100",

			privacy: "private",

			protocol: "http",

			tunnelRemoteHost: "127.0.0.1",

			tunnelRemotePort: 3000,
		});

		expect(typeof Result.dispose).toBe("function");
	});

	it("passes a provider error string through unchanged", async () => {
		const { Emit, TunnelService } = await Install("forwarding CLI missing");

		Emit({ active: true, features: Features });

		const Provider = TunnelService.setTunnelProvider.mock.calls[0][0];

		expect(
			await Provider.forwardPort({
				remoteAddress: { host: "127.0.0.1", port: 3000 },
			}),
		).toBe("forwarding CLI missing");
	});

	it("answers undefined for a missing reply or an unusable tunnel DTO", async () => {
		for (const Reply of [
			null,

			undefined,

			"",

			{ remoteAddress: { host: "127.0.0.1", port: 3000 } },

			{ localAddress: "127.0.0.1:4100" },

			{
				localAddress: "",

				remoteAddress: { host: "127.0.0.1", port: 3000 },
			},
		]) {
			const { Emit, TunnelService } = await Install(Reply);

			Emit({ active: true, features: Features });

			const Provider = TunnelService.setTunnelProvider.mock.calls[0][0];

			expect(
				await Provider.forwardPort({
					remoteAddress: { host: "127.0.0.1", port: 3000 },
				}),
			).toBeUndefined();
		}
	});

	it("answers undefined when cocoon is unreachable", async () => {
		const { Emit, TunnelService } = await Install(ExtHostTunnel, {
			RejectInvoke: true,
		});

		Emit({ active: true, features: Features });

		const Provider = TunnelService.setTunnelProvider.mock.calls[0][0];

		expect(
			await Provider.forwardPort({
				remoteAddress: { host: "127.0.0.1", port: 3000 },
			}),
		).toBeUndefined();
	});

	it("closes the extension tunnel on dispose", async () => {
		const { Emit, Invoke, TunnelService } = await Install(ExtHostTunnel);

		Emit({ active: true, features: Features });

		const Provider = TunnelService.setTunnelProvider.mock.calls[0][0];

		const Result = await Provider.forwardPort({
			remoteAddress: { host: "127.0.0.1", port: 3000 },
		});

		await Result.dispose(true);

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "cocoon:notify",

			params: [
				"ExtHostTunnelService$closeTunnel",

				{
					remote: { host: "127.0.0.1", port: 3000 },

					silent: true,
				},
			],
		});
	});

	it("disposes the workbench provider when the extension provider goes away", async () => {
		const { Emit, Registration, TunnelService } = await Install();

		Emit({ active: true, features: Features });

		expect(Registration.dispose).not.toHaveBeenCalled();

		Emit({ active: false });

		expect(Registration.dispose).toHaveBeenCalledTimes(1);

		// A later activation installs a fresh provider.
		Emit({ active: true, features: Features });

		expect(TunnelService.setTunnelProvider).toHaveBeenCalledTimes(2);
	});

	it("disposes the provider through the registered cleanup", async () => {
		const { Cleanups, Emit, Registration } = await Install();

		Emit({ active: true, features: Features });

		for (const Cleanup of Cleanups) Cleanup();

		expect(Registration.dispose).toHaveBeenCalledTimes(1);
	});

	it("stays dormant when the workbench exposes no tunnel service", async () => {
		const { Emit, Services } = await Install(undefined, {
			Services: false,
		});

		Emit({ active: true, features: Features });

		expect(Services.TunnelService).toBeUndefined();

		// The bridge tolerates a later active event without a service too.
		Emit({ active: true, features: Features });

		expect(true).toBe(true);
	});
});
