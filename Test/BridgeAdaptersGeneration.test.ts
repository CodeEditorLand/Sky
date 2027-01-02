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
 * - `installers consume generated adapters`: generated family modules are
 *   imported directly by the owner behavior tests; the Maintain codegen
 *   registration names `SkyBridgeAdapters` and its split outputs. The
 *   installer-side wiring/import behaviour is covered by the owner behavior
 *   tests (CommandsBridge, EditorBridge, LanguageFeatures, TestingBridge,
 *   TestingNativeYield, DebugNativeYield, TaskServiceBridge, NotificationRouting)
 *   and the NativeExtensionHostRPC negative scan, not by source reads here.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Fixture/policy data reads plus generated-module runtime checks; does not
 *   execute the full workbench bridge.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MainThreadMethodRows as ProtocolObjects } from "../../Cocoon/Source/Protocol/Generated/MainThreadProtocol.js";
import ProviderImplementations from "../Source/Function/Sky/Bridge/InstallLanguageFeatures/Value/ProviderImplementations.js";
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

		const HandKeys = ProviderImplementations({} as any).map(
			([Key]) => Key,
		);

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
});
