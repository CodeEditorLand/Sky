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
 *   `Providers` keys in `InstallLanguageFeatures.ts`.
 * - `generated decoders, handle map and guards behave`: runtime checks of
 *   `SkyDiagnosticsAdapter`, `SkySCMAdapter`, `SkyBridgeHandleMap`,
 *   `DecodeBridgeEnvelope` and `DecodeSkyProviderHandle`.
 * - `installers consume generated adapters`: the migrated installers import the
 *   generated module and no longer carry the deleted hand-written plumbing, and
 *   the Maintain codegen registration names `SkyBridgeAdapters`.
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

import {
	DecodeBridgeEnvelope,
	DecodeSkyProviderHandle,
	SkyBridgeAdaptersProvenance,
	SkyBridgeHandleMap,
	SkyBridgeMethodRows,
	SkyBridgeRegistrationRows,
	SkyDiagnosticsAdapter,
	SkyLanguageFeaturesAdapter,
	SkySCMAdapter,
} from "../Source/Generated/Bridge/SkyBridgeAdapters.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const LandRoot = path.resolve(SkyRoot, "..", "..");

const Read = (...Parts: string[]): string =>
	fs.readFileSync(path.join(LandRoot, ...Parts), "utf8");

const Facts = JSON.parse(
	Read("Element", "Rest", "Generated", "Fact", "vscode-protocol.json"),
) as any;

const Policy = JSON.parse(
	Read(
		"Element",
		"Maintain",
		"Configuration",
		"Codegen",
		"SkyBridgeAdaptersPolicy.json",
	),
) as any;

const ProtocolText = Read(
	"Element",
	"Cocoon",
		"Source",
		"Protocol",
		"Generated",
		"MainThreadProtocol.ts",
);

const Shapes = [
	"MainThreadDiagnosticsShape",
	"MainThreadSCMShape",
	"MainThreadLanguageFeaturesShape",
] as const;

/** Read `Owner` and `Wire` from each generated MainThreadProtocol method row. */
const ParseProtocolRows = (): Map<string, [string, string]> => {
	const Rows = new Map<string, [string, string]>();

	let Current: string | undefined;

	for (const Raw of ProtocolText.split(/\r?\n/)) {
		const Line = Raw.trim();

		if (Line.endsWith(": {")) {
			const Rest = Line.slice(0, -3);

			if (Rest.startsWith('"') && Rest.endsWith('"')) {
				const Key = Rest.slice(1, -1);

				if (Key.includes("/")) {
					Current = Key;

					continue;
				}
			}
		}

		if (!Current) continue;

		const Owner = Line.match(/^"Owner": "([^"]*)"/);

		if (Owner) {
			if (!Rows.has(Current)) Rows.set(Current, ["", ""]);

			Rows.get(Current)![0] = Owner[1];
		}

		const Wire = Line.match(/^"Wire": "([^"]*)"/);

		if (Wire) {
			if (!Rows.has(Current)) Rows.set(Current, ["", ""]);

			Rows.get(Current)![1] = Wire[1];
		}
	}

	return Rows;
};

const ProtocolRows = ParseProtocolRows();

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
			"Element/Rest/Generated/Fact/vscode-protocol.json",
		);

		expect(SkyBridgeAdaptersProvenance.ProtocolRowsPath).toBe(
			"Element/Cocoon/Source/Protocol/Generated/MainThreadProtocol.ts",
		);

		expect(SkyBridgeAdaptersProvenance.PolicyPath).toBe(
			"Element/Maintain/Configuration/Codegen/SkyBridgeAdaptersPolicy.json",
		);

		const ExpectedKeys: string[] = [];

		for (const Shape of Shapes) {
			const Methods = Facts.protocol.shapes[Shape].methods as Record<
				string,
				any
			>;

			for (const [Method, Fact] of Object.entries(Methods)) {
				const Key = `${Shape}/${Method}`;

				ExpectedKeys.push(Key);

				const Row = SkyBridgeMethodRows[Key];

				expect(Row, Key).toBeDefined();

				const ProtocolRow = ProtocolRows.get(Key);

				expect(ProtocolRow, `protocol row ${Key}`).toBeDefined();

				expect(Row.Shape).toBe(Shape);

				expect(Row.Method).toBe(Method);

				expect(Row.Owner).toBe(ProtocolRow![0]);

				expect(Row.Wire).toBe(ProtocolRow![1]);

				expect(Row.Register).toBe(Fact.register === true);

				expect(Row.Event).toBe(Fact.event === true);

				expect(Row.ReturnType).toBe(Fact.return ?? "unknown");

				expect(Row.Parameters).toEqual(
					(Fact.params ?? []).map((Parameter: any) => ({
						Name: Parameter.name,

						Type: Parameter.type,

						Optional: Parameter.optional === true,

						Rest: Parameter.rest === true,
					})),
				);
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
		const DiagnosticsChannels = Policy.Families.Diagnostics.Channels.map(
			(Row: any) => Row.Channel,
		);

		expect(
			SkyDiagnosticsAdapter.Channels.map((Row) => Row.Channel),
		).toEqual(DiagnosticsChannels);

		expect(SkyDiagnosticsAdapter.ChangedChannel).toBe(
			"sky://diagnostics/changed",
		);

		expect(SkyDiagnosticsAdapter.Owner).toBe("StockRenderer");

		const SCMChannels = Policy.Families.SCM.Channels.map(
			(Row: any) => Row.Channel,
		);

		expect(SkySCMAdapter.Channels.map((Row) => Row.Channel)).toEqual(
			SCMChannels,
		);

		expect(SkySCMAdapter.RegisterChannel).toBe("sky://scm/register");

		expect(SkySCMAdapter.ProviderChangedChannel).toBe(
			"sky://scm/provider/changed",
		);

		expect(SkySCMAdapter.Owner).toBe("Split");

		expect(SkySCMAdapter.NativeProviderOwnsRepository).toBe(true);

		expect(SkySCMAdapter.NativeExtensionHostOwnsQuickDiff).toBe(true);

		const PolicyProviders = Policy.Families.LanguageFeatures
			.Providers as any[];

		expect(SkyLanguageFeaturesAdapter.ProviderRows.length).toBe(
			PolicyProviders.length,
		);

		const LanguageMethods = Facts.protocol.shapes
			.MainThreadLanguageFeaturesShape.methods as Record<string, any>;

		for (const Provider of PolicyProviders) {
			const Row = SkyLanguageFeaturesAdapter.ProviderRows.find(
				(Each) => Each.RegistryKey === Provider.RegistryKey,
			);

			expect(Row, Provider.RegistryKey).toBeDefined();

			expect(Row!.Provide).toBe(Provider.Provide);

			expect(Row!.UpstreamRegister).toBe(Provider.UpstreamRegister);

			expect(LanguageMethods[Provider.UpstreamRegister]).toBeDefined();

			const ProtocolRow = ProtocolRows.get(
				`MainThreadLanguageFeaturesShape/${Provider.UpstreamRegister}`,
			);

			expect(ProtocolRow).toBeDefined();

			expect(Row!.Wire).toBe(ProtocolRow![1]);

			expect(Row!.Owner).toBe(ProtocolRow![0]);

			expect(Row!.Parameters).toEqual(
				(LanguageMethods[Provider.UpstreamRegister].params ?? []).map(
					(Parameter: any) => ({
						Name: Parameter.name,

						Type: Parameter.type,

						Optional: Parameter.optional === true,

						Rest: Parameter.rest === true,
					}),
				),
			);
		}

		const Installer = Read(
			"Element",
			"Sky",
			"Source",
			"Function",
			"Sky",
			"Bridge",
			"InstallLanguageFeatures.ts",
		);

		const Block = Installer.slice(
			Installer.indexOf("const Providers: Array<"),
			Installer.indexOf("\t];", Installer.indexOf("const Providers: Array<")),
		);

		const HandKeys = [
			...Block.matchAll(/^\t\t\t"([A-Za-z]+)",?$/gm),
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
				changedURIs: [],

				Owner: "eslint",
			}),
		).toEqual({ ChangedURIs: [], Owner: "eslint" });

		expect(SkyDiagnosticsAdapter.DecodeChanged(null)).toEqual({
			ChangedURIs: [],

			Owner: "",
		});

		expect(SkyDiagnosticsAdapter.ShouldProject("$tsc", true)).toBe(true);

		expect(SkyDiagnosticsAdapter.ShouldProject("eslint", true)).toBe(
			false,
		);

		expect(SkyDiagnosticsAdapter.ShouldProject("eslint", false)).toBe(
			true,
		);
	});

	it("decodes SCM handles and provider-change payloads", () => {
		expect(SkySCMAdapter.DecodeHandle({ handle: 3 })).toBe(3);

		expect(SkySCMAdapter.DecodeHandle({ scmHandle: 4 })).toBe(4);

		expect(SkySCMAdapter.DecodeHandle({ sourceControlHandle: 5 })).toBe(
			5,
		);

		expect(SkySCMAdapter.DecodeHandle({ handle: "6" })).toBeUndefined();

		expect(SkySCMAdapter.DecodeHandle(null)).toBeUndefined();

		expect(
			SkySCMAdapter.DecodeProviderChanged({
				active: true,

				handle: 7,

				provider: {
					commitTemplate: "Template",

					count: 3,

					inputBox: {
						enabled: false,

						value: "message",

						visible: true,
					},
				},
			}),
		).toEqual({
			Active: true,

			CommitTemplate: "Template",

			Count: 3,

			Enabled: false,

			Handle: 7,

			InputBoxValue: "message",

			Visible: true,
		});

		expect(
			SkySCMAdapter.DecodeProviderChanged({ count: null }),
		).toMatchObject({ Active: false, Count: null, Handle: undefined });

		expect(SkySCMAdapter.DecodeProviderChanged(null)).toMatchObject({
			Active: false,

			Handle: undefined,
		});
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

		expect(DecodeSkyProviderHandle({ providerHandle: "x" })).toBeUndefined();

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

	it("is wired into Maintain codegen and consumed by the migrated installers", () => {
		const Generator = Read(
			"Element",
			"Maintain",
			"Configuration",
			"Source",
			"Codegen",
			"Generator.rs",
		);

		expect(Generator).toContain("pub mod SkyBridgeAdapters;");

		const Verb = Read(
			"Element",
			"Maintain",
			"Configuration",
			"Source",
			"Codegen",
			"Engine",
			"Verb.rs",
		);

		expect(Verb).toContain('name = "SkyBridgeAdapters"');

		const Run = Read(
			"Element",
			"Maintain",
			"Configuration",
			"Source",
			"Codegen",
			"Engine",
			"Run.rs",
		);

		expect(Run).toContain("SkyBridgeAdapters::Fn::Fn(LandRoot, DryRun)");

		const Operations = Read(
			"Element",
			"Maintain",
			"Configuration",
			"Source",
			"Codegen",
			"Engine",
			"All",
			"Operations.rs",
		);

		expect(Operations).toContain(
			'("SkyBridgeAdapters", Verb::Enum::SkyBridgeAdapters)',
		);

		const Diagnostics = Read(
			"Element",
			"Sky",
			"Source",
			"Function",
			"Sky",
			"Bridge",
			"InstallDiagnostics.ts",
		);

		expect(Diagnostics).toContain("SkyDiagnosticsAdapter.ChangedChannel");

		expect(Diagnostics).toContain("SkyDiagnosticsAdapter.DecodeChanged");

		expect(Diagnostics).toContain("SkyDiagnosticsAdapter.ShouldProject");

		expect(Diagnostics).not.toContain("IsMountainTaskOwner");

		expect(Diagnostics).not.toContain("SkyEvent");

		const SCM = Read(
			"Element",
			"Sky",
			"Source",
			"Function",
			"Sky",
			"Bridge",
			"InstallSCM.ts",
		);

		expect(SCM).toContain("SkySCMAdapter.RegisterChannel");

		expect(SCM).toContain("SkySCMAdapter.DecodeProviderChanged");

		expect(SCM).toContain("DecodeBridgeEnvelope");

		expect(SCM).toContain("new SkyBridgeHandleMap<number, CelSCMShim>()");

		expect(SCM).not.toContain("const Unwrap =");

		expect(SCM).not.toContain("new Map<number, CelSCMShim>()");

		expect(SCM).not.toContain("NativeSCMProviderOwnsRepository = true");

		const LanguageFeatures = Read(
			"Element",
			"Sky",
			"Source",
			"Function",
			"Sky",
			"Bridge",
			"InstallLanguageFeatures.ts",
		);

		expect(LanguageFeatures).toContain(
			"SkyLanguageFeaturesAdapter.ProviderRows",
		);

		expect(LanguageFeatures).toContain(
			"SkyLanguageFeaturesAdapter.DecodeProviderHandle",
		);

		expect(LanguageFeatures).not.toContain("Value?._providerHandle");
	});
});
