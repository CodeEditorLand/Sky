/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/RegisterInsetHandlers.ts: registers the five `sky://editor/inset-*` editor inset channels.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/RegisterInsetHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import HandleInsetCreated from "./HandleInsetCreated.js";
import HandleInsetDisposed from "./HandleInsetDisposed.js";
import HandleInsetMessage from "./HandleInsetMessage.js";
import HandleInsetSetHTML from "./HandleInsetSetHTML.js";
import HandleInsetSetOptions from "./HandleInsetSetOptions.js";

// ===== Editor insets, data channels and link presentation =====
//
// Contract:
// - Inset state mirror: handles `sky://editor/inset-created`,
//   `sky://editor/inset-disposed`, `sky://editor/inset-message`,
//   `sky://editor/inset-set-html` and `sky://editor/inset-set-options`,
//   the shared inbound inset channels: no Mountain `MainThreadEditors` arm
//   emits them (the generated MainThread ownership gate refused every
//   editor/tab/inset wire method and the stock renderer owns the flow), so
//   the listeners stay registered for any emitter on those wires. Keeps a
//   per-handle record
//   (`editorId`, `uri`, `line`, `height`, `html`, `options`, `messages`)
//   and fans out `cel:editor:inset-*` DOM events. A
//   `cel:editor:inset-from-webview` DOM event `{ handle, message }` is
//   relayed to Cocoon as `ExtHostEditorInsets$onDidReceiveMessage` with
//   `{ shape: "ExtHostEditorInsets", handle, message }` so the bare and
//   canonical reverse routes both resolve the inset callback.
// - Inset paint: when `__CEL_SERVICES__.WebviewService` (alias `Webview`)
//   and a matching code editor are exposed, the record is painted as a
//   real editor view zone (`changeViewZones` -> `addZone` with
//   `afterLineNumber = line`, `afterColumn = 1`, `heightInLines = height`
//   and `zIndex = 10`) hosting an `IWebviewElement` from
//   `createWebviewElement`; `setHtml`, `contentOptions` and `postMessage`
//   are applied to it, its `onMessage` is relayed to
//   `ExtHostEditorInsets$onDidReceiveMessage`, and dispose/close removes
//   the zone and disposes the webview. A `cel:services-ready` pass repaints
//   records created before the services or editor were available.
// - When an inset's host editor is closed (`Editor.onDidCloseEditor` or
//   `EditorGroups.onDidCloseEditor`, when exposed), the bridge sends
//   `ExtHostEditorInsets$onDidDispose` for every inset bound to that
//   editor's URI/editor id, matching vanilla `MainThreadEditorInsets`'s
//   remove() path; the ext host then calls `$disposeEditorInset` back.
// - Data channels: when `__CEL_SERVICES__.DataChannelService` (alias
//   `DataChannel`) is exposed, `onDidSendData` is relayed to Cocoon as
//   `ExtHostDataChannels$onDidReceiveData({ channelId, data })`; a
//   `cel:data-channel:send` DOM event with `{ channelId, data }` is relayed
//   the same way.
// - Link presentation: when `__CEL_SERVICES__.LinkPresentationService`
//   (alias `LinkPresentation`) is exposed, its current
//   `linkPresentationRules` are sent as
//   `ExtHostDataChannels$acceptLinkPresentationRules({ rules: [{ id,
//   source, flags, kind }] })` on install and whenever
//   `onDidChangeLinkPresentationRules` fires.
//
// Limits:
// - Paint is best-effort: without an exposed `IWebviewService`, without a
//   matching live code editor (by editor id or URI), or without a DOM
//   `document`, the record stays a state/DOM-event mirror and no iframe is
//   shown. The editor lookup uses the id before the first comma and full
//   URI equality (URI-only fallback when the id differs).
// - The extension id is passed as the serialized `{ value, _lower }`
//   object; the inset options are revived from the ext-host
//   `enableScripts`/`enableForms`/`enableCommandUris`/`localResourceRoots`/
//   `portMapping` shape into `WebviewContentOptions`.
// - Link-presentation watchers/providers are not painted by a Sky UI;
//   only the provider rules are published and the services stay exposed
//   for a future consumer.
// - A service that is not exposed at install is retried once on the next
//   `cel:services-ready` event; a missing DOM `window` disables the
//   listeners but not the Cocoon relays.
//
// State machine: InsetCreated -> HTML/OptionsUpdated -> MessageRelayed ->
// Disposed; DataChannelIdle -> DataSent -> ExtHostNotified;
// LinkRulesLoaded -> RulesPublished.

export default async (Runtime: EditorOperationsRuntime): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(SkyEvent.EditorInsetCreated, (Payload: any) =>
		HandleInsetCreated(Runtime, Payload),
	);

	await Register(SkyEvent.EditorInsetDisposed, (Payload: any) =>
		HandleInsetDisposed(Runtime, Payload),
	);

	await Register(SkyEvent.EditorInsetMessage, (Payload: any) =>
		HandleInsetMessage(Runtime, Payload),
	);

	await Register(SkyEvent.EditorInsetSetHTML, (Payload: any) =>
		HandleInsetSetHTML(Runtime, Payload),
	);

	await Register(SkyEvent.EditorInsetSetOptions, (Payload: any) =>
		HandleInsetSetOptions(Runtime, Payload),
	);
};
