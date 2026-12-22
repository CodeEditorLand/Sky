/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallInlineCompletions.ts: registers the Monaco inline-completions provider that forwards ghost-text requests to Mountain.
 *
 * @module Bridge/InstallInlineCompletions
 *
 * ## Contract
 *
 * - `InstallInlineCompletions({ GetServices, Invoke }) -> Promise<void>`: registers a provider for `{ exclusive: false, language: "*" }` on `Services.LanguageFeatures.inlineCompletionsProvider`; when that service or its `register` is absent at install, retries once on `cel:services-ready`.
 * - `provideInlineCompletions(<Model>, <Position>, <Context>, <Token>)`: invokes `MountainIPCInvoke` with method `language:provideInlineCompletions` and one positional `{ uri, position: { line, character }, context: { triggerKind, selectedSuggestionInfo } }` (0-based line and character); maps `response.items` to `{ insertText, range, command, completeBracketPairs: false }`.
 * - MUST wrap `insertText` as `{ snippet }` only when the item has `isSnippet === true`; otherwise pass the raw text so `$` and `\` stay literal.
 * - Refuses a model with no URI: returns `{ items: [] }` (mechanism: `if (!URI)` guard).
 *
 * ## Limits
 *
 * - Any invoke failure resolves `{ items: [] }`; a registration throw is swallowed.
 * - `freeInlineCompletions`, `handleItemDidShow` and `handlePartialAccept` are no-ops.
 * - The context is passed through as `triggerKind` (default `0`) and `selectedSuggestionInfo`; the cancellation token is checked before and after the request (an in-flight request is not aborted).
 */

/** Register the wildcard inline-completions provider when the service is present. */
export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { GetServices, Invoke } = Dependencies;

	// Wildcard selector: match every language so every extension's
	// registered inline completion provider is reachable regardless of
	// which language is active. VS Code's workbench uses the same pattern
	// internally for Copilot's `InlineCompletionItem` bridge.
	const Selector = { exclusive: false, language: "*" };

	const Provider = {
			/**
			 * Called by Monaco when the cursor is idle and inline ghost
			 * text should be shown. Forwards to Mountain which dispatches
			 * to the Cocoon-side registered provider(s).
			 */
			async provideInlineCompletions(
				Model: unknown,

				Position: unknown,

				_Context: unknown,

				_Token: unknown,
			) {
				if ((_Token as any)?.isCancellationRequested) {
					return { items: [] };
				}

				const URI =
					(Model as any)?.uri?.toString?.() ??
					(Model as any)?.uri ??
					"";

				// 0-based
				const Line = ((Position as any)?.lineNumber ?? 1) - 1;

				// 0-based
				const Character = ((Position as any)?.column ?? 1) - 1;

				if (!URI) return { items: [] };

				try {
					const Response = (await Invoke("MountainIPCInvoke", {
						method: "language:provideInlineCompletions",
						params: [
							{
								context: {
									selectedSuggestionInfo: (_Context as any)

										?.selectedSuggestionInfo,
									triggerKind:
										(_Context as any)?.triggerKind ?? 0,
								},
								position: {
									character: Character,
									line: Line,
								},
								uri: URI,
							},
						],
					})) as { items?: unknown[] } | null | undefined;

					if ((_Token as any)?.isCancellationRequested) {
						return { items: [] };
					}

					return {
						items: (Array.isArray(Response?.items)
							? (Response!.items as any[])
							: []
						).map((Item: any) => {
							// Only wrap as { snippet } when the provider explicitly
							// marks it as a snippet. Wrapping every completion as a
							// snippet causes literal `$` and `\` characters to be
							// interpreted as snippet syntax, corrupting completions.
							const RawText =
								typeof Item?.insertText === "string"
									? Item.insertText
									: typeof Item?.text === "string"
										? Item.text
										: "";

							const InsertText =
								Item?.isSnippet === true
									? { snippet: RawText }

									: RawText;

							return {
								command: Item?.command,
								completeBracketPairs: false,
								insertText: InsertText,
								range: Item?.range,
							};
						}),
					};
				} catch {
					return { items: [] };
				}
			},

			/** No-op: items are plain objects with no external refs. */
			freeInlineCompletions(_Completions: unknown) {
				// No-op: items are plain objects with no external refs.
			},

			/** No-op: telemetry only. */
			handleItemDidShow(
				_Completions: unknown,

				_Item: unknown,

				_InsertText: unknown,
			) {
				// No-op: telemetry only.
			},

			/** No-op. */
			handlePartialAccept(
				_Completions: unknown,

				_Item: unknown,

				_AcceptedCharacters: unknown,

				_Info: unknown,
			) {
				// No-op.
			},
		};

	/** Register the provider once; returns `false` when the service is not ready. */
	const TryRegisterProvider = (): boolean => {
		const LanguageFeatures = (GetServices() as any)?.LanguageFeatures;

		if (!LanguageFeatures?.inlineCompletionsProvider?.register) {
			return false;
		}

		try {
			LanguageFeatures.inlineCompletionsProvider.register(
				Selector,

				Provider,
			);

			return true;
		} catch {
			// Registration may throw if the service is in a torn-down state.
			return false;
		}
	};

	if (!TryRegisterProvider() && typeof window !== "undefined") {
		window.addEventListener(
			"cel:services-ready",

			() => {
				TryRegisterProvider();
			},

			{ once: true },
		);
	}
};
