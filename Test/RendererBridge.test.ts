/**
 * # Sky/Test/RendererBridge.test.ts: route-time TauriBridge vs gRPCBridge selection gate.
 *
 * @module Test/RendererBridge
 *
 * ## Contract
 *
 * - `SelectRendererBridge keeps TauriBridge for non-gRPC routes`: a default
 *   `TauriChannel` route selects `Kind: "TauriBridge"`; a `VinegRPC` or
 *   `VinegRPCWeb` route selects `Kind: "gRPCBridge"`; a browser route without
 *   Tauri/gRPC selects `Kind: "BrowserBridge"`.
 * - `InstallHost installs the one host seam`: `globalThis.__LAND_HOST__` is the
 *   installed host, `globalThis.__LAND_HOST_INVOKE__` is its `Invoke` port and
 *   `ResolveHost()` returns the host.
 * - `InstallHost installs the native workbench secret provider`: the installed
 *   `globalThis.__LAND_SECRET_STORAGE_PROVIDER__` has `type: "persisted"` and
 *   maps `get`/`set`/`delete`/`keys` onto `MountainIPCInvoke`
 *   `secrets:workbench` calls; no secret value is logged.
 * - `A Tauri VinegRPC host does not call Tauri IPC for workbench calls`: the
 *   installed gRPC host routes `MountainIPCInvoke` to `RendererService.Call`
 *   even when a Tauri invoke is present.
 * - `HostInvoke resolves the installed host before Tauri`: the shared
 *   sub-installer accessor returns the installed host's invoke.
 * - `CreateBrowserBridge exposes a host`: the browser host refuses an invoke
 *   with an explicit error when no browser transport is installed.
 * - `CreateTauriBridge forwards invoke and listen`: `Invoke` passes the
 *   command and args to the host invoke; `Listen` registers the handler and
 *   resolves to the unlisten function.
 * - `CreategRPCBridge maps MountainIPCInvoke to Call and Listen to Watch`:
 *   `MountainIPCInvoke` unwraps `{ method, params, correlationID }` and calls
 *   the RendererService client with the correlation id; `Listen` subscribes
 *   through `Watch` and delivers `payload`; dispose unsubscribes.
 * - `CreategRPCBridge prefers the OpenStream session when available`: a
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

import { HostInvoke } from "../Source/Function/Polyfill/Host.js";
import {
	CreateBrowserBridge,
	CreategRPCBridge,
	CreateTauriBridge,
	InstallHost,
	ResolveHost,
	SelectRendererBridge,
	type gRPCRendererClient,
} from "../Source/Function/Sky/Bridge.js";

function RouteOf(Transport: string) {
	return {
		Compile: ["Static"],

		ExtensionHost: "None",

		Shell: Transport === "VinegRPCWeb" ? "Browser" : "Tauri",

		Transport,

		Workbench: "Static",
	} as any;
}

const OriginalWindow = (globalThis as any).window;

function CreateFakegRPCClient(WithOpenStream = false) {
	const Calls: {
		Method: string;

		Params: unknown;

		Options: Record<string, unknown> | undefined;
	}[] = [];

	const Watches: { Filter: string; Handler: (Event: any) => void }[] = [];

	let Disposed = 0;

	let SubscriptionDisposed = 0;

	let StreamDisposed = 0;

	const Client: gRPCRendererClient = {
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

		delete Root.__LAND_SECRET_STORAGE_PROVIDER__;

		delete Root.__TAURI_INTERNALS__;

		delete Root.__TAURI__;

		if (OriginalWindow === undefined) delete Root.window;
		else Root.window = OriginalWindow;
	});

	it("SelectRendererBridge keeps TauriBridge for non-gRPC routes", () => {
		expect(SelectRendererBridge(RouteOf("TauriChannel")).Kind).toBe(
			"TauriBridge",
		);

		expect(SelectRendererBridge(RouteOf("VinegRPC")).Kind).toBe(
			"gRPCBridge",
		);

		expect(SelectRendererBridge(RouteOf("VinegRPCWeb")).Kind).toBe(
			"gRPCBridge",
		);

		expect(
			SelectRendererBridge({
				...RouteOf("ServerWS"),

				Shell: "Browser",
			} as any).Kind,
		).toBe("BrowserBridge");
	});

	it("InstallHost installs the one host seam", async () => {
		const Fake = CreateFakegRPCClient();

		const Installed = InstallHost(CreategRPCBridge(Fake.Client));

		expect(ResolveHost()).toBe(Installed);

		expect((globalThis as any).__LAND_HOST__).toBe(Installed);

		expect((globalThis as any).__LAND_HOST_INVOKE__).toBe(Installed.Invoke);

		await (globalThis as any).__LAND_HOST_INVOKE__("MountainIPCInvoke", {
			method: "commands:execute",

			params: ["arg"],
		});

		expect(Fake.Calls[0]?.Method).toBe("commands:execute");
	});

	it("InstallHost installs the native workbench secret provider", async () => {
		const Fake = CreateFakegRPCClient();

		const Host = CreategRPCBridge(Fake.Client);

		Host.Invoke = (async (
			Command: string,

			Args?: Record<string, unknown>,
		) => {
			const Method = String(Args?.method ?? "");

			if (
				Command === "MountainIPCInvoke" &&
				Method === "secrets:workbench"
			) {
				const Params = (Args?.params ?? []) as unknown[];

				if (Params[0] === "get" && Params[1] === "github.auth")
					return "token";

				if (Params[0] === "get") return null;

				if (Params[0] === "keys") return ["github.auth"];

				return null;
			}

			return { method: Method, params: Args?.params };
		}) as typeof Host.Invoke;

		InstallHost(Host);

		const Provider = (globalThis as any).__LAND_SECRET_STORAGE_PROVIDER__;

		expect(Provider.type).toBe("persisted");

		expect(await Provider.get("github.auth")).toBe("token");

		expect(await Provider.get("missing")).toBeUndefined();

		expect(await Provider.keys()).toEqual(["github.auth"]);

		expect(await Provider.set("github.auth", "token")).toBeUndefined();

		expect(await Provider.delete("github.auth")).toBeUndefined();
	});

	it("HostInvoke resolves the installed host before Tauri", async () => {
		const Fake = CreateFakegRPCClient();

		InstallHost(CreategRPCBridge(Fake.Client));

		const Invoke = HostInvoke();

		expect(typeof Invoke).toBe("function");

		await Invoke!("MountainIPCInvoke", {
			method: "commands:execute",

			params: ["arg"],
		});

		expect(Fake.Calls[0]?.Method).toBe("commands:execute");
	});

	it("A Tauri VinegRPC host does not call Tauri IPC for workbench calls", async () => {
		const Tauri = vi.fn(async () => "tauri");

		(globalThis as any).window = {
			__TAURI_INTERNALS__: { invoke: Tauri },
		};

		const Fake = CreateFakegRPCClient();

		InstallHost(CreategRPCBridge(Fake.Client));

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

	it("CreategRPCBridge maps MountainIPCInvoke to Call and Listen to Watch", async () => {
		const Fake = CreateFakegRPCClient();

		const Bridge = CreategRPCBridge(Fake.Client);

		expect(Bridge.Kind).toBe("gRPCBridge");

		expect(
			await Bridge.Invoke("MountainIPCInvoke", {
				correlationID: "sky-c1",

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
			ChannelID: 1,

			Method: "sky://configuration/changed",

			Payload: { key: "value" },
		});

		expect(Received).toEqual([{ key: "value" }]);

		Unlisten();

		expect(Fake.SubscriptionDisposed).toBe(1);
	});

	it("CreategRPCBridge prefers the OpenStream session when available", async () => {
		const Fake = CreateFakegRPCClient(true);

		const Bridge = CreategRPCBridge(Fake.Client);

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

	it("CreategRPCBridge preserves structured renderer RPC errors", async () => {
		const Fake = CreateFakegRPCClient();

		const Structured = Object.assign(
			new Error("Renderer:Remote:-32000:provider gap"),

			{
				Code: -32000,

				DataJSON: {
					detail: "no provider is registered",

					method: "ExtHostAiSettingsSearch$startSearch",
				},

				Detail: "no provider is registered",

				Message: "provider gap",

				Method: "ExtHostAiSettingsSearch$startSearch",

				name: "RendererRPCError",
			},
		);

		Fake.Client.Call = async () => {
			throw Structured;
		};

		const Failure = await CreategRPCBridge(Fake.Client)
			.Invoke("MountainIPCInvoke", {
				method: "cocoon:request",

				params: ["ExtHostAiSettingsSearch$startSearch", {}],
			})
			.catch((Error: unknown) => Error);

		expect(Failure).toBe(Structured);

		expect(Failure).toMatchObject({
			Code: -32000,

			Detail: "no provider is registered",

			Message: "provider gap",

			Method: "ExtHostAiSettingsSearch$startSearch",

			name: "RendererRPCError",
		});
	});

	it("CreateTauriBridge and CreateBrowserBridge preserve structured coverage errors", async () => {
		const Coverage = Object.assign(
			new Error(
				"IPC coverage unavailable: method='cocoon:request' route=Unavailable requested=Native fell_back=true reason='missing capability' confidence=Exact channel=known:ExtHostComments claim=Comments generated_gap=none priority=Normal flags=0x1 gap_total=2",
			),

			{
				Channel: "known:ExtHostComments",

				Claim: "Comments",

				Confidence: "Exact",

				FellBack: true,

				Flags: 1,

				GapTotal: 2,

				GeneratedGap: "none",

				Method: "cocoon:request",

				Priority: "Normal",

				Reason: "missing capability",

				Requested: "Native",

				Route: "Unavailable",

				_tag: "CoverageUnavailableError",

				name: "CoverageUnavailableError",
			},
		);

		const Tauri = CreateTauriBridge(
			vi.fn(async () => {
				throw Coverage;
			}) as unknown as Parameters<typeof CreateTauriBridge>[0],
		);

		const Browser = CreateBrowserBridge();

		(globalThis as any).__LAND_BROWSER_HOST__ = {
			Invoke: vi.fn(async () => {
				throw Coverage;
			}),
		};

		expect(
			await Tauri.Invoke("MountainIPCInvoke", {
				method: "cocoon:request",
			}).catch((Error: unknown) => Error),
		).toBe(Coverage);

		expect(
			await Browser.Invoke("MountainIPCInvoke", {
				method: "cocoon:request",
			}).catch((Error: unknown) => Error),
		).toBe(Coverage);

		delete (globalThis as any).__LAND_BROWSER_HOST__;
	});
});
