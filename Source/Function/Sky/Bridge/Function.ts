/**
 * # Sky/Source/Function/Sky/Bridge/Function.ts: function category router for the Sky bridge.
 *
 * @module Bridge/Function
 */

export { default as CreateTauriBridge } from "./Function/CreateTauriBridge.js";

export { default as CreategRPCBridge } from "./Function/CreategRPCBridge.js";

export { default as CreateBrowserBridge } from "./Function/CreateBrowserBridge.js";

export { default as SelectRendererBridge } from "./Function/SelectRendererBridge.js";

export { default as SelectBakedRendererBridge } from "./Function/SelectBakedRendererBridge.js";

export {
	RendererBridgeKindOf,
	type RendererBridgeKind,
	type TransportSelectionLike,
} from "./Function/RendererBridgeKind.js";

export { default as ResolveHost } from "./Function/ResolveHost.js";

export { default as InstallHost } from "./Function/InstallHost.js";

export { default as InstallSecretStorageProvider } from "./Function/InstallSecretStorageProvider.js";

export { default as InstallSkyBridge } from "./Function/InstallSkyBridge.js";
