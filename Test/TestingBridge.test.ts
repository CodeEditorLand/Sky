/**
 * # Sky/Test/TestingBridge.test.ts: upstream-shaped testing bridge behavior.
 *
 * @module Test/TestingBridge
 *
 * ## Contract
 *
 * - Upstream `ITestRunProfile` (`controllerId`/numeric `profileId`) and legacy
 *   Mountain (`controllerID`/`profileID`) profiles register, update and remove
 *   through the workbench `ITestProfileService`.
 * - Upstream `ITestItem.Serialized`/`ITestItemUpdate.Serialized` (`extId`) and
 *   `TestRunUpdate` (`testId`) shapes revive to the workbench test service and
 *   live result (`addTestChainToRun`, `updateState`, `appendMessage`,
 *   `appendOutput`, `markComplete`).
 * - `$updateController` label/capability patches reach the registered adapter
 *   observables; workbench default-profile and result forwarding uses numeric
 *   profile ids and upstream `controllerId`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses fake workbench services and fake host invoke; no live Mountain,
 *   Cocoon or Vine RPC.
 */

import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(async () => undefined),
}));

import InstallTests from "../Source/Function/Sky/Bridge/InstallTests.js";

import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Controllers = new Map<string, any>();

const LiveResults = new Map<string, any>();

const PendingPolls: Array<(Value: any) => void> = [];

const Calls: Array<{ Command: string; Args: any }> = [];

let ProfileChangeListener: (() => void) | undefined;

let ResultChangeListener: ((Event: any) => void) | undefined;

let GroupDefaults: any[] = [];

const TestService = {

	onDidCancelTestRun: vi.fn(() => ({ dispose: vi.fn() })),

	publishDiff: vi.fn(),

	registerExtHost: vi.fn(() => ({ dispose: vi.fn() })),

	registerTestController: vi.fn((ID: string, Controller: any) => {
		Controllers.set(ID, Controller);

		return { dispose: vi.fn() };
	}),
};

const TestProfileService = {

	addProfile: vi.fn(),

	getControllerProfiles: vi.fn(() => []),

	getGroupDefaultProfiles: vi.fn((Group: number) =>
		Group === 2 ? GroupDefaults : [],
	),

	onDidChange: vi.fn((Listener: () => void) => {
		ProfileChangeListener = Listener;

		return { dispose: vi.fn() };
	}),

	removeProfile: vi.fn(),

	updateProfile: vi.fn(),
};

const TestResultService = {

	createLiveResult: vi.fn((Request: any) => {
		const Result: any = {
			addTask: vi.fn((Task: any) => {
				Result.tasks.push({ ...Task });
			}),

			addTestChainToRun: vi.fn(),

			appendMessage: vi.fn(),

			appendOutput: vi.fn(),

			completedAt: undefined,

			getStateById: vi.fn((ID: string) => {
				return ID.includes("testA")

					? { item: { extId: ID } }

					: undefined;
			}),

			markComplete: vi.fn(),

			markTaskComplete: vi.fn(),

			tasks: [],

			updateState: vi.fn(),
		};

		LiveResults.set(Request.id, Result);

		return Result;
	}),

	getResult: vi.fn((ID: string) => LiveResults.get(ID)),

	onResultsChanged: vi.fn((Listener: (Event: any) => void) => {
		ResultChangeListener = Listener;

		return { dispose: vi.fn() };
	}),
};

const Services: Record<string, unknown> = {

	Range: class FakeRange {
		constructor(
			public startLineNumber: number,

			public startColumn: number,

			public endLineNumber: number,

			public endColumn: number,
		) {}
	},

	TestProfileService,

	TestResultService,

	TestService,

	URI: {
		parse: vi.fn((Value: string) => ({ toString: () => Value })),
	},

	VSBuffer: {
		fromString: vi.fn((Value: string) => ({ text: Value })),

		wrap: vi.fn((Value: Uint8Array) => ({ bytes: Value })),
	},
};

const Bridge = CreateFakeBridge();

const Invoke = vi.fn((Command: string, Args: any) => {
	Calls.push({ Args, Command });

	if (Command === "MountainIPCInvoke" && Args?.method === "cocoon:request") {
		const Method = Args.params?.[0];

		if (Method === "test.poll") {
			return new Promise((Resolve) => {
				PendingPolls.push(Resolve);
			});
		}

		return Promise.resolve({});
	}

	if (Command === "DispatchFrontendCommand") {
		return Promise.resolve({ cancelled: [], notified: true });
	}

	return Promise.resolve(undefined);
});

const PushPoll = async (Events: any[]) => {

	const Resolve = PendingPolls.shift();

	if (!Resolve) throw new Error("no pending test.poll request");

	Resolve({ events: Events });

	await Flush(6);
};

const Notifications = () =>
	Calls.filter(
		(Call) =>
			Call.Command === "MountainIPCInvoke" &&
			Call.Args?.method === "cocoon:notify",
	).map((Call) => Call.Args.params);

const RegisterController = async (ID: string, Label = ID) => {

	await Bridge.Emit("sky://tests/controller-created", {
		capabilities: 6,
		controllerID: ID,
		label: Label,
	});

	return Controllers.get(ID);
};

beforeAll(async () => {
	InstallFakeDOM();

	InstallFakeServices(Services);

	(globalThis as any).__LAND_HOST__ = { Invoke };

	await InstallTests({ Register: Bridge.Register });

	await Flush(4);

	expect(PendingPolls.length).toBeGreaterThan(0);
});

describe("Sky testing bridge upstream shapes", () => {
	it("updates controller label and capabilities from $updateController", async () => {
		const Controller = await RegisterController("rust-controller", "Rust");

		const LabelChanges: string[] = [];

		const CapabilityChanges: number[] = [];

		Controller.label.onDidChange((Value: string) =>
			LabelChanges.push(Value),
		);

		Controller.capabilities.onDidChange((Value: number) =>
			CapabilityChanges.push(Value),
		);

		await PushPoll([
			{
				controllerID: "rust-controller",
				kind: "controller-updated",
				patch: { capabilities: 4, label: "Rust Tests" },
			},
		]);

		expect(Controller.label.get()).toBe("Rust Tests");

		expect(Controller.capabilities.get()).toBe(4);

		expect(LabelChanges).toEqual(["Rust Tests"]);

		expect(CapabilityChanges).toEqual([4]);
	});

	it("registers, updates and removes upstream and Mountain profile shapes", async () => {
		const Controller = await RegisterController("rust-profile");

		TestProfileService.addProfile.mockClear();

		await Bridge.Emit("sky://tests/profile", {
			profile: {
				controllerId: "rust-profile",
				group: 2,
				hasConfigurationHandler: true,
				isDefault: true,
				label: "Run",
				profileId: 7,
				supportsContinuousRun: false,
				tag: null,
			},
		});

		expect(TestProfileService.addProfile).toHaveBeenCalledTimes(1);

		expect(TestProfileService.addProfile.mock.calls[0][0]).toBe(Controller);

		expect(TestProfileService.addProfile.mock.calls[0][1]).toMatchObject({
			controllerId: "rust-profile",
			isDefault: true,
			label: "Run",
			profileId: 7,
		});

		TestProfileService.addProfile.mockClear();

		await PushPoll([
			{
				kind: "profile",
				profile: {
					controllerId: "rust-profile",
					group: 4,
					hasConfigurationHandler: false,
					isDefault: false,
					label: "Debug",
					profileId: 8,
					supportsContinuousRun: true,
					tag: null,
				},
			},
		]);

		expect(TestProfileService.addProfile).toHaveBeenCalledTimes(1);

		expect(TestProfileService.addProfile.mock.calls[0][1]).toMatchObject({
			controllerId: "rust-profile",
			profileId: 8,
			supportsContinuousRun: true,
		});

		await Bridge.Emit("sky://tests/profile-updated", {
			controllerId: "rust-profile",
			profileId: 7,
			update: { label: "Run Tests" },
		});

		expect(TestProfileService.updateProfile).toHaveBeenCalledWith(
			"rust-profile",

			7,

			{ label: "Run Tests" },
		);

		await Bridge.Emit("sky://tests/profile-removed", {
			controllerId: "rust-profile",
			profileId: 7,
		});

		expect(TestProfileService.removeProfile).toHaveBeenCalledWith(
			"rust-profile",

			7,
		);

		await PushPoll([
			{
				controllerID: "rust-profile",
				kind: "remove-profile",
				profileID: 8,
			},
		]);

		expect(TestProfileService.removeProfile).toHaveBeenCalledWith(
			"rust-profile",

			8,
		);
	});

	it("revives upstream extId discovery diffs for ITestService.publishDiff", async () => {
		await RegisterController("rust-diff");

		TestService.publishDiff.mockClear();

		const ExtID = "rust-diff\u0000suite\u0000testA";

		await Bridge.Emit("sky://tests/diff", {
			controllerID: "rust-diff",
			diff: [
				{
					item: {
						expand: 0,
						item: {
							busy: false,
							description: null,
							error: null,
							extId: ExtID,
							label: "testA",
							range: null,
							sortText: null,
							tags: [],
							uri: undefined,
						},
					},
					op: 0,
				},
				{
					item: {
						expand: 2,
						extId: ExtID,
						item: { label: "renamed" },
					},
					op: 1,
				},
			],
		});

		expect(TestService.publishDiff).toHaveBeenCalledTimes(1);

		const [ControllerID, Diff] = TestService.publishDiff.mock
			.calls[0] as any;

		expect(ControllerID).toBe("rust-diff");

		expect(Diff[0].op).toBe(0);

		expect(Diff[0].item.controllerID).toBe("rust-diff");

		expect(Diff[0].item.item.extId).toBe(ExtID);

		expect(Diff[1].op).toBe(1);

		expect(Diff[1].item.extId).toBe(ExtID);

		expect(Diff[1].item.item.label).toBe("renamed");
	});

	it("applies upstream testId/extId run updates to the live result", async () => {
		await RegisterController("rust-run");

		const ExtID = "rust-run\u0000suite\u0000testA";

		await Bridge.Emit("sky://tests/run-started", {
			controllerID: "rust-run",
			id: "test-run-41",
			include: ["rust-run\u0000suite"],
			profileId: "7",
			runId: "test-run-41",
		});

		const Result = LiveResults.get("test-run-41");

		expect(Result).toBeDefined();

		expect(TestResultService.createLiveResult).toHaveBeenCalledWith(
			expect.objectContaining({
				controllerId: "rust-run",
				id: "test-run-41",
				profile: { group: 2, id: 7 },
			}),
		);

		await Bridge.Emit("sky://tests/run-updated", {
			controllerID: "rust-run",
			runId: "test-run-41",
			updates: [
				{
					tests: [
						{
							busy: false,
							description: null,
							error: null,
							extId: ExtID,
							label: "testA",
							range: null,
							sortText: null,
							tags: [],
							uri: undefined,
						},
					],
					type: "tests",
				},
				{
					duration: 12,
					state: 3,
					taskId: "run",
					testId: ExtID,
					type: "state",
				},
				{
					messages: [{ message: "boom", type: 0 }],
					taskId: "run",
					testId: ExtID,
					type: "messages",
				},
				{
					output: "hello from test",
					taskId: "run",
					testId: ExtID,
					type: "output",
				},
			],
		});

		expect(Result.addTestChainToRun).toHaveBeenCalledWith(
			"rust-run",

			[expect.objectContaining({ extId: ExtID, label: "testA" })],
		);

		expect(Result.addTask).toHaveBeenCalledWith(
			expect.objectContaining({ ctrlId: "rust-run", id: "run" }),
		);

		expect(Result.updateState).toHaveBeenCalledWith(ExtID, "run", 3, 12);

		expect(Result.appendMessage).toHaveBeenCalledWith(
			ExtID,

			"run",

			expect.objectContaining({ message: "boom", type: 0 }),
		);

		expect(Result.appendOutput).toHaveBeenCalledWith(
			expect.objectContaining({ text: "hello from test" }),

			"run",

			undefined,

			ExtID,
		);

		await Bridge.Emit("sky://tests/run-ended", {
			controllerID: "rust-run",
			results: {
				[ExtID]: {
					duration: 12,
					state: 3,
					taskId: "run",
					testID: ExtID,
				},
			},
			runId: "test-run-41",
			status: "passed",
		});

		expect(Result.markComplete).toHaveBeenCalledTimes(1);
	});

	it("forwards numeric default profiles and workbench results to Cocoon", async () => {
		await RegisterController("rust-forward");

		GroupDefaults = [
			{ controllerId: "rust-forward", profileId: 7 },
			{ controllerId: "rust-forward", profileId: 9 },
		];

		ProfileChangeListener?.();

		await Flush(2);

		const ProfileNotifications = Notifications().filter(
			([Method]: any) =>
				Method === "ExtHostTesting$setDefaultRunProfiles",
		);

		expect(ProfileNotifications.length).toBeGreaterThan(0);

		expect(ProfileNotifications.at(-1)[1]).toEqual([
			{ "rust-forward": [7, 9] },
		]);

		ResultChangeListener?.({
			completed: {
				toJSONWithMessages: () => ({
					completedAt: 1,
					id: "workbench-run-1",
					items: [],
					name: "Workbench run",
					request: {},
					tasks: [],
				}),
			},
		});

		const ResultNotifications = Notifications().filter(
			([Method]: any) => Method === "ExtHostTesting$publishTestResults",
		);

		expect(ResultNotifications.length).toBeGreaterThan(0);

		expect(ResultNotifications.at(-1)[1][0].id).toBe("workbench-run-1");
	});
});
