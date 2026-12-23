/**
 * # Sky/Test/Wave15Bridge.test.ts: static wiring gate for wave-15 depth
 *
 * @module Test/Wave15Bridge
 *
 * ## Contract
 *
 * - Notebook kernels: `MainThreadNotebooks` emits the four
 *   `sky://notebook/kernel-registered|updated|removed|affinity` channels and
 *   `InstallNotebooks` mirrors each kernel, registers it through
 *   `INotebookKernelService.registerKernel`, forwards selection to
 *   `ExtHostNotebookKernels$acceptNotebookAssociation`, and executes/cancels
 *   through `ExtHostNotebookKernels$executeCells`/`$cancelCells`.
 * - Notebook cell edits: `InstallNotebooks` binds workbench notebook models
 *   (`BindNotebookModels`, `NotebookCellsChangeKind`) and forwards
 *   `ExtHostNotebookDocuments$acceptModelChanged` with converted raw events;
 *   Cocoon's wave-15 `Reverse` override revives kind-1 `ModelChange` cell-output
 *   `valueBytes` into `VSBuffer` while kinds 8/9 stay covered by the wave-13
 *   normalizer.
 * - Commenting ranges: `CommentsProvider::SendProvideCommentingRanges` sends
 *   `ExtHostComments$provideCommentingRanges`; `InstallComments` requests it
 *   with `[controllerHandle, uriComponents]`, caches per controller/document
 *   (`RangesRequested -> Provided -> Cached`), clears the cache on
 *   model-content/`updateCommentingRanges`/snapshot refresh, and handles
 *   notebook-cell comments through `getNotebookComments`.
 * - Dialog options: `WindowUI` emits `sky://dialog/open`/`save` with
 *   `{ nonce, args }`, `UserInterfaceProvider` sends the dialog DTO options to
 *   Sky first, `InstallSimpleRelays` maps `title`/`defaultUri`/`defaultPath`/
 *   `filters`/`filterList`/`properties`/`canSelect*`/labels onto
 *   `IFileDialogService` with the native fallback, renders modal notifications
 *   through `Dialog.prompt`, and generic-request `ShowOpenDialog`/
 *   `ShowSaveDialog` reply `UriComponents` (or `null`).
 * - Init data: `InitData.ResolveLanguage`/`ResolveUriScheme` mirror Mountain's
 *   `EnvironmentProvider` (`VSCODE_NLS_CONFIG`/`VSLANG`/`LC_ALL`/`LANG`,
 *   `ProductUrlProtocol`), `InitializationData` uses both, and the init-data
 *   lifecycle advances `InitDataBuilt -> LanguageResolved -> UriSchemeResolved
 *   -> Delivered`.
 * - Terminal default profile: `ResolveDefaultProfile` resolves the shell,
 *   `SendDefaultProfileAtInit` sends `$acceptDefaultProfile` once the Cocoon
 *   connection is established, `land.default` is answered locally, and
 *   `DefaultProfilePhase` exposes `ShellResolved -> ProfileSelected ->
 *   ChangedNotified`.
 * - `asExternalUri`: `Providers::AsExternalUri::Components` returns the shared
 *   `{ scheme, authority, path, query, fragment, uri }` reply and
 *   `ResolveWithTunnel` rewrites loopback URIs through existing or on-demand
 *   tunnels.
 * - SCM and HostMisc: `UpdateSourceControl`/`RegisterInputBox` refuse unknown
 *   handles with `InvalidArgument`; Linux `nativeHost:showToast` runs
 *   `notify-send --app-name Land`.
 * - Distribution/security: Maintain signs by certificate-store thumbprint
 *   (`signtool /sha1`), notarizes with an App Store Connect API key
 *   (`notarytool --key --key-id --issuer`), and verifies updater `.sig`
 *   minisign key ids before publish; Cocoon's port close calls
 *   `ResetRelayState`; Rest omits the stub `vsda` and prints `vsda\tomitted`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge, Mountain,
 *   Cocoon, Maintain or Rest.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const Notebooks = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallNotebooks.ts",
);

const Comments = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallComments.ts",
);

const SimpleRelays = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallSimpleRelays.ts",
);

const InitData = Read("Element/Cocoon/Source/Protocol/InitData.ts");

const Reverse = Read("Element/Cocoon/Source/Protocol/Reverse.ts");

const Port = Read(
	"Element/Cocoon/Source/Bootstrap/Implementation/Cocoon/Port.ts",
);

const MainThreadNotebooks = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadNotebooks.rs",
);

const CommentsProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/CommentsProvider.rs",
);

const WindowUI = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI.rs",
);

const UserInterfaceProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/UserInterfaceProvider.rs",
);

const ShowOpenDialog = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/WindowDialogs/ShowOpenDialog.rs",
);

const ShowSaveDialog = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/WindowDialogs/ShowSaveDialog.rs",
);

const EnvironmentProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/EnvironmentProvider.rs",
);

const InitializationData = Read(
	"Element/Mountain/Configuration/Source/ProcessManagement/InitializationData.rs",
);

const TerminalProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/TerminalProvider.rs",
);

const Terminal = Read(
	"Element/Mountain/Configuration/Source/Environment/Terminal.rs",
);

const AsExternalUri = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/Providers/AsExternalUri.rs",
);

const SCMProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/SourceControlManagementProvider.rs",
);

const HostMisc = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/NativeHost/HostMisc.rs",
);

const MaintainSign = Read(
	"Element/Maintain/Configuration/Source/Script/Sign.rs",
);

const MaintainNotarize = Read(
	"Element/Maintain/Configuration/Source/Script/Notarize.rs",
);

const MaintainUpdater = Read(
	"Element/Maintain/Configuration/Source/Script/Updater.rs",
);

const MaintainExport = Read(
	"Element/Maintain/Configuration/Source/Build/Export.rs",
);

const RestServer = Read("Element/Rest/Configuration/Source/Server.rs");

describe("wave-15 bridge depth", () => {
	it("notebook kernels register, select, execute and cancel", () => {
		for (const Marker of [
			'"sky://notebook/kernel-registered"',
			'"sky://notebook/kernel-updated"',
			'"sky://notebook/kernel-removed"',
			'"sky://notebook/kernel-affinity"',
			"const NotebookKernels = new Map<string, NotebookKernelMirror>();",
			"Service.registerKernel(Built.kernel)",
			'await CocoonRequest("ExtHostNotebookKernels$cancelCells", [',
			'await CocoonRequest("ExtHostNotebookKernels$executeCells", [',
			'"ExtHostNotebookKernels$acceptNotebookAssociation"',
			"const KernelService = (): any =>",
			"updateKernelNotebookAffinity",
		]) {
			expect(Notebooks, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SkyEvent::Enum::NotebookKernelRegistered.AsStr(),",
			"SkyEvent::Enum::NotebookKernelUpdated",
			"SkyEvent::Enum::NotebookKernelRemoved.AsStr(),",
			"SkyEvent::Enum::NotebookKernelAffinity",
		]) {
			expect(MainThreadNotebooks, Marker).toContain(Marker);
		}
	});

	it("notebook cell edits forward and kind-1 outputs revive", () => {
		for (const Marker of [
			"const NotebookCellsChangeKind = {",
			"ModelChange: 1,",
			"const BindNotebookModels = (): void => {",
			"BindNotebookModels();",
			"const OnNotebookModelContentChanged = (",
			"const SendNotebookModelChanged = (",
			"const ConvertNotebookRawEvents = (",
			'"ExtHostNotebookDocuments$acceptModelChanged",',
			'"ExtHostNotebookDocuments$acceptDirtyStateChanged",',
			'"ExtHostNotebookDocuments$acceptModelSaved",',
			"const ApplyNotebookOutputEvents = (Uri: unknown, RawEvents: any[]): boolean => {",
			"Model.applyEdits(Edits, true, undefined, () => undefined, undefined, false);",
		]) {
			expect(Notebooks, Marker).toContain(Marker);
		}

		for (const Marker of [
			"// ===== Wave 15: notebook ModelChange cell-output buffer revival (task-146, append-only) =====",
			"async function Wave15NormalizeNotebookChangeEvents(",
			"Event.kind !== 1",
			"await Wave7NormalizeNotebookItem(Item)",
			"Wave15NotebookDocumentChangeRoute",
			'"ExtHostNotebookDocuments$acceptModelChanged":',
		]) {
			expect(Reverse, Marker).toContain(Marker);
		}
	});

	it("commenting ranges cache per controller/document with notebook handling", () => {
		for (const Marker of [
			"const ConvertCommentingRanges = (Answer: unknown): CommentingRangesSnapshot => {",
			"const CommentingRangesOf = async (",
			'"ExtHostComments$provideCommentingRanges",',
			'state: "RangesRequested" | "Provided" | "Cached";',
			"const Existing = Controller.rangeCache.get(ResourceText);",
			"Controller.rangeCache.set(ResourceText, Entry);",
			"getNotebookComments: async (Resource: unknown) => {",
			"Controller.rangeCache.clear();",
			"updateCommentingRanges",
			"const UriComponentsOf = (Value: unknown): any => {",
		]) {
			expect(Comments, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub async fn SendProvideCommentingRanges(",
			'"ExtHostComments$provideCommentingRanges".to_string(),',
		]) {
			expect(CommentsProvider, Marker).toContain(Marker);
		}
	});

	it("dialog options map end-to-end with UriComponents replies", () => {
		for (const Marker of [
			"const DialogFilters = (",
			"Options?.filterList ??",
			"const DialogFields = (Options: any) => {",
			'HasProperty("multiSelections")',
			"Request.filters = Fields.Filters;",
			'"dialog:showOpenDialog",',
			'"dialog:showSaveDialog",',
			"const DialogOpenHandler: Handler = (Payload: any): void => {",
			"const DialogSaveHandler: Handler = (Payload: any): void => {",
			'typeof DialogSvc.prompt === "function"',
			"void Promise.resolve(DialogSvc.prompt(Prompt)).catch(() => {});",
			"ResolveDialogRequest(RequestID, Workbench);",
		]) {
			expect(SimpleRelays, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"Window.ShowOpenDialog" => "sky://dialog/open",',
			'"Window.ShowSaveDialog" => "sky://dialog/save",',
			'"Window.ShowInputBox" => "sky://input-box/show",',
			'json!({ "nonce": Nonce, "args": Args })',
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SkyEvent::Enum::DialogOpen.AsStr(),",
			"SkyEvent::Enum::DialogSave.AsStr(),",
			"Base.FilterList",
		]) {
			expect(UserInterfaceProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub(crate) fn Options_Of(Params:&Value) -> &Value {",
			"pub(crate) fn Filters_Of(Options:&Value) -> Option<Vec<FileFilter::Struct>> {",
			".get(\"properties\")",
			"OpenDialog::Struct",
			"crate::IPC::URIComponents::FromFilePath::Fn(",
		]) {
			expect(ShowOpenDialog, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SaveDialog::Struct",
			"crate::IPC::URIComponents::FromFilePath::Fn(",
			"UriComponents",
		]) {
			expect(ShowSaveDialog, Marker).toContain(Marker);
		}
	});

	it("init data resolves language and uriScheme and advances the lifecycle", () => {
		for (const Marker of [
			"export function ResolveLanguage(Configured?: unknown): string {",
			'const Nls = process.env["VSCODE_NLS_CONFIG"];',
			'const Vslang = process.env["VSLANG"];',
			'const LcAll = process.env["LC_ALL"];',
			'const Lang = process.env["LANG"];',
			"export function ResolveUriScheme(Product?: any): string {",
			'const FromEnv = process.env["ProductUrlProtocol"];',
			"export type InitDataPhase =",
			'"LanguageResolved"',
			'"UriSchemeResolved"',
			'"Delivered"',
			"export function CreateInitDataLifecycle(): InitDataLifecycle {",
			"Environment.appLanguage = ResolveLanguage(Environment.appLanguage);",
			"Environment.appUriScheme = ResolveUriSchemeValue(",
		]) {
			expect(InitData, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub fn NormalizeLanguage(Raw:&str) -> String {",
			"pub fn ResolveLanguage(Configured:Option<&str>) -> String {",
			'if let Ok(Config) = std::env::var("VSCODE_NLS_CONFIG") {',
			'for Key in ["VSLANG", "LC_ALL", "LANG"] {',
			"pub fn ResolveUriScheme() -> String {",
			'Resolve("ProductUrlProtocol")',
		]) {
			expect(EnvironmentProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"appUriScheme": crate::Environment::MountainEnvironment::EnvironmentProvider::ResolveUriScheme(),',
			"crate::Environment::MountainEnvironment::EnvironmentProvider::ResolveLanguage(",
		]) {
			expect(InitializationData, Marker).toContain(Marker);
		}
	});

	it("terminal default profile is sent at init and land.default is local", () => {
		for (const Marker of [
			"pub(crate) async fn SendDefaultProfileAtInit(",
			"pub(crate) fn DefaultProfilePhase() -> Option<String> {",
			'MarkDefaultProfilePhase("ShellResolved");',
			'MarkDefaultProfilePhase("ProfileSelected");',
			'MarkDefaultProfilePhase("ChangedNotified");',
			'if ProviderID == "land.default" {',
		]) {
			expect(TerminalProvider, Marker).toContain(Marker);
		}

		expect(Terminal).toContain("pub fn ResolveDefaultProfile(");
	});

	it("asExternalUri returns Components with tunnel resolution", () => {
		for (const Marker of [
			"pub fn Components(Resolved:&Url) -> Value {",
			'"authority": Resolved.authority(),',
			'"fragment": Resolved.fragment().unwrap_or(""),',
			'"path": Resolved.path(),',
			'"query": Resolved.query().unwrap_or(""),',
			'"scheme": Resolved.scheme(),',
			'"uri": Resolved.as_str(),',
			"pub async fn ResolveWithTunnel(",
			"pub fn Resolve(",
		]) {
			expect(AsExternalUri, Marker).toContain(Marker);
		}
	});

	it("SCM refuses unknown handles and HostMisc uses notify-send", () => {
		for (const Marker of [
			'"Unknown source control provider handle: {}"',
			"ArgumentName:\"ProviderHandle\".into(),",
		]) {
			expect(SCMProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			'std::process::Command::new("notify-send")',
			'Command.args(["--app-name", "Land", "--", Title]);',
		]) {
			expect(HostMisc, Marker).toContain(Marker);
		}
	});

	it("Maintain security, Relay reset and Rest vsda omission stay wired", () => {
		for (const Marker of [
			"binary.sign.windows.thumbprint",
			'Arguments.push("/sha1".to_string());',
		]) {
			expect(MaintainSign, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"--key".to_string(),',
			'"--key-id".to_string(),',
			"binary.notarize.macos.key_path is not set; API-key \\",
			'"notarytool".to_string(),',
		]) {
			expect(MaintainNotarize, Marker).toContain(Marker);
		}

		for (const Marker of [
			"fn Minisign_Key_Id(Decoded:&[u8]) -> Option<([u8; 2], [u8; 8])> {",
			"binary.updater.pubkey is not a minisign public key; cannot \\",
			"let (_, SignatureId) = Minisign_Key_Id(&SignatureBytes)",
		]) {
			expect(MaintainUpdater, Marker).toContain(Marker);
		}

		for (const Marker of [
			"binary.sign.windows.thumbprint",
			"binary.notarize.macos is configured",
		]) {
			expect(MaintainExport, Marker).toContain(Marker);
		}

		expect(Port).toContain("ResetRelayState();");

		for (const Marker of [
			'if Each.Name == "vsda" {',
			'"vsda\\tomitted\\tworkspace vsda is a stub (no validator/signer \\',
		]) {
			expect(RestServer, Marker).toContain(Marker);
		}
	});
});
