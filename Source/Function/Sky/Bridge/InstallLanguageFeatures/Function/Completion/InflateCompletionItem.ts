/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Completion/InflateCompletionItem.ts: inflates one compressed `ISuggestDataDto` entry or passes a DTO item through.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Completion/InflateCompletionItem
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

/** Inflate one compressed `ISuggestDataDto` entry or pass a DTO item through. */
export default (
	Item: any,

	DefaultRange: any,

	ProviderHandle?: number,
): any => {
	if (Item === null || typeof Item !== "object") return null;

	const Compressed =
		!("label" in Item) && ("a" in Item || "b" in Item || "h" in Item);

	const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Item) ?? ProviderHandle;

	if (Compressed) {
		const Label = Item.a;

		const Command = Item.o
			? {
					arguments: Item.n ? [Item.n] : Item.p,

					id: Item.o,

					title: "",
				}
			: undefined;

		return {
			_id: Item.x ?? Item._id,

			_providerHandle: Handle,

			additionalTextEdits: Item.l,

			command: Command,

			commitCharacters:
				typeof Item.k === "string" ? Array.from(Item.k) : Item.k,

			detail: Item.c,

			documentation: Item.d,

			filterText: Item.f,

			insertText:
				Item.h ??
				(typeof Label === "string" ? Label : Label?.label),

			insertTextRules: Item.i,

			kind: Item.b,

			label: Label,

			preselect: Item.g,

			range: Item.j ?? DefaultRange,

			sortText: Item.e,

			tags: Item.m,
		};
	}

	const Output = { ...Item };

	if (
		Output.insertText === undefined &&
		typeof Output.label === "string"
	) {
		Output.insertText = Output.label;
	}

	if (Output._id === undefined) Output._id = Item.x ?? Item._id;

	if (Output._providerHandle === undefined) {
		Output._providerHandle = Handle;
	}

	return Output;
};
