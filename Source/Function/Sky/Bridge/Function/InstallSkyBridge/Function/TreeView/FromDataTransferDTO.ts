/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/FromDataTransferDTO.ts: builds the minimal `VSDataTransfer`-shaped value from a drag `DataTransferDTO`.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/FromDataTransferDTO
 */

/**
 * Build the minimal `VSDataTransfer`-shaped value the workbench iterates
 * after `handleDrag`. Entries carry `asString`/`asFile` so a later drop can
 * be converted back into a `DataTransferDTO`.
 */
const FromDataTransferDTO = (DTO: any): any => {
	const Entries: Array<[string, any]> = [];

	const Items: unknown[] = Array.isArray(DTO?.items) ? DTO.items : [];

	for (const Entry of Items) {
		if (!Array.isArray(Entry) || Entry.length < 2) continue;

		const Type = String(Entry[0] ?? "");

		const Item = (Entry[1] ?? {}) as any;

		const AsString = String(Item.asString ?? "");

		Entries.push([
			Type,

			{
				asFile: () => undefined,

				asString: async () => AsString,

				id: Item.id,

				value: AsString,
			},
		]);
	}

	const Lower = new Map(
		Entries.map(([Type, Item]) => [Type.toLowerCase(), Item]),
	);

	return {
		get: (Mime: string) => Lower.get(String(Mime).toLowerCase()),

		has: (Mime: string) => Lower.has(String(Mime).toLowerCase()),

		matches: (Pattern: string) => Lower.has(String(Pattern).toLowerCase()),

		get size() {
			return Entries.length;
		},

		[Symbol.iterator]: () => Entries[Symbol.iterator](),
	};
};

export default FromDataTransferDTO;
