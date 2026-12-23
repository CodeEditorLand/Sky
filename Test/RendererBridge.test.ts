/**
 * # Sky/Test/RendererBridge.test.ts: route-time TauriBridge vs GrpcBridge selection gate.
 *
 * @module Test/RendererBridge
 *
 * ## Contract
 *
 * - `SelectRendererBridge keeps TauriBridge for non-gRPC routes`: a default
 *   `TauriChannel` route selects `Kind: "TauriBridge"`; a `VineGRPC` or
 *   `VineGRPCWeb` route selects `Kind: "GrpcBridge"`; a browser route without
 *   Tauri/gRPC selects `Kind: "BrowserBridge"`.
 * - `InstallHost installs the one host seam`: `globalThis.__LAND_HOST__` is the
 *   installed host, `globalThis.__LAND_HOST_INVOKE__` is its `Invoke` port and
 *   `ResolveHost()` returns the host.
 * - `A Tauri VineGRPC host does not call Tauri IPC for workbench calls`: the
 *   installed gRPC host routes `MountainIPCInvoke` to `RendererService.Call`
 *   even when a Tauri invoke is present.
 * - `HostInvoke resolves the installed host before Tauri`: the shared
 *   sub-installer accessor returns the installed host's invoke.
 * - `CreateBrowserBridge exposes a host`: the browser host refuses an invoke
 *   with an explicit error when no browser transport is installed.
 * - `CreateTauriBridge forwards invoke and listen`: `Invoke` passes the
 *   command and args to the host invoke; `Listen` registers the handler and
 *   resolves to the unlisten function.
 * - `CreateGrpcBridge maps MountainIPCInvoke to Call and Listen to Watch`:
 *   `MountainIPCInvoke` unwraps `{ method, params, correlationId }` and calls
 *   the RendererService client with the correlation id; `Listen` subscribes
 *   through `Watch` and delivers `payload`; dispose unsubscribes.
 * - `CreateGrpcBridge prefers the OpenStream session when available`: a
 *   client with `OpenStream` routes `MountainIPCInvoke` through the session's
 *   `Call` and closes the session on `Close`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses a fake RendererService client; no live Wind client, gRPC server or
 *   Tauri host is exercised.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
	CreateBrowserBridge,
	CreateGrpcBridge,
	CreateTauriBridge,
	InstallHost,
	ResolveHost,
	SelectRendererBridge,
	type GrpcRendererClient,
} from "../Source/Function/Sky/Bridge.js";

import { HostInvoke } from "../Source/Function/Polyfill/Host.js";

function RouteOf(Transport: string) {
	return {
		Compile: ["Static"],

		ExtensionHost: "None",

		Shell: Transport === "VineGRPCWeb" ? "Browser" : "Tauri",

		Transport,

		Workbench: "Static",
	} as any;
}

const OriginalWindow = (globalThis as any).window;

function CreateFakeGrpcClient(WithOpenStream = false) {
	const Calls: {
		Method: string;

		Params: unknown;

		Options: Record<string, unknown> | undefined;
	}[] = [];

	const Watches: { Filter: string; Handler: (Event: any) => void }[] = [];

	let Disposed = 0;

	let SubscriptionDisposed = 0;

	let StreamDisposed = 0;

	const Client: GrpcRendererClient = {
		Call: async <T>(
			Method: string,

			Params?: unknown,

			Options?: Record<string, unknown>,
		): Promise<T> => {
			Calls.push({ Method, Options, Params });

			return { method: Method, params: Params } as unknown as T;
		},

		Notify: async () => {},

		Watch: (Filter, Handler) => {
			Watches.push({ Filter, Handler });

			return {
				dispose: () => {
					SubscriptionDisposed += 1;
				},
			};
		},

		dispose: () => {
			Disposed += 1;
		},
	};

	if (WithOpenStream) {
		Client.OpenStream = () => ({
			Call: async <T>(
				Method: string,

				Params?: unknown,

				Options?: Record<string, unknown>,
			): Promise<T> => {
				Calls.push({ Method, Options, Params });

				return { method: Method, streamed: true } as unknown as T;
			},

			Dispose: () => {
				StreamDisposed += 1;
			},

			Notify: async () => {},
		});
	}

	return {
		Calls,

		Client,

		get Disposed() {
			return Disposed;
		},

		get StreamDisposed() {
			return StreamDisposed;
		},

		get SubscriptionDisposed() {
			return SubscriptionDisposed;
		},

		Watches,
	};
}

describe("Sky RendererBridge", () => {
	afterEach(() => {
		const Root = globalThis as any;

		delete Root.__LAND_HOST__;

		delete Root.__LAND_HOST_INVOKE__;

		delete Root.__TAURI_INTERNALS__;

		delete Root.__TAURI__;

		if (OriginalWindow === undefined) delete Root.window;
		else Root.window = OriginalWindow;
	});

	it("SelectRendererBridge keeps TauriBridge for non-gRPC routes", () => {
		expect(SelectRendererBridge(RouteOf("TauriChannel")).Kind).toBe(
			"TauriBridge",
		);

		expect(SelectRendererBridge(RouteOf("VineGRPC")).Kind).toBe(
			"GrpcBridge",
		);

		expect(SelectRendererBridge(RouteOf("VineGRPCWeb")).Kind).toBe(
			"GrpcBridge",
		);

		expect(
			SelectRendererBridge({
				...RouteOf("ServerWS"),

				Shell: "Browser",
			} as any).Kind,
		).toBe("BrowserBridge");
	});

	it("InstallHost installs the one host seam", async () => {
		const Fake = CreateFakeGrpcClient();

		const Bridge = CreateGrpcBridge(Fake.Client);

		const Installed = InstallHost(Bridge);

		expect(ResolveHost()).toBe(Installed);

		expect((globalThis as any).__LAND_HOST__).toBe(Installed);

		expect((globalThis as any).__LAND_HOST_INVOKE__).toBe(
			Installed.Invoke,
		);

		await (globalThis as any).__LAND_HOST_INVOKE__("MountainIPCInvoke", {
			method: "commands:execute",

			params: ["arg"],
		});

		expect(Fake.Calls[0]?.Method).toBe("commands:execute");
	});

	it("HostInvoke resolves the installed host before Tauri", async () => {
		const Fake = CreateFakeGrpcClient();

		InstallHost(CreateGrpcBridge(Fake.Client));

		const Invoke = HostInvoke();

		expect(typeof Invoke).toBe("function");

		await Invoke!("MountainIPCInvoke", {
			method: "commands:execute",

			params: ["arg"],
		});

		expect(Fake.Calls[0]?.Method).toBe("commands:execute");
	});

	it("A Tauri VineGRPC host does not call Tauri IPC for workbench calls", async () => {
		const Tauri = vi.fn(async () => "tauri");

		(globalThis as any).window = {
			__TAURI_INTERNALS__: { invoke: Tauri },
		};

		const Fake = CreateFakeGrpcClient();

		InstallHost(CreateGrpcBridge(Fake.Client));

		await (globalThis as any).__LAND_HOST__.Invoke(
			"MountainIPCInvoke",

			{ method: "file:stat", params: ["/a"] },
		);

		expect(Fake.Calls[0]?.Method).toBe("file:stat");

		expect(Tauri).not.toHaveBeenCalled();
	});

	it("CreateBrowserBridge exposes a host and refuses an unavailable invoke", async () => {
		const Bridge = CreateBrowserBridge();

		expect(Bridge.Kind).toBe("BrowserBridge");

		await expect(
			Bridge.Invoke("MountainIPCInvoke", { method: "file:stat" }),
		).rejects.toThrow(/no invoke transport/);
	});

	it("CreateTauriBridge forwards invoke and listen", async () => {
		const Invoke = vi.fn(async () => "ok");

		const Listen = vi.fn(async () => () => {});

		const Bridge = CreateTauriBridge(
			Invoke as unknown as Parameters<typeof CreateTauriBridge>[0],

			Listen as unknown as Parameters<typeof CreateTauriBridge>[1],
		);

		expect(Bridge.Kind).toBe("TauriBridge");

		expect(await Bridge.Invoke("MountainIPCInvoke", { method: "m" })).toBe(
			"ok",
		);

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "m",
		});

		const Unlisten = await Bridge.Listen("sky://x", () => {});

		expect(Listen).toHaveBeenCalledWith("sky://x", expect.any(Function));

		expect(typeof Unlisten).toBe("function");
	});

	it("CreateGrpcBridge maps MountainIPCInvoke to Call and Listen to Watch", async () => {
		const Fake = CreateFakeGrpcClient();

		const Bridge = CreateGrpcBridge(Fake.Client);

		expect(Bridge.Kind).toBe("GrpcBridge");

		expect(
			await Bridge.Invoke("MountainIPCInvoke", {
				correlationId: "sky-c1",

				method: "commands:execute",

				params: ["arg"],
			}),
		).toEqual({ method: "commands:execute", params: ["arg"] });

		expect(Fake.Calls).toEqual([
			{
				Method: "commands:execute",

				Options: { CorrelationID: "sky-c1" },

				Params: ["arg"],
			},
		]);

		const Received: unknown[] = [];

		const Unlisten = await Bridge.Listen(
			"sky://configuration/changed",

			(Event) => Received.push(Event.payload),
		);

		expect(Fake.Watches[0]?.Filter).toBe("sky://configuration/changed");

		Fake.Watches[0]?.Handler({
			ChannelId: 1,

			Method: "sky://configuration/changed",

			Payload: { key: "value" },
		});

		expect(Received).toEqual([{ key: "value" }]);

		Unlisten();

		expect(Fake.SubscriptionDisposed).toBe(1);
	});

	it("CreateGrpcBridge prefers the OpenStream session when available", async () => {
		const Fake = CreateFakeGrpcClient(true);

		const Bridge = CreateGrpcBridge(Fake.Client);

		expect(
			await Bridge.Invoke("MountainIPCInvoke", {
				method: "file:stat",

				params: ["/a"],
			}),
		).toEqual({ method: "file:stat", streamed: true });

		expect(Fake.Calls[0]?.Method).toBe("file:stat");

		expect(Fake.Calls[0]?.Params).toEqual(["/a"]);

		Bridge.Close?.();

		expect(Fake.StreamDisposed).toBe(1);

		expect(Fake.Disposed).toBe(1);
	});
});
