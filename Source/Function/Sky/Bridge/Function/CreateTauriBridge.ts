/**
 * # Sky/Source/Function/Sky/Bridge/Function/CreateTauriBridge.ts: builds the unchanged Tauri bridge over host invoke/listen.
 *
 * @module Bridge/Function/CreateTauriBridge
 */

import { invoke as TauriCoreInvoke } from "@tauri-apps/api/core";

import { listen as TauriEventListen } from "@tauri-apps/api/event";

import type RendererBridge from "../Interface/RendererBridge.js";

import type RendererBridgeInvoke from "../Type/RendererBridgeInvoke.js";

import type RendererBridgeListen from "../Type/RendererBridgeListen.js";

/** Build the unchanged Tauri bridge over the host invoke/listen. */
export default function CreateTauriBridge(
	Invoke: RendererBridgeInvoke = TauriCoreInvoke as unknown as RendererBridgeInvoke,

	Listen: RendererBridgeListen = TauriEventListen as unknown as RendererBridgeListen,
): RendererBridge {

	return {
		Invoke: <T>(Command: string, Args?: Record<string, unknown>) =>
			Invoke<T>(Command, Args),

		Kind: "TauriBridge",

		Listen: <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => Listen(Channel, Handler),
	};
}
