/**
 * # Sky/Source/Function/Sky/Bridge/InstallSearch.ts: registers a Land-native search result provider backed by Mountain search IPC.
 *
 * @module Bridge/InstallSearch
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` registers `Provider` for the `file` scheme under search types `0` (file) and `1` (text) via `__CEL_SERVICES__.Search.registerSearchResultProvider`, then returns.
 * - `fileSearch` calls `Channel.SearchFindFiles` with `[Glob, null, MaxResults]` through `RequestWithCorrelation` and returns `{ limitHit, messages, results }`; `textSearch` calls `Channel.SearchFindInFiles` with `[Pattern, IsRegex, IsCaseSensitive, IsWordMatch, Include, Exclude, MaxResults, null, ClientID]` and returns file matches shaped as `{ resource, results: [{ previewText, rangeLocations }] }`.
 * - `textSearch` subscribes to `sky://search/progress` batches keyed by `ClientID`, forwards undelivered files to `OnProgress`, and removes the handler in `finally`.
 * - `MatchFromHit` accepts Mountain's per-file `{ resource, matches: [{ preview, line_number, columns?, contextBefore?, contextAfter? }] }` shape and maps ranges as 0-based line/column for both `source` and `preview`.
 * - `MUST` return real `URI` objects (via `__CEL_SERVICES__.URI.file`) so workbench dedup can call `.with()` and `.toString()`.
 *
 * ## Limits
 *
 * - Registration is attempted at install and, when `__CEL_SERVICES__.Search` is not populated yet, retried once on the next `cel:services-ready` DOM event; a successful registration is never repeated.
 * - `FolderFromQuery` extracts only the first folder query and is currently unused; Mountain's file search is called without a folder root.
 * - `fileSearch` approximates fuzzy matching with a recursive glob around `<pattern>` and uses only the first include/exclude pattern key.
 * - When `URI` is unavailable, `MakeFileURI` returns a POJO without `.with()`, which the workbench dedup path will reject.
 * - IPC errors are reported through `ToMountain` and return empty results rather than throwing.
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import {
	RequestWithCorrelation,
	type CancellationTokenLike,
} from "./Correlation.js";

import { ToMountain } from "./Diagnostic.js";

/** Minimal URI shape used by the provider. */
interface CelURI {

	/** URI scheme, e.g. `file`. */
	readonly scheme: string;

	/** Path component. */
	readonly path: string;

	/** Platform filesystem path. */
	readonly fsPath: string;

	/** Returns a copy with the given components replaced. */
	with(change: {
		scheme?: string;

		authority?: string;

		path?: string;
	}): CelURI;

	/** Serialises the URI, optionally skipping encoding. */
	toString(skipEncoding?: boolean): string;
}

/** URI constructor surface resolved from the workbench services. */
interface CelURICtor {

	/** Creates a `file:` URI from a filesystem path. */
	file(path: string): CelURI;

	/** Parses a URI string. */
	parse(value: string, strict?: boolean): CelURI;

	/** Builds a URI from components. */
	from(components: {
		scheme: string;

		authority?: string;

		path?: string;
	}): CelURI;
}

/** Subset of the workbench search service used for provider registration. */
interface CelSearchService {

	/** Registers a result provider for `scheme` and search `type`, returning a disposable. */
	registerSearchResultProvider(
		scheme: string,

		type: number,

		provider: unknown,
	): { dispose(): void };
}

/** Installs the search provider once; retries nothing when workbench services are not ready. */
export default async (Dependencies: {
	GetServices: () => {
		Search?: CelSearchService;

		URI?: CelURICtor;

		[key: string]: unknown;
	} | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	Register?: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;
}): Promise<void> => {

	const { GetServices, Invoke, Register } = Dependencies;

	// Progressive search results: Mountain emits `sky://search/progress`
	// batches keyed by the clientId the caller passed; the handler feeds
	// them to the workbench's OnProgress while the request is in flight.
	const ProgressHandlers = new Map<string, (Files: any[]) => void>();

	if (Register) {
		void Register("sky://search/progress", (Payload: any) => {
			const Handler = ProgressHandlers.get(
				String(Payload?.clientId ?? ""),
			);

			if (Handler && Array.isArray(Payload?.files)) {
				Handler(Payload.files);
			}
		});
	}

	// Extract the single-folder root URI from a query - Mountain's
	// search handlers take the active workspace folder, not a set.
	// Multi-root queries fan out over each folder; first one wins for
	// now (Land's scanner is single-root in the debug profile).
	const FolderFromQuery = (Query: any): string | null => {
		const Folder =
			Query?.folderQueries?.[0]?.folder ?? Query?.folder ?? null;

		if (!Folder) return null;

		if (typeof Folder === "string") return Folder;

		return (Folder?.fsPath ?? Folder?.path ?? "") || null;
	};

	// `URI` lookup is re-resolved at every result construction so a
	// SkyBridge that registered before `__CEL_SERVICES__.URI` was
	// bound (event-rescue path runs before the URI patch lands) can
	// pick it up on the first actual search call rather than being
	// stuck with the boot-time snapshot. Cheap - single property
	// read per result row.
	//
	// The provider is registered IN-PROCESS in the workbench, NOT
	// through the extension-host RPC bridge - so the workbench
	// never calls `URI.revive(...)` on what we return. It dedups
	// results via `getComparisonKey(uri)` which is `uri.with({...})`
	// plus `.toString()`. Returning a raw `URIComponents` POJO
	// (`{ $mid:1, path, scheme }`) throws
	// `uri.with is not a function` at the first dedup check.
	const MakeFileURI = (
		FSPath: string,
	): CelURI | { scheme: string; path: string; fsPath: string } => {
		const Constructor = GetServices()?.URI;

		if (Constructor) return Constructor.file(FSPath);

		// Last-resort fallback when `__CEL_SERVICES__.URI` somehow
		// missed the patch. The result is a POJO with the right
		// shape but no `.with()` - the workbench will still throw
		// on dedup, just gracefully now (no `$mid:1` because that
		// implies revive should be called and isn't here).
		return { fsPath: FSPath, path: FSPath, scheme: "file" };
	};

	// Translate a raw Mountain hit into the workbench's `IFileMatch`
	// shape.
	//
	// **Wire shape**: Mountain's `SearchProvider::TextSearch` (in
	// `Mountain/Source/Environment/SearchProvider.rs::TextSearch`)
	// returns one entry per FILE that contained matches:
	//
	// ```json
	// [
	//   {
	//     "resource": "file:///abs/path.ts",
	//     "matches": [
	//       { "preview": "line text", "line_number": 42 },
	//       { "preview": "another",   "line_number": 51 }
	//     ]
	//   },
	//   ...
	// ]
	// ```
	//
	// **Workbench shape**: `IFileMatch` is one entry per file with
	// `results[]` carrying every per-line match (`preview` + range).
	// A flat per-hit fallback (`uri`, `lineNumber`, `preview`) is also
	// accepted when `matches` is absent.
	const MatchFromHit = (Hit: any) => {
		const OSPath = String(Hit?.resource ?? Hit?.uri ?? "").replace(
			/^file:\/\//,
			"",
		);

		type LineHit = {
			preview: string;

			lineNumber: number;

			columns: Array<{ start: number; end: number }>;

			contextBefore: string[];

			contextAfter: string[];
		};

		const PerLineMatches: LineHit[] = Array.isArray(Hit?.matches)

			? Hit.matches.map((Inner: any) => ({
					columns: Array.isArray(Inner?.columns)

						? Inner.columns.map((C: any) => ({
								end: Number(C?.end ?? 0),
								start: Number(C?.start ?? 0),
							}))

						: [],
					contextAfter: Array.isArray(Inner?.contextAfter)

						? Inner.contextAfter.map((Each: unknown) =>
								String(Each ?? ""),
							)

						: [],
					contextBefore: Array.isArray(Inner?.contextBefore)

						? Inner.contextBefore.map((Each: unknown) =>
								String(Each ?? ""),
							)

						: [],
					lineNumber: Number(
						Inner?.line_number ?? Inner?.lineNumber ?? 1,
					),
					preview: String(Inner?.preview ?? ""),
				}))

			: // Backwards-compat: also accept a flat per-hit shape
				// `{ uri, lineNumber, preview }` for any future Mountain
				// path that returns flat hits.
				[
					{
						columns: [],

						contextAfter: [],

						contextBefore: [],

						lineNumber: Number(
							Hit?.lineNumber ?? Hit?.line_number ?? 1,
						),

						preview: String(Hit?.preview ?? ""),
					},
				];

		return {
			resource: MakeFileURI(OSPath),

			results: PerLineMatches.map((M) => {
				// VS Code's current `ITextSearchMatch` shape (≥1.92):
				//   {
				//     uri?: URI,
				//     rangeLocations: { source: ISearchRange,
				//                       preview: ISearchRange }[],
				//     previewText: string,
				//   }
				// The OLD `{preview: {text, matches}, ranges}` shape
				// was renamed: `preview.text` → `previewText`, and
				// `preview.matches` + `ranges` collapsed into a single
				// pair-array `rangeLocations[]`. Stock vscode passes
				// our matches through `searchResult.add()` which
				// reads `previewText` + `rangeLocations` and silently
				// rejects (count-of-zero) entries with the old shape -
				// which is why the search panel showed 0 results
				// despite Mountain returning 2560 line-matches.
				//
				// `source` is the 0-based line/column in the original file
				// that matched; `preview` is the 0-based line/column
				// within `previewText` for highlight underlining.
				//
				// When Mountain didn't supply columns (older ripgrep
				// path or zero-width match), produce a single full-
				// line range so the row still renders.
				// `MatchImpl` (workbench/contrib/search/.../match.ts:31)
				// indexes `_fullPreviewLines[startLineNumber]` directly,
				// then +1's both axes when constructing the editor
				// `Range`. So both `source` and `preview` must be
				// fully 0-based here.
				const SourceLine = Math.max(0, M.lineNumber - 1);

				// Context lines ride above/below the matched line inside
				// `previewText`; `PreviewLine` is the matched line's 0-based
				// line within that joined text.
				const HasContext =
					M.contextBefore.length > 0 || M.contextAfter.length > 0;

				const PreviewText = HasContext
					? [...M.contextBefore, M.preview, ...M.contextAfter].join(
							"\n",
						)

					: M.preview;

				const PreviewLine = M.contextBefore.length;

				return {
					previewText: PreviewText,
					rangeLocations:
						M.columns.length > 0
							? M.columns.map((C) => ({
									preview: {
										endColumn: C.end,
										endLineNumber: PreviewLine,
										startColumn: C.start,
										startLineNumber: PreviewLine,
									},
									source: {
										endColumn: C.end,
										endLineNumber: SourceLine,
										startColumn: C.start,
										startLineNumber: SourceLine,
									},
								}))

							: [
									{
										preview: {
											endColumn: M.preview.length,
											endLineNumber: PreviewLine,
											startColumn: 0,
											startLineNumber: PreviewLine,
										},
										source: {
											endColumn: M.preview.length,
											endLineNumber: SourceLine,
											startColumn: 0,
											startLineNumber: SourceLine,
										},
									},
								],
				};
			}),
		};
	};

	const Provider = {
		clearCache: async (_Key: string) => undefined,

		fileSearch: async (Query: any, Token?: unknown) => {
			// IFileQuery.filePattern is the user's typed filename
			// fragment (e.g. "set" matches "settings.ts"). Mountain's
			// `search:findFiles` takes a glob, so wrap the fragment
			// as `**/<pattern>*` to get prefix-substring matching -
			// a close approximation to VS Code's fuzzy file matcher.
			const Raw = String(Query?.filePattern ?? "").trim();

			const FolderRoot = FolderFromQuery(Query);

			const Glob = Raw
				? `**/*${Raw}*`
				: (Object.keys(Query?.includePattern ?? {})[0] ?? "**");

			const MaxResults = Number(Query?.maxResults ?? 500);

			try {
				// Positional contract for `search:findFiles` (see
				// `Mountain/Source/IPC/WindServiceHandlers/Search.rs::handle_search_find_files`):
				//   [include, exclude?, max?, useIgnore?, followSymlinks?]
				// `null` for exclude is required - dropping it shifts
				// `MaxResults` into the exclude slot which the
				// glob-extractor then ignores, leaving max defaulted
				// to 10000 instead of the requested cap.
				const Files = (await RequestWithCorrelation(
					Invoke,

					Channel.SearchFindFiles,

					[Glob, null, MaxResults],

					{ Token: Token as CancellationTokenLike | undefined },
				)) as string[];

				const Results = (Files ?? []).map((URI) => ({
					resource: MakeFileURI(
						String(URI).replace(/^file:\/\//, ""),
					),
				}));
				// Suppress unused warning - FolderRoot would be used
				// by a multi-folder fan-out that we don't need yet.
				void FolderRoot;
				return {
					limitHit: Results.length >= MaxResults,
					messages: [],
					results: Results,
				};
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`fileSearch failed: ${Error instanceof globalThis.Error ? Error.message : String(Error)}`,
				);
				return { limitHit: false, messages: [], results: [] };
			}
		},

		getAIName: async () => undefined,
		textSearch: async (
			Query: any,

			OnProgress?: (Item: unknown) => void,

			Token?: unknown,
		) => {
			const Pattern = String(Query?.contentPattern?.pattern ?? "");

			if (!Pattern) {
				return { limitHit: false, messages: [], results: [] };
			}

			const IsRegex = Boolean(Query?.contentPattern?.isRegExp);

			const IsCaseSensitive = Boolean(
				Query?.contentPattern?.isCaseSensitive,
			);

			const IsWordMatch = Boolean(Query?.contentPattern?.isWordMatch);

			const Include = Object.keys(Query?.includePattern ?? {})[0] ?? "**";

			const Exclude = Object.keys(Query?.excludePattern ?? {})[0] ?? "";

			const MaxResults = Number(Query?.maxResults ?? 1000);

			const ClientID = `search-${Date.now()}-${Math.random()
				.toString(36)
				.slice(2)}`;

			// Files already fed to the workbench through a progress batch;
			// the final loop skips them so a file is never reported twice.
			const Delivered = new Set<string>();

			if (typeof OnProgress === "function") {
				ProgressHandlers.set(ClientID, (Files: any[]) => {
					for (const Hit of Files) {
						Delivered.add(String(Hit?.resource ?? ""));

						try {
							OnProgress?.(MatchFromHit(Hit));
						} catch (ProgressErr) {
							ToMountain(
								"sky-bridge",

								`OnProgress threw on progress file ${Hit?.resource}: ${ProgressErr instanceof Error ? ProgressErr.message : String(ProgressErr)}`,
							);
						}
					}
				});
			}

			try {
				// `search:findInFiles` is the longest-running request the Sky
				// tier sends; a query the user retypes must cancel the one it
				// replaces, so the provider's token is forwarded.
				const Raw = (await RequestWithCorrelation(
					Invoke,

					Channel.SearchFindInFiles,

					[
						Pattern,

						IsRegex,

						IsCaseSensitive,

						IsWordMatch,

						Include,

						Exclude,

						MaxResults,

						null,

						ClientID,
					],

					{ Token: Token as CancellationTokenLike | undefined },
				)) as any[];

				const Results: any[] = [];

				let LineMatchCount = 0;

				let OnProgressCalled = 0;

				const HasOnProgress = typeof OnProgress === "function";

				for (const Hit of Raw ?? []) {
					const Match = MatchFromHit(Hit);

					LineMatchCount += Match.results?.length ?? 0;

					if (
						HasOnProgress &&
						!Delivered.has(String((Hit as any)?.resource ?? ""))
					) {
						try {
							OnProgress?.(Match);

							OnProgressCalled++;
						} catch (ProgressErr) {
							ToMountain(
								"sky-bridge",

								`OnProgress threw on file ${(Hit as any)?.resource}: ${ProgressErr instanceof Error ? ProgressErr.message : String(ProgressErr)}`,
							);
						}
					}

					Results.push(Match);
				}

				void LineMatchCount;

				void OnProgressCalled;

				return {
					limitHit: Results.length >= MaxResults,
					messages: [],
					results: Results,
				};
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`textSearch failed: ${Error instanceof globalThis.Error ? Error.message : String(Error)}`,
				);

				return { limitHit: false, messages: [], results: [] };
			} finally {
				ProgressHandlers.delete(ClientID);
			}
		},
	};

	/** Whether the provider has been registered with the workbench. */
	let Registered = false;

	/** Register the provider once; returns `false` when the service is not ready. */
	const TryRegisterProvider = (): boolean => {
		if (Registered) return true;

		const Services = GetServices();

		if (!Services?.Search?.registerSearchResultProvider) return false;

		try {
			Services.Search.registerSearchResultProvider("file", 0, Provider); // file

			Services.Search.registerSearchResultProvider("file", 1, Provider); // text

			Registered = true;

			Invoke("RenderDevLog", {
				Message:
					"[SkyBridge] search provider registered (file scheme, types 0+1)",
				Tag: "search",
				message:
					"[SkyBridge] search provider registered (file scheme, types 0+1)",
				tag: "search",
			}).catch(() => {});

			return true;
		} catch (Error) {
			Invoke("RenderDevLog", {
				Message: `[SkyBridge] registerSearchResultProvider threw: ${String(Error)}`,
				Tag: "search",
				message: `[SkyBridge] registerSearchResultProvider threw: ${String(Error)}`,
				tag: "search",
			}).catch(() => {});

			return false;
		}
	};

	if (!TryRegisterProvider() && typeof window !== "undefined") {
		// Services can be exposed after the bridge installs (the workbench
		// accessor dispatches `cel:services-ready` when it populates the
		// bag). Retry once instead of leaving search without a provider for
		// the rest of the session.
		window.addEventListener(
			"cel:services-ready",

			() => {
				TryRegisterProvider();
			},

			{ once: true },
		);
	}
};
