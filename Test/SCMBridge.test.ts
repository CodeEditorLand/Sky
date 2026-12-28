/**
 * # Sky/Test/SCMBridge.test.ts: behavior tests for the SCM bridge installer.
 *
 * @module Test/SCMBridge
 *
 * ## Contract
 *
 * - `InstallSCM` registers the SCM lifecycle channels and `sky://scm/command`.
 * - `sky://scm/register` relays `cel:scm:register`, registers a workbench SCM
 *   provider through `__CEL_SERVICES__.SCM.registerSCMProvider` and resolves a
 *   round-trip request through `ResolveUIRequest`.
 * - `sky://scm/command` `updateSourceControl` with `hasQuickDiffProvider` /
 *   `hasSecondaryQuickDiffProvider` registers `kind: "primary"` and
 *   `kind: "secondary"` providers with `IQuickDiffService`; their
 *   `getOriginalResource` forwards `cocoon:request`
 *   `scm.provideOriginalResource` / `scm.provideSecondaryOriginalResource` and
 *   revives the returned URI; unregistering the provider disposes both.
 * - `sky://scm/provider/changed` on an `active: true` selection event applies
 *   a changed input-box value through `ITextModel.applyEdits` (preserving the
 *   undo stack), updates `input.visible`/`input.enabled`, and the repository
 *   `input.onDidChange` reports the value through the
 *   `$scm:onInputBoxValueChange` effect; every provider-change payload also
 *   relays `cel:scm:provider:changed` even when its handle is unknown.
 * - Mountain refuses unknown source-control provider handles with
 *   `InvalidArgument` (cross-package contract check; Mountain is not executed
 *   from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake workbench SCM service returns one repository and does not run
 *   the real SCM viewlet.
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
	Flush,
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

/** Build the fake workbench SCM service bag and capture repository hooks. */
const BuildSCMServices = () => {
	const InputModel = {
		applyEdits: vi.fn(),

		getLineCount: vi.fn(() => 1),

		getLineMaxColumn: vi.fn(() => 4),

		getValue: vi.fn(() => "old"),

		setValue: vi.fn(),
	};

	let OnInputChange: ((Event: any) => void) | undefined;

	const Repository: any = {
		dispose: vi.fn(),

		input: {
			enabled: true,

			onDidChange: vi.fn((Handler: (Event: any) => void) => {
				OnInputChange = Handler;

				return { dispose: vi.fn() };
			}),

			value: "",

			visible: true,
		},

		onDidChangeSelection: vi.fn(() => ({ dispose: vi.fn() })),
	};

	const PrimaryDisposable = { dispose: vi.fn() };

	const SecondaryDisposable = { dispose: vi.fn() };

	const QuickDiff = {
		addQuickDiffProvider: vi
			.fn()
			.mockReturnValueOnce(PrimaryDisposable)
			.mockReturnValueOnce(SecondaryDisposable),
	};

	const SCM = { registerSCMProvider: vi.fn(() => Repository) };

	const Services: Record<string, unknown> = {
		Emitter: FakeEmitter,

		Models: {
			createModel: vi.fn(() => InputModel),

			getModel: vi.fn(() => null),
		},

		QuickDiff,

		SCM,

		URI: CreateFakeURI(),
	};

	return {
		InputModel,

		OnInputChange: () => OnInputChange,

		PrimaryDisposable,

		QuickDiff,

		Repository,

		SCM,

		SecondaryDisposable,

		Services,
	};
};

const MethodCalls = (Calls: any[], Method: string): any[] =>
	Calls.filter(
		(Call) =>
			Call.Command === "MountainIPCInvoke" &&
			Call.Args?.method === Method,
	).map((Call) => Call.Args);

describe("Sky SCM bridge behavior", () => {
	it("registers the SCM channels and relays register through the workbench service", async () => {
		const { Dispatched, Document } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { Repository, SCM, Services } = BuildSCMServices();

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

		expect(SCM.registerSCMProvider).toHaveBeenCalledTimes(1);

		expect(SCM.registerSCMProvider.mock.calls[0]![0]).toMatchObject({
			id: "scm11",

			label: "Git (w)",

			providerId: "git",
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:scm:register",
			),
		).toBe(true);

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "ResolveUIRequest" &&
					Call.Args.RequestID === "req-register" &&
					Call.Args.Result === true,
			),
		).toBe(true);

		expect(Repository.input.onDidChange).toHaveBeenCalledTimes(1);
	});

	it("registers primary and secondary quick-diff providers and forwards their originals", async () => {
		InstallFakeDOM();

		const { Calls } = InstallFakeTauri((Command, Args) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:request" &&
				(Args.params?.[0] === "scm.provideOriginalResource" ||
					Args.params?.[0] === "scm.provideSecondaryOriginalResource")
			) {
				return { path: "/original.ts", scheme: "file" };
			}

			return undefined;
		});

		const { PrimaryDisposable, QuickDiff, SecondaryDisposable, Services } =
			BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/register", {
			Payload: {
				handle: 12,

				label: "Git",

				rootUri: "file:///w",

				scmID: "git",
			},
		});

		await Bridge.Emit("sky://scm/command", {
			Payload: {
				features: {
					hasQuickDiffProvider: true,

					hasSecondaryQuickDiffProvider: true,

					quickDiffLabel: "Primary Q",

					secondaryQuickDiffLabel: "Secondary Q",
				},

				op: "updateSourceControl",

				scmHandle: 12,
			},

			RequestIdentifier: "req-update",
		});

		expect(QuickDiff.addQuickDiffProvider).toHaveBeenCalledTimes(2);

		const Primary = QuickDiff.addQuickDiffProvider.mock.calls[0]![0];

		const Secondary = QuickDiff.addQuickDiffProvider.mock.calls[1]![0];

		expect(Primary).toMatchObject({
			id: "git.quickDiffProvider",

			kind: "primary",

			label: "Primary Q",
		});

		expect(Secondary).toMatchObject({
			id: "git.secondaryQuickDiffProvider",

			kind: "secondary",

			label: "Secondary Q",
		});

		expect(
			(
				await Primary.getOriginalResource({
					path: "/a.ts",

					scheme: "file",
				})
			).path,
		).toBe("/original.ts");

		expect(
			MethodCalls(Calls, "cocoon:request").some(
				(Call) =>
					Call.params[0] === "scm.provideOriginalResource" &&
					Call.params[1].handle === 12,
			),
		).toBe(true);

		expect(
			(
				await Secondary.getOriginalResource({
					path: "/a.ts",

					scheme: "file",
				})
			).path,
		).toBe("/original.ts");

		expect(
			MethodCalls(Calls, "cocoon:request").some(
				(Call) =>
					Call.params[0] === "scm.provideSecondaryOriginalResource" &&
					Call.params[1].handle === 12,
			),
		).toBe(true);

		await Bridge.Emit("sky://scm/unregister", {
			Payload: { handle: 12, scmID: "git" },
		});

		expect(PrimaryDisposable.dispose).toHaveBeenCalledTimes(1);

		expect(SecondaryDisposable.dispose).toHaveBeenCalledTimes(1);
	});

	it("applies an active input-box change through applyEdits and reports input changes", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { InputModel, OnInputChange, Repository, Services } =
			BuildSCMServices();

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/register", {
			Payload: {
				handle: 13,

				label: "Git",

				rootUri: "file:///w",

				scmID: "git",
			},
		});

		await Bridge.Emit("sky://scm/provider/changed", {
			Payload: {
				active: true,

				handle: 13,

				provider: {
					inputBox: {
						enabled: false,

						value: "new message",

						visible: false,
					},
				},
			},

			RequestIdentifier: "req-changed",
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:scm:provider:changed",
			),
		).toBe(true);

		await Bridge.Emit("sky://scm/provider/changed", {
			Payload: { handle: 999, provider: { count: 2 } },
		});

		expect(
			Dispatched.filter(
				(Event) => Event.Type === "cel:scm:provider:changed",
			),
		).toHaveLength(2);

		expect(InputModel.setValue).not.toHaveBeenCalled();

		expect(InputModel.applyEdits).toHaveBeenCalledTimes(1);

		expect(InputModel.applyEdits.mock.calls[0]![0]).toEqual([
			{
				forceMoveMarkers: true,

				range: {
					endColumn: 4,

					endLineNumber: 1,

					startColumn: 1,

					startLineNumber: 1,
				},

				text: "new message",
			},
		]);

		expect(Repository.input.visible).toBe(false);

		expect(Repository.input.enabled).toBe(false);

		OnInputChange()?.({ value: "typed value" });

		await Flush();

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "DispatchFrontendCommand" &&
					Call.Args.Command === "$scm:onInputBoxValueChange" &&
					Call.Args.Argument.handle === 13 &&
					Call.Args.Argument.value === "typed value",
			),
		).toBe(true);
	});

	it("keeps statusBarCommands across partial provider feature updates", async () => {
		InstallFakeDOM();

		InstallFakeTauri();

		const { SCM, Services } = BuildSCMServices();

		// Real workbench observables expose `set(value, tx)` and `read(reader)`;
		// the bridge must only clear `statusBarCommands` when a payload carries
		// the field explicitly.
		const Sets: unknown[][] = [];

		const ObservableValue = (Name: string, Initial: unknown) => {
			let Value = Initial;

			return {
				_name: Name,

				get: () => Value,

				read: () => Value,

				set: (Next: unknown) => {
					Value = Next;

					Sets.push(Next as unknown[]);
				},
			};
		};

		InstallFakeServices({ ...Services, ObservableValue });

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/register", {
			Payload: {
				handle: 21,

				label: "Git",

				rootUri: "file:///w",

				scmID: "git",
			},
		});

		const Provider = SCM.registerSCMProvider.mock.calls[0]![0] as any;

		const Commands = [
			{
				id: "git.checkout /1",

				title: "$(git-branch) main",

				tooltip: "main, Checkout Branch/Tag...",
			},
		];

		await Bridge.Emit("sky://scm/command", {
			Payload: {
				features: { statusBarCommands: Commands },

				handle: 21,

				op: "updateSourceControl",
			},
		});

		expect(Provider.statusBarCommands.read(undefined)).toEqual(Commands);

		// The git extension follows the command list with unrelated partial
		// patches (`count`, `contextValue`, `actionButton`, ...). Those omit
		// `statusBarCommands` and must not wipe it: doing so disposed the
		// `status.scm.0` entry and left the workbench without the Git status
		// bar item.
		await Bridge.Emit("sky://scm/command", {
			Payload: {
				features: { count: 4, contextValue: "git:repository" },

				handle: 21,

				op: "updateSourceControl",
			},
		});

		expect(Provider.statusBarCommands.read(undefined)).toEqual(Commands);

		expect(Provider.count.read(undefined)).toBe(4);

		expect(Provider.contextValue.read(undefined)).toBe("git:repository");

		// An explicitly empty list still clears the commands.
		await Bridge.Emit("sky://scm/command", {
			Payload: {
				features: { statusBarCommands: [] },

				handle: 21,

				op: "updateSourceControl",
			},
		});

		expect(Provider.statusBarCommands.read(undefined)).toEqual([]);

		expect(Sets.filter((Entry) => Array.isArray(Entry))).toEqual([
			Commands,

			[],
		]);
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
