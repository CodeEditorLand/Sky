/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/DataTransferFromDTO.ts: builds the minimal `VSDataTransfer`-shaped value from a prepare reply.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/DataTransferFromDTO
 */

/** Build the minimal `VSDataTransfer`-shaped value from a prepare reply. */
export default (DTO: any): any => {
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

	const Lower = new Map<string, any>(
		Entries.map(([Type, Item]): [string, any] => [
			Type.toLowerCase(),

			Item,
		]),
	);

	return {
		get: (MIME: string) => Lower.get(String(MIME).toLowerCase()),

		has: (MIME: string) => Lower.has(String(MIME).toLowerCase()),

		matches: (Pattern: string) =>
			Lower.has(String(Pattern).toLowerCase()),

		get size() {
			return Entries.length;
		},

		[Symbol.iterator]: () => Entries[Symbol.iterator](),
	};
};
