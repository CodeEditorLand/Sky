/**
 * # Sky/Source/Workbench/BrowserProxy/Services/Proxy.ts: Mountain services proxy for the BrowserProxy workbench.
 *
 * @module Workbench/BrowserProxy/Services/Proxy
 *
 * ## Contract
 *
 * - Installs `window.__MOUNTAIN_PROXY__` with `available` (whether the
 *   bridge-installed host invoke function exists), `services()` (the live `__CEL_SERVICES__` bag),
 *   `invoke(Command, Args?)` (direct host command), `mountain(Method, Params)`
 *   (`MountainIPCInvoke`), `request(Method, Payload)` (`cocoon:request` via
 *   `MountainIPCInvoke`) and `notify(Method, Payload)` (`cocoon:notify`).
 * - Records `land:browserproxy:proxy:installed` when the global is installed.
 * - Every method resolves `undefined` instead of throwing when the host invoke or
 *   the target bridge is unavailable.
 *
 * ## Limits
 *
 * - Does not wrap individual workbench services or intercept `window.vscode`
 *   calls; callers use `services()` and the invoke helpers directly.
 * - The proxy object is installed once per page; a later module evaluation
 *   keeps the existing object.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../Function/Polyfill/Host.js";

import { ReadCelService } from "../../../Function/Sky/Bridge/Services.Registry.js";

/** Structural shape of the installed proxy. */
interface MountainProxy {

	readonly available: boolean;

	invoke(Command: string, Args?: unknown): Promise<unknown>;

	mountain(Method: string, Params?: unknown[]): Promise<unknown>;

	notify(Method: string, Payload?: unknown): Promise<unknown>;

	request(Method: string, Payload?: unknown): Promise<unknown>;

	services(): unknown;
}

/** Call one host command, resolving `undefined` when invoke is absent. */
const CallHost = async (
	Command: string,

	Args?: unknown,
): Promise<unknown> => {

	try {
		const Invoke = HostInvoke();

		if (!Invoke) return undefined;

		return await Invoke(
			Command,

			Args as Record<string, unknown> | undefined,
		);
	} catch {
		return undefined;
	}
};

/** Build the proxy object bound to the current route-selected host. */
const BuildProxy = (): MountainProxy => ({
	available: typeof HostInvoke() === "function",

	invoke: (Command: string, Args?: unknown) => CallHost(Command, Args),

	mountain: (Method: string, Params: unknown[] = []) =>
		CallHost("MountainIPCInvoke", { method: Method, params: Params }),

	notify: (Method: string, Payload?: unknown) =>
		CallHost("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		}),

	request: (Method: string, Payload?: unknown) =>
		CallHost("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		}),

	services: () => ReadCelService(),
});

try {

	if (
		typeof window !== "undefined" &&
		(window as any).__MOUNTAIN_PROXY__ === undefined
	) {
		(window as any).__MOUNTAIN_PROXY__ = BuildProxy();

		performance.mark(TelemetryEvents.MarkBrowserProxyProxyInstalled);
	}
} catch {

	/* the workbench may run without performance or a writable window */
}

export default {};
