/**
 * # Sky/Test/BridgeAdaptersGeneration.test.ts: static and runtime gate for the generated Sky bridge adapters.
 *
 * @module Test/BridgeAdaptersGeneration
 *
 * ## Contract
 *
 * - `registration rows are derived`: `SkyBridgeRegistrationRows` contains
 *   exactly the `$register*` / `$unregister*` methods of the generated method
 *   rows.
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
 * - Generated-module runtime checks only; upstream-fact/policy/manifest parity
 *   is owned by the Maintain SkyBridgeAdapters generator and its freshness gate,
 *   and does not execute the full workbench bridge.
 */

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

		expect(Rows.length).toBeGreaterThan(0);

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
