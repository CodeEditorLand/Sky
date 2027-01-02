/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/SkyBridgeState.ts: module-level mutable bridge state shared by the decomposed bridge leaves.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/SkyBridgeState
 */

/** Module-level mutable state shared across the Sky bridge leaves. */
export default interface SkyBridgeState {
	/** Whether the bridge has finished installing (or was skipped). */
	Installed: boolean;

	/** The in-flight install, shared by concurrent callers. */
	InstallPromise: Promise<void> | null;

	/** Hydrated URI-argument builder; pass-through until install-time hydration. */
	BuildOpenArg: (Source: unknown) => unknown;

	/** Hydrated output-channel buffer map; empty until install-time hydration. */
	OutputChannels: Map<string, string[]>;

	/** Hydrated output-channel buffer factory; in-memory placeholder until install-time hydration. */
	GetOrCreateChannel: (ID: string, Name?: string) => string[];

	/** Output channel ids already registered with the exposed registry. */
	RegisteredOutputChannels: Set<string>;

	/** Monotonic request id for `$handleDrop` file-data correlation. */
	TreeViewDropRequestID: number;

	/**
	 * Drop files retained for the reverse `$resolveDropFileData` path:
	 * `requestId` -> `{ ViewID, Files: dataItemId -> asFile() result }`.
	 *
	 * The vanilla main-thread `DataTransferFileCache` keeps each `asFile()` result
	 * alive for the duration of `$handleDrop`; Sky mirrors that lifetime so the
	 * ext host can pull the bytes back through `sky://tree-view/resolveDropFileData`
	 * while the extension's `onDrop` handler runs. The entry is deleted when the
	 * `tree.handleDrop` request settles.
	 */
	TreeViewDropFiles: Map<number, { ViewID: string; Files: Map<string, any> }>;

	/** `cel:*` CustomEvent consumer-presence tracker; placeholder until hydrated at idle time. */
	CelConsumers: { has: (Type: string) => boolean };

	/** `cel:*` CustomEvent dispatch log recorder; placeholder until hydrated at idle time. */
	CelDispatchLog: (DOMEvent: string, HasConsumer: boolean) => void;
}
