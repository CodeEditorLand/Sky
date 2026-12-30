/**
 * # Sky/Source/Function/Sky/Bridge/Function/CreateBrowserBridge.ts: builds the browser host bridge.
 *
 * @module Bridge/Function/CreateBrowserBridge
 */

import { listen as TauriEventListen } from "@tauri-apps/api/event";

import type RendererBridge from "../Interface/RendererBridge.js";

import type RendererBridgeInvoke from "../Type/RendererBridgeInvoke.js";

import type RendererBridgeListen from "../Type/RendererBridgeListen.js";

import ResolveTauriInvoke from "./ResolveTauriInvoke.js";

/** Resolve a browser-provided invoke/listen hook installed by a browser proxy. */
function ResolveBrowserHost():
	| {

			Invoke?: RendererBridgeInvoke;

			Listen?: RendererBridgeListen;
	  }

	| undefined {

	try {
		const Host = (globalThis as any).__LAND_BROWSER_HOST__;

		return Host && typeof Host === "object" ? Host : undefined;
	} catch {
		/* swallow-policy: justified expected host probe fallback */
		return undefined;
	}
}

/**
 * Build the browser host: a `__LAND_BROWSER_HOST__` hook when a browser proxy
 * installed one, otherwise DOM `land:event:<channel>` events and an explicit
 * invoke refusal (a Tauri invoke is used only when the page is a Tauri webview).
 */
export default function CreateBrowserBridge(): RendererBridge {

	return {
		Invoke: async <T>(
			Command: string,

			Args?: Record<string, unknown>,
		): Promise<T> => {
			const Browser = ResolveBrowserHost();

			if (typeof Browser?.Invoke === "function") {
				return Browser.Invoke<T>(Command, Args);
			}

			const Tauri = ResolveTauriInvoke();

			if (Tauri) return Tauri<T>(Command, Args);

			throw new Error(
				`Land browser host has no invoke transport for ${Command}`,
			);
		},

		Kind: "BrowserBridge",

		Listen: async <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => {
			const Browser = ResolveBrowserHost();

			if (typeof Browser?.Listen === "function") {
				return Browser.Listen(
					Channel,

					Handler as (Event: { payload: any }) => void,
				);
			}

			if (ResolveTauriInvoke()) {
				return TauriEventListen(
					Channel,

					Handler as (Event: { payload: any }) => void,
				);
			}

			if (
				typeof window !== "undefined" &&
				typeof window.addEventListener === "function"
			) {
				const EventName = `land:event:${Channel}`;

				const Listener = (Event: Event): void =>
					Handler({
						payload: (Event as CustomEvent).detail as T,
					});

				window.addEventListener(EventName, Listener);

				return () => window.removeEventListener(EventName, Listener);
			}

			return () => {};
		},
	};
}
