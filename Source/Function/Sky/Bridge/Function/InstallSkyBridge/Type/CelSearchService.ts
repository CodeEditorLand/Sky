/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelSearchService.ts: subset of `ISearchService` the bridge writes to.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelSearchService
 */

/** The subset of `ISearchService` the bridge writes to. */
export default interface CelSearchService {
	// `SearchProviderType`: file=0, text=1, aiText=2. Schema is the URI
	// scheme the provider answers for - "file" for local workspace content.
	/** Register the provider for `<scheme>` and search provider `<type>`. */
	registerSearchResultProvider(
		scheme: string,

		type: number,

		provider: unknown,
	): { dispose(): void };
}
