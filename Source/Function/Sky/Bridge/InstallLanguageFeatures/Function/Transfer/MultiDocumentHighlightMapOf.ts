/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/MultiDocumentHighlightMapOf.ts: builds the `ResourceMap`-shaped reply the word highlighter iterates.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/MultiDocumentHighlightMapOf
 */

import ArrayOf from "../Normalize/ArrayOf.js";

import URIKeyOf from "./URIKeyOf.js";

/** Build the `ResourceMap`-shaped reply the word highlighter iterates. */
export default (Response: any): any => {
	const Store = new Map<string, any[]>();

	for (const Entry of ArrayOf(Response)) {
		const Key = URIKeyOf(Entry?.uri);

		const Highlights = Array.isArray(Entry?.highlights)
			? Entry.highlights
			: [];

		if (Store.has(Key)) {
			Store.get(Key)!.push(...Highlights);
		} else {
			Store.set(Key, [...Highlights]);
		}
	}

	return {
		clear: () => Store.clear(),

		delete: (URI: any) => Store.delete(URIKeyOf(URI)),

		entries: () => Store.entries(),

		forEach: (Callback: (Value: any, Key: any) => void) => {
			for (const [Key, Value] of Store) {
				Callback(Value, Key);
			}
		},

		get: (URI: any) => Store.get(URIKeyOf(URI)),

		has: (URI: any) => Store.has(URIKeyOf(URI)),

		keys: () => Store.keys(),

		set: (URI: any, Highlights: any) => {
			Store.set(URIKeyOf(URI), Highlights);

			return undefined;
		},

		get size() {
			return Store.size;
		},

		values: () => Store.values(),

		[Symbol.iterator]: () => Store.entries(),
	};
};
