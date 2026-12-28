/**
 * # Sky/Test/SCMBridge.test.ts: behavior tests for the diagnostic SCM bridge installer.
 *
 * @module Test/SCMBridge
 *
 * ## Contract
 *
 * - `InstallSCM` registers the SCM lifecycle channels and `sky://scm/command`.
 * - Upstream `MainThreadSCM` owns workbench SCM providers: `sky://scm/register`
 *   relays `cel:scm:register` and resolves the round-trip request, but MUST NOT
 *   call `__CEL_SERVICES__.SCM.registerSCMProvider` or attach repository hooks.
 * - Group/unregister/update relays resolve their round-trip requests; unknown
 *   provider-change handles still relay `cel:scm:provider:changed`.
 * - `sky://scm/command` shim operations (provider/group/resource/input-box
 *   state) have no Sky handler and resolve `null`; quick-diff operations relay
 *   `cel:scm:quickDiff:*`. Under native RPC the stock `MainThreadQuickDiff`
 *   owns contributed providers; the non-native fallback is covered by
 *   `DropFileQuickDiff.test.ts`.
 * - Mountain refuses unknown source-control provider handles with
 *   `InvalidArgument` (cross-package contract check; Mountain is not executed
 *   from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake workbench SCM service is only a call detector; the real viewlet is
 *   owned by upstream `MainThreadSCM`.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: (Command: string, Args?: unknown) =>
		(globalThis as any).window.__TAURI_INTERNALS__.invoke(Command, Args),
}));

import InstallSCM from "../Source/Function/Sky/Bridge/InstallSCM.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	FakeEmitter,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const SCMProvider = fs.readFileSync(
	path.join(
		LandRoot,

		"Element/Mountain/Configuration/Source/Environment/Transport/SourceControlManagementProvider.rs",
	),

	"utf8",
);

const BuildSCMServices = () => {
	const QuickDiff = { addQuickDiffProvider: vi.fn() };

	const SCM = { registerSCMProvider: vi.fn() };

	return {
		QuickDiff,

		SCM,

		Services: {
			Emitter: FakeEmitter,

			QuickDiff,

			SCM,

			URI: CreateFakeURI(),
		},
	};
};

const ResolvedCalls = (Calls: any[]): any[] =>
	Calls.filter((Call) => Call.Command === "ResolveUIRequest").map(
		(Call) => Call.Args,
	);

describe("Sky SCM bridge behavior", () => {
	it("registers the SCM channels, relays register and leaves provider ownership to the stock renderer", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { SCM, Services } = BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		for (const Channel of [
			"sky://scm/register",

			"sky://scm/registerGroup",

			"sky://scm/unregister",

			"sky://scm/updateGroup",

			"sky://scm/command",

			"sky://scm/provider/changed",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		await Bridge.Emit("sky://scm/register", {
			Payload: {
				handle: 11,

				label: "Git",

				rootUri: "file:///w",

				scmID: "git",
			},

			RequestIdentifier: "req-register",
		});

		expect(SCM.registerSCMProvider).not.toHaveBeenCalled();

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:scm:register",
			),
		).toBe(true);

		expect(ResolvedCalls(Calls)).toContainEqual({
			RequestID: "req-register",

			Result: true,
		});
	});

	it("relays group lifecycle payloads and resolves each round-trip", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { SCM, Services } = BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		for (const [Channel, Event, RequestID] of [
			["sky://scm/registerGroup", "cel:scm:registerGroup", "req-group"],

			["sky://scm/updateGroup", "cel:scm:updateGroup", "req-update"],

			["sky://scm/unregister", "cel:scm:unregister", "req-unregister"],
		] as const) {
			await Bridge.Emit(Channel, {
				Payload: { groupHandle: "g", scmHandle: 11 },

				RequestIdentifier: RequestID,
			});

			expect(
				Dispatched.some(
					(Entry) =>
						Entry.Target === "document" && Entry.Type === Event,
				),
				Event,
			).toBe(true);

			expect(ResolvedCalls(Calls)).toContainEqual({
				RequestID,

				Result: true,
			});
		}

		expect(SCM.registerSCMProvider).not.toHaveBeenCalled();
	});

	it("relays provider-change payloads even when the handle is unknown and resolves them", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { Services } = BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/provider/changed", {
			Payload: { handle: 13, provider: { inputBox: { value: "new" } } },

			RequestIdentifier: "req-changed",
		});

		await Bridge.Emit("sky://scm/provider/changed", {
			Payload: { handle: 999, provider: { count: 2 } },
		});

		expect(
			Dispatched.filter(
				(Event) => Event.Type === "cel:scm:provider:changed",
			),
		).toHaveLength(2);

		expect(ResolvedCalls(Calls)).toContainEqual({
			RequestID: "req-changed",

			Result: true,
		});
	});

	it("drops shim-only command operations to null and relays quick-diff operations", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { QuickDiff, SCM, Services } = BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/command", {
			Payload: { features: { count: 4 }, handle: 21, op: "updateSourceControl" },

			RequestIdentifier: "req-shim",
		});

		await Bridge.Emit("sky://scm/command", {
			Payload: {
				groups: [["g1", "changes", "Changes", {}, false]],

				op: "registerGroups",

				scmHandle: 21,
			},

			RequestIdentifier: "req-groups",
		});

		expect(ResolvedCalls(Calls)).toContainEqual({
			RequestID: "req-shim",

			Result: null,
		});

		expect(ResolvedCalls(Calls)).toContainEqual({
			RequestID: "req-groups",

			Result: null,
		});

		expect(QuickDiff.addQuickDiffProvider).not.toHaveBeenCalled();

		expect(SCM.registerSCMProvider).not.toHaveBeenCalled();

		await Bridge.Emit("sky://scm/command", {
			Payload: { handle: 31, id: "git.q", op: "registerQuickDiffProvider" },

			RequestIdentifier: "req-quickdiff",
		});

		expect(ResolvedCalls(Calls)).toContainEqual({
			RequestID: "req-quickdiff",

			Result: true,
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:scm:quickDiff:register",
			),
		).toBe(true);

		await Bridge.Emit("sky://scm/command", {
			Payload: { op: "createSourceControlDiffInformation" },
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:scm:quickDiff:createDiffInformation",
			),
		).toBe(true);
	});

	it("Mountain refuses unknown provider handles with InvalidArgument", () => {
		for (const Marker of [
			'"Unknown source control provider handle: {}"',

			'ArgumentName:"ProviderHandle".into(),',
		]) {
			expect(SCMProvider, Marker).toContain(Marker);
		}
	});
});
