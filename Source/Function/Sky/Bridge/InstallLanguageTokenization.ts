/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallLanguageTokenization.ts: forwards Mountain's language tokenization queries to the upstream workbench `MainThreadLanguages` implementation.
 *
 * @module Bridge/InstallLanguageTokenization
 *
 * ## Contract
 *
 * - `InstallLanguageTokenization({ Register, ResolveUIRequest }) -> Promise<void>`:
 *   registers `sky://language/computeFullSyntaxHighlighting` and
 *   `sky://language/tokensAtPosition`. Mountain's `GenericRequest` language
 *   routes await `{ RequestIdentifier, Payload }` through
 *   `SendUserInterfaceRequest`; each handler resolves that request exactly
 *   once through `ResolveUIRequest`.
 * - The handlers call the upstream `MainThreadLanguages` delegate exposed by
 *   Rest's `CELExposeAccessor` as `__CEL_SERVICES__.MainThreadLanguages`:
 *   `$computeFullSyntaxHighlighting(source, languageId)` returns
 *   `{ tokens: [{ length, foreground, fontStyle }], colorMap }` and
 *   `$tokensAtPosition(resource, position)` returns `{ type, range }` or
 *   `undefined` (resolved as `null`, which the ext host treats as no result).
 *   The awaited result is forwarded verbatim; no tokenizer is implemented
 *   here.
 * - `MUST` answer every request carrying a `RequestIdentifier`, including a
 *   missing accessor or a thrown upstream call: it resolves
 *   `{ Error: <message> }`, which Mountain's language routes turn into a
 *   `-32000` error frame instead of leaving the request pending (mechanism:
 *   `try`/`catch` + `ResolveUIRequest`).
 * - `MUST` keep the upstream result shapes unchanged (mechanism: pass-through
 *   of the awaited delegate result).
 * - This installer registers no Monaco provider and implements no tokenizer:
 *   it only answers Mountain's `MainThreadLanguages` round-trips by
 *   delegating to the stock `MainThreadLanguages` delegate. The generated
 *   ownership contract marks `$computeFullSyntaxHighlighting` and
 *   `$tokensAtPosition` as `StockRenderer` with `MountainForward=false`, so
 *   under native RPC with an ext-host renderer sink Cocoon raw-relays them to
 *   the stock `MainThreadLanguages` and never forwards them to Mountain. The
 *   handlers remain installed for the explicit fallback path where no
 *   renderer relay sink is attached (Cocoon's `CreateRelay` keeps Mountain
 *   forwarding for an `AwaitRenderer` row in that case), so an awaited
 *   fallback request never hangs. They do not duplicate provider
 *   registration.
 *
 * ## Limits
 *
 * - Depends on Rest's `CELExposeAccessor` exposing `MainThreadLanguages`;
 *   without it each request answers `{ Error: ... }` and the extension call
 *   rejects with the explicit unavailable message.
 * - Does not tokenize, merge or post-process tokens; color conversion and
 *   grammar selection stay inside the upstream workbench implementation.
 * - `MainThreadLanguages` `$computeFullSyntaxHighlighting` and
 *   `$tokensAtPosition` are `StockRenderer` rows today: the stock renderer
 *   owns them and Mountain forwarding does not run while a renderer relay
 *   sink is attached. This installer is the non-native/fallback round-trip
 *   only.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

/** Resolve one pending Mountain UI request (`ResolveUIRequest` Tauri command). */
type ResolveUIRequest = (RequestID: string, Result: unknown) => unknown;

/** Wire sentinel Mountain turns into a `-32000` error frame. */
const ErrorReply = (Failure: unknown): { Error: string } => ({
	Error: Failure instanceof Error ? Failure.message : String(Failure),
});

/** Reads the request identifier from Mountain's `{ RequestIdentifier, Payload }` envelope. */
const RequestIdentifierOf = (RawPayload: any): string =>
	typeof RawPayload?.RequestIdentifier === "string"
		? RawPayload.RequestIdentifier
		: "";

/** Register both language tokenization round-trip listeners. */
export default async ({
	Register,
	ResolveUIRequest,
}: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	ResolveUIRequest: ResolveUIRequest;
}): Promise<void> => {
	/** Live upstream delegate; `null` until the workbench services exist. */
	const DelegateOf = (): any =>
		ReadCelServiceValue<any>(CelServiceKey.MainThreadLanguages);

	await Register(
		SkyEvent.LanguageComputeFullSyntaxHighlighting,

		(RawPayload: any) => {
			const RequestIdentifier = RequestIdentifierOf(RawPayload);

			if (!RequestIdentifier) return;

			const Payload = RawPayload?.Payload ?? {};

			const Source =
				typeof Payload.source === "string" ? Payload.source : "";

			const LanguageID =
				typeof Payload.languageId === "string"
					? Payload.languageId
					: "";

			void (async () => {
				try {
					const Delegate = DelegateOf();

					if (
						!Delegate ||
						typeof Delegate.$computeFullSyntaxHighlighting !==
							"function"
					) {
						throw new Error(
							"upstream MainThreadLanguages accessor is not exposed on __CEL_SERVICES__",
						);
					}

					await ResolveUIRequest(
						RequestIdentifier,

						await Delegate.$computeFullSyntaxHighlighting(
							Source,

							LanguageID,
						),
					);
				} catch (Failure) {
					await ResolveUIRequest(
						RequestIdentifier,

						ErrorReply(Failure),
					);
				}
			})();
		},
	);

	await Register(
		SkyEvent.LanguageTokensAtPosition,

		(RawPayload: any) => {
			const RequestIdentifier = RequestIdentifierOf(RawPayload);

			if (!RequestIdentifier) return;

			const Payload = RawPayload?.Payload ?? {};

			const Resource = Payload.resource ?? Payload.uri;

			const Position = Payload.position;

			void (async () => {
				try {
					const Delegate = DelegateOf();

					if (
						!Delegate ||
						typeof Delegate.$tokensAtPosition !== "function"
					) {
						throw new Error(
							"upstream MainThreadLanguages accessor is not exposed on __CEL_SERVICES__",
						);
					}

					if (
						Resource === undefined ||
						Resource === null ||
						Position === undefined ||
						Position === null
					) {
						throw new Error("missing resource or position");
					}

					const Result = await Delegate.$tokensAtPosition(
						Resource,

						Position,
					);

					await ResolveUIRequest(
						RequestIdentifier,

						Result === undefined ? null : Result,
					);
				} catch (Failure) {
					await ResolveUIRequest(
						RequestIdentifier,

						ErrorReply(Failure),
					);
				}
			})();
		},
	);
};
