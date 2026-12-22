import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSimpleRelays.ts: one-line DOM relays for the long tail of Mountain → Sky channels
 *
 * @module Sky/Bridge/InstallSimpleRelays
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers every channel in `Relays` and awaits each `Register` call.
 * - `MUST` re-dispatch each payload as a `cel:*` DOM `CustomEvent`; lifecycle phase changes are normalised to `{ phase: <number> }`.
 * - `NotificationShow` also calls `__CEL_SERVICES__.Notification.notify` with a numeric severity; `LanguagesSetDocumentLanguage` calls `Monaco.editor.setModelLanguage`; `LanguageConfigure` calls `Monaco.languages.setLanguageConfiguration`.
 * - `TreeViewReveal` only relays `cel:tree-view:reveal`; `Bridge.ts` owns the `sky://tree-view/reveal` registration and opens the view, and `InstallTreeView` reveals the item from the DOM event.
 * - `NotificationProgressBegin`, `NotificationProgressUpdate` and `NotificationProgressEnd` are intentionally absent: `InstallProgressTerminalWorkSpace` owns those channels and routes them into the workbench progress handlers.
 * - `StatusBarSetMessage` is intentionally absent: `InstallStatusbar` owns it so the message renders through the workbench status bar and its auto-hide timer.
 * - `QuickPickShow` and `InputBoxShow` are intentionally absent: `InstallUIRequests` owns those channels so the workbench `QuickInput` service opens and `ResolveUIRequest` answers Mountain.
 * - `MUST NOT` throw when `__CEL_SERVICES__`, `monaco` or a workbench service is missing (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - Does not handle notification actions or progress cancellation.
 * - Does not guarantee that a DOM listener exists for any `cel:*` event.
 *
 * Because: each channel is a thin relay with no routing logic; splitting them into separate modules would multiply trivial files.
 */
import { Relay, SimpleRelay, type Handler } from "./Relay.js";

/** Normalise the phase payload (number, `{ phase }` or `{ Phase }`) and relay it. */
const PhaseRelay: Handler = (Payload: any): void => {

	Relay("cel:lifecycle:phaseChanged", {
		phase:
			typeof Payload === "number"
				? Payload
				: typeof Payload?.phase === "number"
					? Payload.phase
					: typeof Payload?.Phase === "number"
						? Payload.Phase
						: 0,
	});
};

/**
 * Map a Cocoon-side severity string to VS Code's `Severity` enum value
 * (`Ignore=0`, `Info=1`, `Warning=2`, `Error=3`). `INotificationService`'s
 * `notify(notification)` reads the `severity` field as a number; passing a
 * string makes the workbench fall back to `Info` and drops the
 * `error`/`warning` styling for `showErrorMessage` calls.
 */
const SeverityFromString = (Raw: unknown): number => {

	if (typeof Raw === "number") return Raw;

	const DecodedText = String(Raw ?? "").toLowerCase();

	if (DecodedText === "error") return 3;

	if (DecodedText === "warning" || DecodedText === "warn") return 2;

	return 1;
};

/** Relay a notification and drive the live workbench toast when possible. */
const NotificationShowHandler: Handler = (Payload: any): void => {

	Relay("cel:notification:show", Payload);

	// Drive the live workbench toast directly so extensions that call
	// `vscode.window.showInformationMessage(...)` without action buttons
	// actually surface a notification - the prior CustomEvent-only relay
	// reached no UI surface in production.
	try {
		const Svc = (globalThis as any).__CEL_SERVICES__?.Notification;

		if (!Svc) return;

		const Severity = SeverityFromString(
			Payload?.severity ?? Payload?.Severity,
		);

		const Message = String(
			Payload?.message ?? Payload?.Message ?? Payload?.text ?? "",
		);

		if (!Message) return;

		Svc.notify?.({
			message: Message,
			severity: Severity,
			silent: Payload?.silent === true,
			source: Payload?.source ?? Payload?.extension ?? undefined,
			sticky: Payload?.sticky === true,
		});
	} catch {
		/* swallow - notification service may not be live yet */
	}
};

/** Channel-to-handler table for the simple relays. */
const Relays: Array<readonly [string, Handler]> = [
	[SkyEvent.NotificationShow, NotificationShowHandler],

	[SkyEvent.DialogOpen, SimpleRelay("cel:dialog:open")],

	[SkyEvent.DialogSave, SimpleRelay("cel:dialog:save")],

	[SkyEvent.LifecycleWillShutdown, SimpleRelay("cel:lifecycle:willShutdown")],

	[SkyEvent.LifecyclePhaseChanged, PhaseRelay],

	// `sky://languages/setDocumentLanguage` - Cocoon called
	// `vscode.languages.setTextDocumentLanguage(doc, lang)`. Relay as a
	// CustomEvent for any subscriber AND swap the live Monaco model's
	// language directly so highlighting / tokenisation switch in place
	// without re-opening the file.
	[
		SkyEvent.LanguagesSetDocumentLanguage,

		(Payload: any): void => {

			Relay("cel:languages:setDocumentLanguage", Payload);

			try {
				const Services = (globalThis as any).__CEL_SERVICES__;

				const Monaco =
					(globalThis as any).monaco ?? (window as any).monaco;

				const URI = String(Payload?.uri ?? "");

				const Language = String(
					Payload?.languageId ?? Payload?.language ?? "",
				);

				if (!URI || !Language) return;

				const ParsedURI =
					Services?.URI && typeof Services.URI.parse === "function"
						? Services.URI.parse(URI)

						: null;

				const Model = (() => {
					try {
						if (
							ParsedURI &&
							typeof Services?.Models?.getModel === "function"
						)

							return Services.Models.getModel(ParsedURI);

						if (Monaco?.editor?.getModel && ParsedURI)

							return Monaco.editor.getModel(ParsedURI);
					} catch {}

					return null;
				})();

				if (Model && Monaco?.editor?.setModelLanguage) {
					Monaco.editor.setModelLanguage(Model, Language);
				}
			} catch {
				/* swallow - Monaco / model may not be ready */
			}
		},
	],

	// `sky://tree-view/reveal` - extension called `treeView.reveal(element)`.
	// Opens and focuses the specified tree view panel in the workbench.
	[
		SkyEvent.TreeViewReveal,

		(Payload: any): void => {

			if (!Payload?.viewId) return;

			Relay("cel:tree-view:reveal", Payload);
		},
	],

	// `sky://language/configure` - Cocoon called `vscode.languages.setLanguageConfiguration`.
	// Relay as DOM event AND directly call Monaco's API so bracket-matching,
	// auto-indent, and comment-toggling work for the configured language.
	[
		SkyEvent.LanguageConfigure,

		(Payload: any): void => {

			Relay("cel:language:configure", Payload);

			try {
				const MonacoGlobal =
					(globalThis as any).monaco ?? (window as any).monaco;

				const LanguageID: string =
					Payload?.language ?? Payload?.languageId ?? "";

				const Config = Payload?.configuration ?? Payload;

				if (MonacoGlobal?.languages && LanguageID && Config) {
					MonacoGlobal.languages.setLanguageConfiguration(
						LanguageID,

						Config,
					);
				}
			} catch {
				/* Monaco may not be available yet */
			}
		},
	],
];

/**
 * Register every simple relay channel.
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	for (const [Channel, Handle] of Relays) {
		await Register(Channel, Handle);
	}
};
