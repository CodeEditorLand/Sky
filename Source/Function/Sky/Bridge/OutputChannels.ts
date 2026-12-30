/**
 * # Element/Sky/Source/Function/Sky/Bridge/OutputChannels.ts: local mirror of Mountain's output-channel registry.
 *
 * ## Contract
 *
 * - `OutputChannels() -> { Channels, GetOrCreate }`: returns a fresh channel map and a factory; `GetOrCreate(<ID>, <Name>?)` creates the buffer for `<ID>` when absent and returns it.
 * - Creating a channel never reveals the Output panel; only the explicit `sky://output/show` / `sky://output/reveal` channels do.
 *
 * ## Limits
 *
 * - The map is a snapshot for bridges and tests; painting the Output panel is done by `InstallEditorAndOutput.ts` through `__CEL_SERVICES__.Output.getChannel(id).append(text)`.
 * - `GetOrCreate` ignores `<Name>` (the live channel label is registered by `EnsureOutputChannel` in `InstallSkyBridge.ts`); a missing channel id is the caller's responsibility.
 */
/** Create the channel mirror and its factory. */
export default (): {

	Channels: Map<string, string[]>;

	GetOrCreate: (ID: string, Name?: string) => string[];
} => {

	/** Channel buffers by id. */
	const Channels = new Map<string, string[]>();

	/** Return the buffer for `<ID>`, creating it on first use. */
	const GetOrCreate = (ID: string, _Name?: string): string[] => {
		if (!Channels.has(ID)) {
			Channels.set(ID, []);
		}

		return Channels.get(ID)!;
	};

	return { Channels, GetOrCreate };
};
