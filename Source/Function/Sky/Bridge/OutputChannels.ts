/**
 * # Element/Sky/Source/Function/Sky/Bridge/OutputChannels.ts: local mirror of Mountain's output-channel registry.
 *
 * ## Contract
 *
 * - `OutputChannels(<GetWorkbench>) -> { Channels, GetOrCreate }`: returns a fresh channel map and a factory; `GetOrCreate(<ID>, <Name>?)` creates the buffer for `<ID>` when absent and returns it.
 * - On creation with a `<Name>`, calls `workbench.action.output.show` when the workbench exists, ignoring a rejection.
 *
 * ## Limits
 *
 * - The map is a snapshot for bridges and tests; painting the Output panel is done by `InstallEditorAndOutput.ts` through `__CEL_SERVICES__.Output.getChannel(id).append(text)`.
 * - `workbench.action.output.show` is called without the channel id, and a missing or rejecting command is ignored.
 */
/** Create the channel mirror and its factory. */
export default (
	GetWorkbench: () => {
		commands: { executeCommand: (id: string) => unknown };
	} | null,
): {

	Channels: Map<string, string[]>;

	GetOrCreate: (ID: string, Name?: string) => string[];
} => {

	/** Channel buffers by id. */
	const Channels = new Map<string, string[]>();

	/** Return the buffer for `<ID>`, creating it (and announcing it when named) on first use. */
	const GetOrCreate = (ID: string, Name?: string): string[] => {
		if (!Channels.has(ID)) {
			Channels.set(ID, []);

			const Wb = GetWorkbench();

			if (Wb && Name) {
				// `executeCommand` returns a Thenable; `.catch` may be
				// absent on minimal Thenable shapes, so call it
				// defensively and ignore the absent-handler case.
				const ShowResult = Wb.commands.executeCommand(
					"workbench.action.output.show",
				) as { catch?: (handler: () => unknown) => unknown };

				ShowResult.catch?.(() => undefined);
			}
		}

		return Channels.get(ID)!;
	};

	return { Channels, GetOrCreate };
};
