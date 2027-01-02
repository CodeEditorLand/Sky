/**
 * # Sky/Test/BridgeAdaptersGeneration.test.ts: static and runtime gate for the generated Sky bridge adapters.
 *
 * @module Test/BridgeAdaptersGeneration
 *
 * ## Contract
 *
 * - `generated adapters cover every upstream method`: every method of
 *   `MainThreadDiagnosticsShape`, `MainThreadSCMShape` and
 *   `MainThreadLanguageFeaturesShape` in the Rest protocol facts has one row in
 *   `SkyBridgeMethodRows` whose wire name, owner, register/event flags, return
 *   type and parameter shapes match the facts and the generated
 *   `MainThreadProtocol.ts` rows.
 * - `registration rows are derived`: `SkyBridgeRegistrationRows` contains
 *   exactly the `$register*` / `$unregister*` methods.
 * - `authored policy stays an overlay`: every policy channel, provider key and
 *   payload path is present in the generated module; every provider's
 *   `UpstreamRegister` exists in the facts and matches the hand-authored
 *   implementation keys in
 *   `InstallLanguageFeatures/Value/ProviderImplementations.ts` (the `Providers`
 *   list is derived from generated `ProviderRows`).
 * - `generated decoders, handle map and guards behave`: runtime checks of
 *   `SkyDiagnosticsAdapter`, `SkyBridgeHandleMap`,
 *   `DecodeBridgeEnvelope` and `DecodeSkyProviderHandle`.
 * - `installers consume generated adapters`: the migrated installers import the
 *   generated family module directly (never the compatibility barrel) and no
 *   longer carry the deleted hand-written plumbing, and the Maintain codegen
 *   registration names `SkyBridgeAdapters` and its split outputs.
 * - `split layout stays per family`: the barrel re-exports Shared, MethodRows
 *   and every family module; each installer imports only its family module so
 *   the method-row table and unrelated families are not evaluated.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static inspection plus generated-module runtime checks; does not execute
 *   the full workbench bridge.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MainThreadMethodRows as ProtocolObjects } from "../../Cocoon/Source/Protocol/Generated/MainThreadProtocol.js";
import {
	DecodeBridgeEnvelope,
	DecodeSkyProviderHandle,
	SkyBridgeAdaptersProvenance,
	SkyBridgeHandleMap,
	SkyBridgeMethodRows,
	SkyBridgeRegistrationRows,
	SkyCommandsAdapter,
	SkyDebugAdapter,
	SkyDecorationsAdapter,
	SkyDiagnosticsAdapter,
	SkyDialogsAdapter,
	SkyEditorAndOutputAdapter,
	SkyEditorOperationsAdapter,
	SkyLanguageFeaturesAdapter,
	SkyMessagesAdapter,
	SkyTaskAdapter,
	SkyTerminalAdapter,
	SkyTestingAdapter,
	SkyWebViewAdapter,
} from "../Source/Generated/Bridge/SkyBridgeAdapters.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const LandRoot = path.resolve(SkyRoot, "..", "..");

const Read = (...Parts: string[]): string =>
	fs.readFileSync(path.join(LandRoot, ...Parts), "utf8");

/** Concatenated source of the decomposed `InstallLanguageFeatures` leaves. */
const ReadLanguageFeatures = (): string => {
	const Directory = path.join(
		LandRoot,

		"Element",

		"Sky",

		"Source",

		"Function",

		"Sky",

		"Bridge",

		"InstallLanguageFeatures",
	);

	const ReadTree = (Current: string): string =>
		fs
			.readdirSync(Current, { withFileTypes: true })
			.map((Entry) =>
				Entry.isDirectory()
					? ReadTree(path.join(Current, Entry.name))
					: fs.readFileSync(path.join(Current, Entry.name), "utf8"),
			)
			.join("\n");

	return ReadTree(Directory);
};

const Policy = JSON.parse(
	Read(
		"Element",

		"Maintain",

		"Configuration",

		"Codegen",

		"SkyBridgeAdaptersPolicy.json",
	),
) as any;

const Shapes = [
	"MainThreadDiagnosticsShape",

	"MainThreadSCMShape",

	"MainThreadLanguageFeaturesShape",

	"MainThreadCommandsShape",

	"MainThreadDiaglogsShape",

	"MainThreadQuickOpenShape",

	"MainThreadMessageServiceShape",

	"MainThreadDecorationsShape",

	"MainThreadTextEditorsShape",

	"MainThreadBulkEditsShape",

	"MainThreadDocumentsShape",

	"MainThreadEditorTabsShape",

	"MainThreadWorkspaceShape",

	"MainThreadDebugServiceShape",

	"MainThreadTestingShape",

	"MainThreadTaskShape",

	"MainThreadTerminalServiceShape",

	"MainThreadWebviewPanelsShape",

	"MainThreadWebviewsShape",

	"MainThreadWebviewViewsShape",

	"MainThreadCustomEditorsShape",
] as const;

const ProtocolRows = new Map<string, [string, string]>(
	Object.entries(ProtocolObjects).map(([Key, Row]) => [
		Key,

		[Row.Owner, Row.Wire],
	]),
);

const ShapeRows = (Shape: string): any[] =>
	Object.values(ProtocolObjects).filter((Row) => Row.Shape === Shape);

const IsRegistration = (Method: string): boolean => {
	const Bare = Method.replace(/^\$/, "").toLowerCase();

	return Bare.startsWith("register") || Bare.startsWith("unregister");
};

describe("Sky bridge adapter generation", () => {
	it("publishes provenance and covers every upstream method", () => {
		expect(SkyBridgeAdaptersProvenance.Schema).toBe(
			"Land.SkyBridgeAdapters/1",
		);

		expect(SkyBridgeAdaptersProvenance.Producer).toBe(
			"Maintain Codegen SkyBridgeAdapters",
		);

		expect(SkyBridgeAdaptersProvenance.FactsPath).toBe(
			"Target/Knowledge.redb#Upstream.VSCodeProtocol",
		);

		expect(SkyBridgeAdaptersProvenance.ProtocolRowsPath).toBe(
			"Element/Cocoon/Source/Protocol/Generated/MainThreadProtocol.ts",
		);

		expect(SkyBridgeAdaptersProvenance.PolicyPath).toBe(
			"Element/Maintain/Configuration/Codegen/SkyBridgeAdaptersPolicy.json",
		);

		const ExpectedKeys: string[] = [];

		for (const Shape of Shapes) {
			for (const ProtocolRow of ShapeRows(Shape)) {
				const Method = ProtocolRow.Method;

				const Key = `${Shape}/${Method}`;

				ExpectedKeys.push(Key);

				const Row = SkyBridgeMethodRows[Key];

				expect(Row, Key).toBeDefined();

				expect(Row.Shape).toBe(Shape);

				expect(Row.Method).toBe(Method);

				expect(Row.Owner).toBe(ProtocolRow.Owner);

				expect(Row.Wire).toBe(ProtocolRow.Wire);

				expect(Row.Register).toBe(ProtocolRow.Register === true);

				expect(Row.Event).toBe(ProtocolRow.Event === true);

				expect(Row.ReturnType).toBe(ProtocolRow.ReturnType);

				expect(Row.Parameters).toEqual(ProtocolRow.Parameters);

				expect(Row.RawRelay).toBe(ProtocolRow.RawRelay === true);

				expect(Row.MountainForward).toBe(
					ProtocolRow.MountainForward === true,
				);

				expect(Row.Guard).toEqual(ProtocolRow.Guard ?? null);

				expect(Row.Origin).toBe(ProtocolRow.Origin);
			}
		}

		expect(Object.keys(SkyBridgeMethodRows).sort()).toEqual(
			ExpectedKeys.sort(),
		);

		expect(SkyBridgeAdaptersProvenance.MethodCount).toBe(
			ExpectedKeys.length,
		);
	});

	it("derives registration rows from upstream register and unregister methods", () => {
		const Expected = Object.values(SkyBridgeMethodRows)
			.filter((Row) => IsRegistration(Row.Method))
			.map((Row) => `${Row.Shape}/${Row.Method}`)
			.sort();

		expect(
			SkyBridgeRegistrationRows.map(
				(Row) => `${Row.Shape}/${Row.Method}`,
			).sort(),
		).toEqual(Expected);

		expect(SkyBridgeAdaptersProvenance.RegistrationCount).toBe(
			Expected.length,
		);

		expect(Expected.length).toBeGreaterThan(0);
	});

	it("keeps the authored policy an overlay on protocol facts", () => {
		const DiagnosticsChannels = (
			Policy.Families.Diagnostics.Channels ?? []
		).map((Row: any) => Row.Channel);

		expect(
			SkyDiagnosticsAdapter.Channels.map((Row) => Row.Channel),
		).toEqual(DiagnosticsChannels);

		expect(SkyDiagnosticsAdapter.Owner).toBe("StockRenderer");

		const PolicyProviders = Policy.Families.LanguageFeatures
			.Providers as any[];

		expect(SkyLanguageFeaturesAdapter.ProviderRows.length).toBe(
			PolicyProviders.length,
		);

		const LanguageMethods = Object.fromEntries(
			ShapeRows("MainThreadLanguageFeaturesShape").map((Row) => [
				Row.Method,

				Row,
			]),
		) as Record<string, any>;

		for (const Provider of PolicyProviders) {
			const Row = SkyLanguageFeaturesAdapter.ProviderRows.find(
				(Each) => Each.RegistryKey === Provider.RegistryKey,
			);

			expect(Row, Provider.RegistryKey).toBeDefined();

			expect(Row!.Provide).toBe(Provider.Provide);

			expect(Row!.UpstreamRegister).toBe(Provider.UpstreamRegister);

			expect(LanguageMethods[Provider.UpstreamRegister]).toBeDefined();

			const ProtocolRow = LanguageMethods[Provider.UpstreamRegister];

			expect(ProtocolRow).toBeDefined();

			expect(Row!.Wire).toBe(ProtocolRow.Wire);

			expect(Row!.Owner).toBe(ProtocolRow.Owner);

			expect(Row!.Parameters).toEqual(ProtocolRow.Parameters);

			expect(Row!.RawRelay).toBe(ProtocolRow.RawRelay === true);

			expect(Row!.MountainForward).toBe(
				ProtocolRow.MountainForward === true,
			);

			expect(Row!.Guard).toEqual(ProtocolRow.Guard ?? null);

			expect(Row!.Origin).toBe(ProtocolRow.Origin);
		}

		const ProviderTable = Read(
			"Element",

			"Sky",

			"Source",

			"Function",

			"Sky",

			"Bridge",

			"InstallLanguageFeatures",

			"Value",

			"ProviderImplementations.ts",
		);

		const HandKeys = [
			...ProviderTable.matchAll(/^\t\["([A-Za-z]+)",/gm),
		].map((Match) => Match[1]);

		const HandRows = SkyLanguageFeaturesAdapter.ProviderRows.filter(
			(Row) =>
				Row.RegistryKey !== "callHierarchyProvider" &&
				Row.RegistryKey !== "typeHierarchyProvider",
		);

		expect(HandKeys.length).toBe(HandRows.length);

		expect([...HandKeys].sort()).toEqual(
			HandRows.map((Row) => Row.RegistryKey).sort(),
		);
	});

	it("decodes diagnostics payloads and guards origin by ownership", () => {
		const ChangedURIs = [{ markers: [], uri: "file:///a" }];

		expect(
			SkyDiagnosticsAdapter.DecodeChanged({
				changedURIs: ChangedURIs,

				owner: "tsc",
			}),
		).toEqual({ ChangedURIs, Owner: "tsc" });

		expect(
			SkyDiagnosticsAdapter.DecodeChanged({
				Owner: "eslint",

				changedURIs: [],
			}),
		).toEqual({ ChangedURIs: [], Owner: "eslint" });

		expect(SkyDiagnosticsAdapter.DecodeChanged(null)).toEqual({
			ChangedURIs: [],

			Owner: "",
		});

		expect(SkyDiagnosticsAdapter.ShouldProject("$tsc", true)).toBe(true);

		expect(SkyDiagnosticsAdapter.ShouldProject("eslint", true)).toBe(false);

		expect(SkyDiagnosticsAdapter.ShouldProject("eslint", false)).toBe(true);
	});

	it("provides the generated envelope decoder, provider handle decoder and handle map", () => {
		const Body = { value: 1 };

		expect(
			DecodeBridgeEnvelope({
				Payload: Body,

				RequestIdentifier: "request-1",
			}),
		).toEqual({ Body, RequestIdentifier: "request-1" });

		expect(DecodeBridgeEnvelope(Body)).toEqual({
			Body,

			RequestIdentifier: undefined,
		});

		expect(
			DecodeBridgeEnvelope({ Payload: null, RequestIdentifier: 5 }),
		).toEqual({ Body: {}, RequestIdentifier: undefined });

		expect(
			DecodeBridgeEnvelope({ Payload: 5, RequestIdentifier: "ignored" }),
		).toEqual({
			Body: { Payload: 5, RequestIdentifier: "ignored" },

			RequestIdentifier: undefined,
		});

		expect(DecodeSkyProviderHandle({ _providerHandle: 3 })).toBe(3);

		expect(DecodeSkyProviderHandle({ providerHandle: "4" })).toBe(4);

		expect(
			DecodeSkyProviderHandle({ providerHandle: "x" }),
		).toBeUndefined();

		expect(DecodeSkyProviderHandle(null)).toBeUndefined();

		const Map = new SkyBridgeHandleMap<number, string>();

		Map.set(1, "one").set(2, "two");

		expect(Map.size).toBe(2);

		expect(Map.has(1)).toBe(true);

		expect(Map.get(2)).toBe("two");

		expect([...Map]).toEqual([
			[1, "one"],

			[2, "two"],
		]);

		expect(Map.delete(1)).toBe(true);

		expect(Map.size).toBe(1);

		Map.clear();

		expect(Map.size).toBe(0);
	});

	it("derives generated ownership policy guards from protocol rows", () => {
		const Adapters = {
			Commands: SkyCommandsAdapter,
			Debug: SkyDebugAdapter,
			Decorations: SkyDecorationsAdapter,
			Diagnostics: SkyDiagnosticsAdapter,
			Dialogs: SkyDialogsAdapter,
			EditorAndOutput: SkyEditorAndOutputAdapter,
			EditorOperations: SkyEditorOperationsAdapter,
			LanguageFeatures: SkyLanguageFeaturesAdapter,
			Messages: SkyMessagesAdapter,
			Task: SkyTaskAdapter,
			Terminal: SkyTerminalAdapter,
			Testing: SkyTestingAdapter,
			WebView: SkyWebViewAdapter,
		} as const;

		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		try {
			delete Global.__LAND_EXTHOST_NATIVE_RPC__;

			for (const [Name, Adapter] of Object.entries(Adapters)) {
				expect(Adapter.StockOwnsExtHost, Name).toBe(true);

				expect(Adapter.NativeExtensionHostOwns(), Name).toBe(false);

				for (const Shape of Adapter.Shapes) {
					expect(Shapes, Name).toContain(Shape);

					expect(
						ShapeRows(Shape).length,

						`${Name} ${Shape}`,
					).toBeGreaterThan(0);
				}
			}

			Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

			for (const [Name, Adapter] of Object.entries(Adapters)) {
				expect(Adapter.NativeExtensionHostOwns(), Name).toBe(true);
			}
		} finally {
			if (Original === undefined)
				delete Global.__LAND_EXTHOST_NATIVE_RPC__;
			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
		}
	});

	it("is wired into Maintain codegen and consumed by the migrated installers", () => {
		expect(
			Read(
				"Element",

				"Maintain",

				"CodegenSkyBridgeAdapters",

				"Source",

				"Library.rs",
			),
		).toContain("pub mod SkyBridgeAdapters;");

		expect(
			Read(
				"Element",

				"Maintain",

				"Configuration",

				"Source",

				"Codegen",

				"Engine",

				"Verb.rs",
			),
		).toContain('name = "SkyBridgeAdapters"');

		expect(
			Read(
				"Element",

				"Maintain",

				"Configuration",

				"Source",

				"Codegen",

				"Engine",

				"Run.rs",
			),
		).toContain("Registry::Find_Codegen");

		const GeneratorRegistry = Read(
			"Element",

			"Maintain",

			"GeneratorRegistry",

			"Source",

			"Library.rs",
		);

		expect(GeneratorRegistry).toContain(
			'ID:"Maintain.Codegen.SkyBridgeAdapters"',
		);

		const Registry = Read(
			"Element",

			"Maintain",

			"Configuration",

			"Source",

			"Registry.rs",
		);

		expect(Registry).toContain("Run_SkyBridgeAdapters");

		expect(Registry).toContain(
			"::CodegenSkyBridgeAdapters::SkyBridgeAdapters::Fn(Root, DryRun)",
		);

		expect(
			Read(
				"Element",

				"Maintain",

				"Configuration",

				"Source",

				"Codegen",

				"Engine",

				"All",

				"Operations.rs",
			),
		).toContain('("SkyBridgeAdapters", Verb::Enum::SkyBridgeAdapters)');

		const Diagnostics = Read(
			"Element",

			"Sky",

			"Source",

			"Function",

			"Sky",

			"Bridge",

			"InstallDiagnostics.ts",
		);

		expect(Diagnostics).toContain("DescriptorChannelsByPrefix");

		expect(Diagnostics).toContain("SkyDiagnosticsAdapter.DecodeChanged");

		expect(Diagnostics).toContain("SkyDiagnosticsAdapter.ShouldProject");

		expect(Diagnostics).toContain(
			"SkyDiagnosticsAdapter.NativeExtensionHostOwns()",
		);

		expect(Diagnostics).not.toContain("IsNativeExtensionHostRPC");

		expect(Diagnostics).not.toContain("IsMountainTaskOwner");

		expect(Diagnostics).not.toContain("SkyEvent");

		const LanguageFeatures = ReadLanguageFeatures();

		expect(LanguageFeatures).toContain(
			"SkyLanguageFeaturesAdapter.ProviderRows",
		);

		expect(LanguageFeatures).toContain(
			"SkyLanguageFeaturesAdapter.DecodeProviderHandle",
		);

		expect(LanguageFeatures).not.toContain("Value?._providerHandle");

		const Migrated: Array<[string, string]> = [
			[
				"InstallProgressTerminalWorkSpace/Function/Provider/Refresh/RefreshTerminalProviders.ts",
				"SkyTerminalAdapter.NativeExtensionHostOwns()",
			],
			["InstallDebug.ts", "SkyDebugAdapter.NativeExtensionHostOwns()"],
			[
				"InstallTaskService.ts",
				"SkyTaskAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallTests/Function/InstallTests.ts",
				"SkyTestingAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallWebView/Function/Panel/MaterializeWebViewPanel.ts",
				"SkyWebViewAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallCommands.ts",
				"SkyCommandsAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallSimpleRelays.ts",
				"SkyDialogsAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallTasksAndDecorations/Function/InstallTasksAndDecorations.ts",
				"SkyDecorationsAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallDiagnostics.ts",
				"SkyDiagnosticsAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallEditorAndOutput/Function/OpenDocument/HandleEditorOpenDocument.ts",
				"SkyEditorAndOutputAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallEditorOperations/Function/Decoration/HandleDecorationSetRanges.ts",
				"SkyEditorOperationsAdapter.NativeExtensionHostOwns()",
			],
			[
				"InstallUIRequests.ts",
				"SkyMessagesAdapter.NativeExtensionHostOwns()",
			],
			["Notification.ts", "SkyMessagesAdapter.NativeExtensionHostOwns()"],
		];

		for (const [File, Generated] of Migrated) {
			const Source = Read(
				"Element",

				"Sky",

				"Source",

				"Function",

				"Sky",

				"Bridge",

				File,
			);

			expect(Source, File).toContain(Generated);

			expect(Source, File).not.toContain("IsNativeExtensionHostRPC");

			expect(Source, File).not.toContain(
				"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
			);

			for (const Removed of [
				"NativeDebugStockOwnsBreakpoints",

				"NativeTaskStockOwnsExtHost",

				"NativeTestStockOwnsExtHost",

				"NativeWebviewStockOwnsExtHost",

				"NativeExtensionHostOwnsCommandRegistry",
			]) {
				expect(Source, `${File} ${Removed}`).not.toContain(Removed);
			}

			expect(Source, File).not.toMatch(/const Native\w+\s*=\s*true;/);

			expect(Source, File).not.toMatch(
				/const Native\w+\s*=\s*IsNativeExtensionHostRPC\(\);/,
			);

			expect(Source, File).not.toContain("__CEL_NATIVE_MESSAGE_OWNER__");
		}
	});

	it("keeps every generated ownership guard derived from explicit protocol fields", () => {
		const Rows = Object.values(ProtocolObjects);

		expect(Rows.length).toBe(565);

		for (const Row of Rows) {
			const Key = `${Row.Shape}/${Row.Method}`;

			expect(Row.RawRelay || Row.MountainForward, Key).toBe(true);

			if (Row.RawRelay && Row.MountainForward) {
				expect(
					Row.Owner === "Split" &&
						Row.SideEffect === "NonOverlapping",

					Key,
				).toBe(true);
			}

			expect(Row.RequiresReplyRouting, Key).toBe(
				Row.StockReply === "AwaitRenderer" ||
					Row.MountainReply === "RelayResult",
			);
		}

		const Adapters = {
			Commands: SkyCommandsAdapter,
			Debug: SkyDebugAdapter,
			Decorations: SkyDecorationsAdapter,
			Diagnostics: SkyDiagnosticsAdapter,
			Dialogs: SkyDialogsAdapter,
			EditorAndOutput: SkyEditorAndOutputAdapter,
			EditorOperations: SkyEditorOperationsAdapter,
			LanguageFeatures: SkyLanguageFeaturesAdapter,
			Messages: SkyMessagesAdapter,
			Task: SkyTaskAdapter,
			Terminal: SkyTerminalAdapter,
			Testing: SkyTestingAdapter,
			WebView: SkyWebViewAdapter,
		} as const;

		for (const [Name, Adapter] of Object.entries(Adapters)) {
			const FamilyRows = Adapter.Shapes.flatMap((Shape) =>
				ShapeRows(Shape),
			);

			expect(FamilyRows.length, Name).toBeGreaterThan(0);

			expect(Adapter.StockOwnsExtHost, Name).toBe(
				FamilyRows.every(
					(Row) =>
						Row.RawRelay === true && Row.MountainForward === false,
				),
			);

			const Owner = (Adapter as unknown as { Owner?: string }).Owner;

			if (Owner !== undefined) {
				const Owners = new Set(FamilyRows.map((Row) => Row.Owner));

				expect(Owners.size, Name).toBe(1);

				expect(Owner, Name).toBe([...Owners][0]);
			}

			for (const Row of FamilyRows) {
				const Key = `${Row.Shape}/${Row.Method}`;

				const Generated = SkyBridgeMethodRows[Key];

				expect(Generated, `${Name} ${Key}`).toBeDefined();

				expect(Generated!.Owner, `${Name} ${Key}`).toBe(Row.Owner);

				expect(Generated!.Wire, `${Name} ${Key}`).toBe(Row.Wire);
			}
		}

		expect(SkyBridgeAdaptersProvenance.MethodCount).toBe(
			Object.keys(SkyBridgeMethodRows).length,
		);
	});

	it("splits generated adapters per family behind the compatibility barrel", () => {
		const Barrel = Read(
			"Element",

			"Sky",

			"Source",

			"Generated",

			"Bridge",

			"SkyBridgeAdapters.ts",
		);

		expect(Barrel).toContain(
			'export * from "./SkyBridgeAdapters/Shared.js";',
		);

		expect(Barrel).toContain(
			'export * from "./SkyBridgeAdapters/MethodRows.js";',
		);

		const Families = [
			"Diagnostics",
			"SCM",
			"LanguageFeatures",
			"Commands",
			"Dialogs",
			"Messages",
			"Decorations",
			"EditorAndOutput",
			"EditorOperations",
			"Debug",
			"Testing",
			"Task",
			"Terminal",
			"WebView",
		];

		for (const Family of Families) {
			expect(Barrel, Family).toContain(
				`export * from "./SkyBridgeAdapters/${Family}.js";`,
			);

			expect(
				fs.existsSync(
					path.join(
						LandRoot,

						"Element",

						"Sky",

						"Source",

						"Generated",

						"Bridge",

						"SkyBridgeAdapters",

						`${Family}.ts`,
					),
				),

				Family,
			).toBe(true);
		}

		const InstallerFamilies: Array<[string, string]> = [
			["InstallCommands.ts", "Commands"],
			["InstallDebug.ts", "Debug"],
			["InstallDiagnostics.ts", "Diagnostics"],
			[
				"InstallEditorAndOutput/Function/OpenDocument/HandleEditorOpenDocument.ts",
				"EditorAndOutput",
			],
			[
				"InstallEditorOperations/Function/Decoration/HandleDecorationSetRanges.ts",
				"EditorOperations",
			],
			["InstallInlineCompletions.ts", "LanguageFeatures"],
			[
				"InstallLanguageFeatures/Function/InstallLanguageFeatures.ts",
				"LanguageFeatures",
			],
			[
				"InstallProgressTerminalWorkSpace/Function/Provider/Refresh/RefreshTerminalProviders.ts",
				"Terminal",
			],
			["InstallSimpleRelays.ts", "Dialogs"],
			[
				"InstallTasksAndDecorations/Function/InstallTasksAndDecorations.ts",
				"Decorations",
			],
			["InstallTaskService.ts", "Task"],
			["InstallTests/Function/InstallTests.ts", "Testing"],
			[
				"InstallWebView/Function/Panel/MaterializeWebViewPanel.ts",
				"WebView",
			],
			["Notification.ts", "Messages"],
		];

		for (const [File, Family] of InstallerFamilies) {
			const Source = Read(
				"Element",

				"Sky",

				"Source",

				"Function",

				"Sky",

				"Bridge",

				File,
			);

			expect(Source, File).toContain(
				`Generated/Bridge/SkyBridgeAdapters/${Family}.js`,
			);

			expect(Source, File).not.toContain(
				'from "../../../Generated/Bridge/SkyBridgeAdapters.js"',
			);
		}

		const UIRequests = Read(
			"Element",

			"Sky",

			"Source",

			"Function",

			"Sky",

			"Bridge",

			"InstallUIRequests.ts",
		);

		expect(UIRequests).toContain(
			"Generated/Bridge/SkyBridgeAdapters/Dialogs.js",
		);

		expect(UIRequests).toContain(
			"Generated/Bridge/SkyBridgeAdapters/Messages.js",
		);

		const Generator = Read(
			"Element",

			"Maintain",

			"CodegenSkyBridgeAdapters",

			"Source",

			"SkyBridgeAdapters.rs",
		);

		expect(Generator).toContain("SkyBridgeAdapters/Shared.ts");

		expect(Generator).toContain("SkyBridgeAdapters/MethodRows.ts");

		expect(Generator).toContain('format!("SkyBridgeAdapters/{Family}.ts")');

		expect(Generator).toContain("Constants::Directory");

		const Registry = Read(
			"Element",

			"Maintain",

			"GeneratorRegistry",

			"Source",

			"Library.rs",
		);

		expect(Registry).toContain(
			"Element/Sky/Source/Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.ts",
		);

		expect(Registry).toContain(
			"Element/Sky/Source/Generated/Bridge/SkyBridgeAdapters/Shared.ts",
		);
	});
});
