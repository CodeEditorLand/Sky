/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/CreateSkyBridgeState.ts: creates the module-level mutable bridge state shared by the decomposed leaves.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/CreateSkyBridgeState
 */

import type SkyBridgeState from "../Type/SkyBridgeState.js";

/** Creates the module-level mutable bridge state shared by the decomposed leaves. */
export default (): SkyBridgeState => {
	// `cel:*` CustomEvent consumer-presence tracking lives in
	// `Bridge/CelDispatchTracking.ts`. These placeholders report no consumer
	// and log nothing until `InstallCelDispatchTracking` hydrates them at idle
	// time; the install pass replaces both with the real bag.
	// URI helpers for command arguments
	//
	// Stock VS Code commands like `vscode.open` accept either a real `URI`
	// instance OR a `URIComponents` POJO with `$mid:1` (the workbench's
	// `URI.revive(...)` lifts those at the boundary). The real class is
	// preferred when available because:
	//
	//   1. In-process consumers (search dedup Map, command palette quick
	//      pick) call `uri.with(...)` / `uri.toString()` directly without
	//      going through `revive`.
	//   2. Round-tripping a real URI through serialisation is loss-free,
	//      while a POJO has to be rebuilt by every consumer.
	//
	// `BuildOpenArg` accepts whatever the caller gives us (string,
	// pre-built URI instance, plain UriComponents, or a workspace-folder
	// shape with `.uri` nested) and produces a real URI when the bundled
	// class is available. Fallback POJO retains `$mid:1` so the few code
	// paths that DO call `revive` still work.
	// `BuildOpenArg` lives in `Bridge/BuildOpenArg.ts`. Bridge.ts hydrates
	// the helper inside `_InstallSkyBridgeOnce` (it requires
	// `__CEL_SERVICES__.URI` which is only populated after the workbench's
	// `web.main.js` runs `ExposeAccessor`). The local symbol below is a
	// pass-through until install-time hydration replaces it.
	// `OutputChannels` map + `GetOrCreateChannel` live in
	// `Bridge/OutputChannels.ts`. The install pass hydrates the helper inside
	// `HydrateBridgeModules`; the local symbols below are install-time
	// placeholders until hydration replaces them.
	const State: SkyBridgeState = {
		/** Whether the bridge has finished installing (or was skipped). */
		Installed: false,

		/** The in-flight install, shared by concurrent callers. */
		InstallPromise: null,

		BuildOpenArg: (Source: unknown): unknown => Source,

		OutputChannels: new Map<string, string[]>(),

		/** Return the output channel buffer for `<ID>`, creating it when absent. */
		GetOrCreateChannel: (ID: string, _Name?: string): string[] => {
			if (!State.OutputChannels.has(ID)) {
				State.OutputChannels.set(ID, []);
			}

			return State.OutputChannels.get(ID)!;
		},

		RegisteredOutputChannels: new Set<string>(),

		TreeViewDropRequestID: 0,

		TreeViewDropFiles: new Map<
			number,
			{ ViewID: string; Files: Map<string, any> }
		>(),

		CelConsumers: {
			has: () => false,
		},

		CelDispatchLog: () => {},
	};

	return State;
};
