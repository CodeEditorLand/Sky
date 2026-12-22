/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures.ts: registers Monaco language-feature providers that forward to Mountain IPC.
 *
 * @module Bridge/InstallLanguageFeatures
 *
 * ## Contract
 *
 * - `InstallLanguageFeatures({ GetServices, Invoke }) -> Promise<void>`:
 *   registers wildcard (`{ exclusive: false, language: "*" }`) providers on the
 *   `__CEL_SERVICES__.LanguageFeatures` registries (hover, completion,
 *   definition/type-definition/declaration/implementation, references,
 *   document symbols, code actions, code lenses, document/range/on-type
 *   formatting, rename + prepare rename, inlay hints, folding ranges,
 *   full/range semantic tokens, signature help, selection ranges, linked
 *   editing, document highlights, document links, document colors, inline
 *   values, evaluatable expressions, new symbol names, structural diff and
 *   workspace symbols). When `LanguageFeatures` is absent at install it retries
 *   once on `cel:services-ready`.
 * - Each provider calls `MountainIPCInvoke` with one positional payload
 *   `{ uri, position: { line, character }, requestId, ... }` where `line` and
 *   `character` are zero-based (converted from Monaco's one-based position).
 *   The channel names are `language:provide*` / `language:prepareRename` and
 *   are handled by Mountain's `WindServiceHandlers::LanguageFeatures` bridge.
 * - `MUST` send a unique `requestId` and call `language:cancelRequest` when
 *   the provider token is cancelled; the Mountain handler binds that id around
 *   the provider forward.
 * - `MUST` revive `$mid` URI components in results (definitions, references,
 *   code-action edits, links, rename edits, workspace symbols) through
 *   `__CEL_SERVICES__.URI.revive`/`URI.from`.
 * - `MUST` inflate the extension-host compressed suggest DTO
 *   (`{ a, b, c, ... }` letter keys) for completions and convert color arrays
 *   to `{ red, green, blue, alpha }` objects.
 * - `MUST` preserve extHost's hover shape (including
 *   `canIncreaseVerbosity`/`canDecreaseVerbosity`) and return formatting
 *   results as extHost `{ range, text }` edits.
 * - `MUST NOT` throw when `__CEL_SERVICES__`, a registry or the provider
 *   bridge is missing (mechanism: `try`/`catch` and optional chaining).
 *
 * ## Limits
 *
 * - Does not register call/type hierarchy providers: `ILanguageFeaturesService`
 *   does not expose `CallHierarchyProviderRegistry` or
 *   `TypeHierarchyProviderRegistry`, and neither is in `__CEL_SERVICES__`.
 * - Does not register document drop/paste edit providers or multi-document
 *   highlights: Mountain has no provider method for them.
 * - Semantic-token legends are empty (`getLegend()`), because Mountain does
 *   not expose `ProviderRegistrationDTO.Options`. Completion, signature-help
 *   and on-type trigger characters are conservative defaults rather than the
 *   extension's registered characters (those are not exposed through IPC).
 * - `provideColorPresentations` returns `[]` (Mountain has no color
 *   presentation provider method).
 * - Code-action/code-lens/inlay-hint/link/signature-help `dispose` callbacks
 *   are no-ops (results are plain JSON with no server-side cache handle).
 */

/** Register the wildcard language-feature providers when the service is present. */
export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { GetServices, Invoke } = Dependencies;

	const Selector = { exclusive: false, language: "*" };

	let RequestSequence = 0;

	/** A unique request id for `language:cancelRequest`. */
	const NextRequestId = (): string => {
		RequestSequence += 1;

		return `sky-language-${Date.now().toString(36)}-${RequestSequence.toString(36)}`;
	};

	/** Invoke one language-feature channel with cancellation wiring. */
	const InvokeFeature = async (
		Method: string,
		Payload: Record<string, unknown>,
		Token: unknown,
	): Promise<any> => {
		const TokenAny = Token as any;

		if (TokenAny?.isCancellationRequested) return null;

		const RequestId = NextRequestId();

		let Subscription: any = null;

		const OnCancel = (): void => {
			void Invoke("MountainIPCInvoke", {
				method: "language:cancelRequest",
				params: [{ requestId: RequestId }],
			}).catch(() => {});
		};

		try {
			if (typeof TokenAny?.onCancellationRequested === "function") {
				try {
					Subscription = TokenAny.onCancellationRequested(OnCancel);
				} catch {
					/* token shape differs - cancellation is best effort */
				}
			}

			const Response = await Invoke("MountainIPCInvoke", {
				method: Method,
				params: [{ ...Payload, requestId: RequestId }],
			});

			if (TokenAny?.isCancellationRequested) return null;

			return Response ?? null;
		} catch {
			return null;
		} finally {
			try {
				Subscription?.dispose?.();
			} catch {
				/* listener may already be disposed */
			}
		}
	};

	/** The model's URI string, or `""` when absent. */
	const ModelUri = (Model: any): string => {
		const URI = Model?.uri;

		if (!URI) return "";

		try {
			if (typeof URI.toString === "function") return URI.toString();
		} catch {
			/* fall through to String */
		}

		return String(URI);
	};

	/** Convert Monaco's one-based position to the zero-based wire position. */
	const Position0 = (Position: any): { line: number; character: number } => ({
		line: Math.max(0, (Position?.lineNumber ?? 1) - 1),

		character: Math.max(0, (Position?.column ?? 1) - 1),
	});

	/** Copy a Monaco range into a plain IRange object. */
	const RangeOf = (Range: any): Record<string, number> | null => {
		if (!Range) return null;

		return {
			endColumn: Range.endColumn ?? 1,

			endLineNumber: Range.endLineNumber ?? 1,

			startColumn: Range.startColumn ?? 1,

			startLineNumber: Range.startLineNumber ?? 1,
		};
	};

	/** Preserve a selection shape, or normalize a plain range. */
	const RangeOrSelectionOf = (Value: any): Record<string, number> | null => {
		if (!Value) return null;

		if (typeof Value.selectionStartLineNumber === "number") {
			return {
				positionColumn: Value.positionColumn ?? 1,

				positionLineNumber: Value.positionLineNumber ?? 1,

				selectionStartColumn: Value.selectionStartColumn ?? 1,

				selectionStartLineNumber: Value.selectionStartLineNumber,
			};
		}

		return RangeOf(Value);
	};

	/** Copy the formatting options the extension host understands. */
	const OptionsOf = (Options: any): Record<string, unknown> => {
		const Result: Record<string, unknown> = {
			insertSpaces:
				typeof Options?.insertSpaces === "boolean"
					? Options.insertSpaces
					: true,

			tabSize:
				typeof Options?.tabSize === "number" ? Options.tabSize : 4,
		};

		for (const Key of [
			"insertFinalNewline",
			"trimFinalNewlines",
			"trimTrailingWhitespace",
		]) {
			if (typeof Options?.[Key] === "boolean") Result[Key] = Options[Key];
		}

		return Result;
	};

	/** Revive `$mid` URI components anywhere in a result tree. */
	const ReviveUris = (Value: any): any => {
		const URI = (GetServices() as any)?.URI;

		const ReviveOne = (Candidate: any): any => {
			try {
				if (typeof URI?.revive === "function") return URI.revive(Candidate);

				if (typeof URI?.from === "function") return URI.from(Candidate);

				if (
					typeof URI?.parse === "function" &&
					typeof Candidate?.external === "string"
				) {
					return URI.parse(Candidate.external);
				}
			} catch {
				/* keep the raw value when revival fails */
			}

			return Candidate;
		};

		const LooksLikeUri = (Candidate: any): boolean =>
			Candidate !== null &&
			typeof Candidate === "object" &&
			!Array.isArray(Candidate) &&
			(Candidate.$mid === 1 ||
				(typeof Candidate.scheme === "string" &&
					typeof Candidate.path === "string"));

		const UriKeys = new Set([
			"documentUri",
			"modifiedUri",
			"originalUri",
			"resource",
			"target",
			"targetUri",
			"uri",
		]);

		const Walk = (Input: any, Field?: string): any => {
			if (Array.isArray(Input)) return Input.map((Each) => Walk(Each));

			if (
				typeof Input === "string" &&
				Field !== undefined &&
				UriKeys.has(Field) &&
				typeof URI?.parse === "function"
			) {
				try {
					return URI.parse(Input);
				} catch {
					return Input;
				}
			}

			if (Input !== null && typeof Input === "object") {
				if (LooksLikeUri(Input)) return ReviveOne(Input);

				const Output: Record<string, unknown> = {};

				for (const Key of Object.keys(Input)) {
					Output[Key] = Walk(Input[Key], Key);
				}

				return Output;
			}

			return Input;
		};

		return Walk(Value);
	};

	/** Convert the extension-host color array or object to Monaco's shape. */
	const NormalizeColor = (Color: any): Record<string, number> => {
		if (Array.isArray(Color)) {
			return {
				alpha: Number(Color[3] ?? 1),

				blue: Number(Color[2] ?? 0),

				green: Number(Color[1] ?? 0),

				red: Number(Color[0] ?? 0),
			};
		}

		if (Color !== null && typeof Color === "object") {
			return {
				alpha: Number(Color.alpha ?? 1),

				blue: Number(Color.blue ?? 0),

				green: Number(Color.green ?? 0),

				red: Number(Color.red ?? 0),
			};
		}

		return { alpha: 1, blue: 0, green: 0, red: 0 };
	};

	/** Inflate one compressed `ISuggestDataDto` entry or pass a DTO item through. */
	const InflateCompletionItem = (Item: any, DefaultRange: any): any => {
		if (Item === null || typeof Item !== "object") return null;

		const Compressed =
			!("label" in Item) && ("a" in Item || "b" in Item || "h" in Item);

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
				additionalTextEdits: Item.l,

				command: Command,

				commitCharacters:
					typeof Item.k === "string"
						? Array.from(Item.k)
						: Item.k,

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

		return Output;
	};

	/** Normalize a completion reply into a Monaco `CompletionList`. */
	const NormalizeCompletions = (Response: any): any => {
		if (!Response) return { incomplete: false, suggestions: [] };

		if (Array.isArray(Response)) {
			return {
				incomplete: false,

				suggestions: Response.map((Item: any) =>
					InflateCompletionItem(Item, undefined),
				).filter(Boolean),
			};
		}

		const RawItems = Array.isArray(Response.suggestions)
			? Response.suggestions
			: Array.isArray(Response.b)
				? Response.b
				: Array.isArray(Response.items)
					? Response.items
					: [];

		const DefaultRange =
			Response.a ?? Response.defaultRanges ?? Response.range;

		const Incomplete =
			Response.incomplete === true ||
			Response.isIncomplete === true ||
			Response.c === true;

		return {
			incomplete: Incomplete,

			suggestions: RawItems.map((Item: any) =>
				InflateCompletionItem(Item, DefaultRange),
			).filter(Boolean),
		};
	};

	/** Convert a numeric array or typed array into `Uint32Array`. */
	const Uint32ArrayFrom = (Data: any): Uint32Array => {
		if (Data instanceof Uint32Array) return Data;

		if (Array.isArray(Data)) {
			return Uint32Array.from(Data, (Value: any) => Number(Value) >>> 0);
		}

		if (
			Data !== null &&
			typeof Data === "object" &&
			typeof Data.length === "number"
		) {
			return Uint32Array.from(
				Data as ArrayLike<number>,
				(Value: any) => Number(Value) >>> 0,
			);
		}

		return new Uint32Array(0);
	};

	/** Normalize full/delta semantic-token replies into Monaco results. */
	const NormalizeSemanticTokens = (Response: any): any => {
		if (!Response) return null;

		if (Response.type === "delta" && Array.isArray(Response.deltas)) {
			return {
				edits: Response.deltas.map((Delta: any) => ({
					data: Delta.data ? Uint32ArrayFrom(Delta.data) : undefined,

					deleteCount: Number(Delta.deleteCount ?? 0),

					start: Number(Delta.start ?? 0),
				})),

				resultId:
					Response.id !== undefined
						? String(Response.id)
						: Response.resultId,
			};
		}

		const Data = Response.data ?? Response.resultData;

		if (Data === undefined) return null;

		return {
			data: Uint32ArrayFrom(Data),

			resultId:
				Response.id !== undefined
					? String(Response.id)
					: Response.resultId,
		};
	};

	/** Read an array result, accepting a wrapper object with one array key. */
	const ArrayOf = (Response: any, Key?: string): any[] => {
		if (Array.isArray(Response)) return Response;

		if (Key && Array.isArray(Response?.[Key])) return Response[Key];

		return [];
	};

	/** The list of wildcard providers registered against `LanguageFeatures`. */
	const Providers: Array<[string, any]> = [
		[
			"hoverProvider",
			{
				provideHover: async (Model: any, Position: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideHover",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					if (!Response) return null;

					const Contents = ArrayOf(Response, "contents");

					if (Contents.length === 0) return null;

					// Preserve extHost's optional verbosity fields alongside
					// the contents and range.
					return { ...Response, contents: Contents };
				},
			},
		],

		[
			"completionProvider",
			{
				triggerCharacters: [
					".",
					"/",
					"\"",
					"'",
					"@",
					"#",
					"<",
					":",
				],

				provideCompletionItems: async (
					Model: any,
					Position: any,
					Context: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return { incomplete: false, suggestions: [] };

					const Response = await InvokeFeature(
						"language:provideCompletions",
						{
							context: {
								triggerCharacter: Context?.triggerCharacter,

								triggerKind: Context?.triggerKind ?? 0,
							},

							position: Position0(Position),

							token: null,

							uri: URI,
						},
						Token,
					);

					return NormalizeCompletions(Response);
				},
			},
		],

		[
			"definitionProvider",
			{
				provideDefinition: async (Model: any, Position: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideDefinition",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],

		[
			"typeDefinitionProvider",
			{
				provideTypeDefinition: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideTypeDefinition",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],

		[
			"declarationProvider",
			{
				provideDeclaration: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideDeclaration",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],

		[
			"implementationProvider",
			{
				provideImplementation: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideImplementation",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],

		[
			"referenceProvider",
			{
				provideReferences: async (
					Model: any,
					Position: any,
					Context: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideReferences",
						{
							context: {
								includeDeclaration:
									Context?.includeDeclaration !== false,
							},

							position: Position0(Position),

							uri: URI,
						},
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],

		[
			"documentSymbolProvider",
			{
				provideDocumentSymbols: async (Model: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideDocumentSymbols",
						{ uri: URI },
						Token,
					);

					return ArrayOf(Response, "symbols");
				},
			},
		],

		[
			"codeActionProvider",
			{
				provideCodeActions: async (
					Model: any,
					RangeOrSelection: any,
					Context: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return undefined;

					const Only =
						typeof Context?.only === "string"
							? Context.only
							: Context?.only?.value;

					const Response = await InvokeFeature(
						"language:provideCodeActions",
						{
							context: { only: Only, trigger: Context?.trigger },

							range: RangeOrSelectionOf(RangeOrSelection),

							uri: URI,
						},
						Token,
					);

					const Actions = ArrayOf(Response, "actions");

					if (!Response || Actions.length === 0) {
						return { actions: [], dispose: () => {} };
					}

					return {
						actions: ReviveUris(Actions),

						dispose: () => {},
					};
				},
			},
		],

		[
			"codeLensProvider",
			{
				provideCodeLenses: async (Model: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideCodeLenses",
						{ uri: URI },
						Token,
					);

					const Lenses = ArrayOf(Response, "lenses");

					if (!Response) return undefined;

					return { dispose: () => {}, lenses: Lenses };
				},
			},
		],

		[
			"documentFormattingEditProvider",
			{
				provideDocumentFormattingEdits: async (
					Model: any,
					Options: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideDocumentFormattingEdits",
						{ options: OptionsOf(Options), uri: URI },
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"documentRangeFormattingEditProvider",
			{
				provideDocumentRangeFormattingEdits: async (
					Model: any,
					Range: any,
					Options: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideDocumentRangeFormattingEdits",
						{
							options: OptionsOf(Options),

							range: RangeOf(Range),

							uri: URI,
						},
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"onTypeFormattingEditProvider",
			{
				autoFormatTriggerCharacters: [";", "\n", "}", ")", "]"],

				provideOnTypeFormattingEdits: async (
					Model: any,
					Position: any,
					Character: any,
					Options: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideOnTypeFormattingEdits",
						{
							character: Character,

							options: OptionsOf(Options),

							position: Position0(Position),

							uri: URI,
						},
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"renameProvider",
			{
				provideRenameEdits: async (
					Model: any,
					Position: any,
					NewName: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideRenameEdits",
						{
							newName: NewName,

							position: Position0(Position),

							uri: URI,
						},
						Token,
					);

					return ReviveUris(Response) ?? null;
				},

				resolveRenameLocation: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:prepareRename",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return Response ?? null;
				},
			},
		],

		[
			"inlayHintsProvider",
			{
				provideInlayHints: async (
					Model: any,
					Range: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideInlayHints",
						{ range: RangeOf(Range), uri: URI },
						Token,
					);

					if (!Response) return undefined;

					return {
						dispose: () => {},

						hints: ReviveUris(ArrayOf(Response, "hints")),
					};
				},
			},
		],

		[
			"foldingRangeProvider",
			{
				provideFoldingRanges: async (Model: any, _Context: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideFoldingRanges",
						{ uri: URI },
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"documentSemanticTokensProvider",
			{
				getLegend: () => ({ tokenModifiers: [], tokenTypes: [] }),

				provideDocumentSemanticTokens: async (
					Model: any,
					_LastResultId: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideSemanticTokens",
						{ uri: URI },
						Token,
					);

					return NormalizeSemanticTokens(Response);
				},

				releaseDocumentSemanticTokens: () => {},
			},
		],

		[
			"documentRangeSemanticTokensProvider",
			{
				getLegend: () => ({ tokenModifiers: [], tokenTypes: [] }),

				provideDocumentRangeSemanticTokens: async (
					Model: any,
					Range: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideDocumentRangeSemanticTokens",
						{ range: RangeOf(Range), uri: URI },
						Token,
					);

					return NormalizeSemanticTokens(Response);
				},
			},
		],

		[
			"signatureHelpProvider",
			{
				signatureHelpRetriggerCharacters: [","],

				signatureHelpTriggerCharacters: ["(", ",", "<"],

				provideSignatureHelp: async (
					Model: any,
					Position: any,
					Token: any,
					Context: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideSignatureHelp",
						{
							context: Context ?? {},

							position: Position0(Position),

							uri: URI,
						},
						Token,
					);

					if (!Response) return undefined;

					return { dispose: () => {}, value: Response };
				},
			},
		],

		[
			"selectionRangeProvider",
			{
				provideSelectionRanges: async (
					Model: any,
					Positions: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideSelectionRanges",
						{
							positions: (Positions ?? []).map(Position0),

							uri: URI,
						},
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"linkedEditingRangeProvider",
			{
				provideLinkedEditingRanges: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideLinkedEditingRanges",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					if (!Response) return null;

					let WordPattern: RegExp | undefined;

					const Pattern = Response.wordPattern;

					if (Pattern && typeof Pattern.pattern === "string") {
						try {
							WordPattern = new RegExp(
								Pattern.pattern,
								Pattern.flags ?? "",
							);
						} catch {
							/* malformed pattern - leave undefined */
						}
					}

					return {
						ranges: ArrayOf(Response, "ranges"),

						wordPattern: WordPattern,
					};
				},
			},
		],

		[
			"documentHighlightProvider",
			{
				provideDocumentHighlights: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideDocumentHighlights",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"linkProvider",
			{
				provideLinks: async (Model: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideDocumentLinks",
						{ uri: URI },
						Token,
					);

					if (!Response) return undefined;

					return {
						dispose: () => {},

						links: ReviveUris(ArrayOf(Response, "links")),
					};
				},
			},
		],

		[
			"colorProvider",
			{
				provideColorPresentations: async () => [],

				provideDocumentColors: async (Model: any, Token: any) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideDocumentColors",
						{ uri: URI },
						Token,
					);

					return ArrayOf(Response).map((Entry: any) => ({
						color: NormalizeColor(Entry?.color),

						range: Entry?.range,
					}));
				},
			},
		],

		[
			"inlineValuesProvider",
			{
				provideInlineValues: async (
					Model: any,
					ViewPort: any,
					Context: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideInlineValues",
						{
							context: Context ?? {},

							range: RangeOf(ViewPort),

							uri: URI,
						},
						Token,
					);

					return ArrayOf(Response);
				},
			},
		],

		[
			"evaluatableExpressionProvider",
			{
				provideEvaluatableExpression: async (
					Model: any,
					Position: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideEvaluatableExpression",
						{ position: Position0(Position), uri: URI },
						Token,
					);

					return Response ?? null;
				},
			},
		],

		[
			"newSymbolNamesProvider",
			{
				provideNewSymbolNames: async (
					Model: any,
					Range: any,
					TriggerKind: any,
					Token: any,
				) => {
					const URI = ModelUri(Model);

					if (!URI) return [];

					const Response = await InvokeFeature(
						"language:provideNewSymbolNames",
						{
							range: RangeOf(Range),

							triggerKind: TriggerKind,

							uri: URI,
						},
						Token,
					);

					return ArrayOf(Response);
				},

				supportsAutomaticNewSymbolNamesTriggerKind: false,
			},
		],

		[
			"structuralDiffProvider",
			{
				provideStructuralDiff: async (
					OriginalModel: any,
					ModifiedModel: any,
					Context: any,
					Token: any,
				) => {
					const OriginalURI = ModelUri(OriginalModel);

					const ModifiedURI = ModelUri(ModifiedModel);

					if (!OriginalURI || !ModifiedURI) return null;

					const Response = await InvokeFeature(
						"language:provideStructuralDiff",
						{
							context: Context ?? {},

							modifiedUri: ModifiedURI,

							modifiedVersion: ModifiedModel?.getVersionId?.(),

							originalUri: OriginalURI,

							originalVersion: OriginalModel?.getVersionId?.(),
						},
						Token,
					);

					return ReviveUris(Response) ?? null;
				},
			},
		],
	];

	/** Workspace symbols live on a separate workbench registry, not ILanguageFeaturesService. */
	const WorkspaceSymbolProvider = {
		provideWorkspaceSymbols: async (Query: any, Token: any) => {
			const Response = await InvokeFeature(
				"language:provideWorkspaceSymbols",
				{ query: typeof Query === "string" ? Query : Query?.query ?? "" },
				Token,
			);

			return ReviveUris(ArrayOf(Response, "symbols"));
		},
	};

	/** Register every provider whose registry is exposed. */
	const TryRegisterAll = (): boolean => {
		const Services = (GetServices() as any) ?? {};

		const LanguageFeatures = Services.LanguageFeatures;

		if (!LanguageFeatures) return false;

		let Registered = 0;

		const Register = (Registry: any, Provider: any): void => {
			if (!Registry || typeof Registry.register !== "function") return;

			try {
				Registry.register(Selector, Provider);

				Registered += 1;
			} catch {
				/* registration may throw if the service is torn down */
			}
		};

		for (const [Key, Provider] of Providers) {
			Register(LanguageFeatures[Key], Provider);
		}

		Register(Services.WorkspaceSymbolProviderRegistry, WorkspaceSymbolProvider);

		return Registered > 0;
	};

	if (!TryRegisterAll() && typeof window !== "undefined") {
		window.addEventListener(
			"cel:services-ready",

			() => {
				TryRegisterAll();
			},

			{ once: true },
		);
	}
};
