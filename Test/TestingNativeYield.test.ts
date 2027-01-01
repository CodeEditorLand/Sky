/**
 * # Sky/Test/TestingNativeYield.test.ts: testing bridge stock-ownership yield and strict ext-host callbacks.
 *
 * @module Test/TestingNativeYield
 *
 * ## Contract
 *
 * - Under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__` true), stock
 *   `MainThreadTesting` owns the workbench ext-host testing controller, the
 *   cancel listener, result/profile forwarders, controller/diff publication,
 *   profile mutations and the legacy `test.poll` loop: `InstallTests` registers
 *   none of them and only keeps the DOM relays and Mountain TestProvider mirror.
 * - Outside native RPC, the ext-host followup callbacks reject with an explicit
 *   Error when the `cocoon:request` fails instead of returning an empty result.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses fake workbench services and fake host invoke; no live Mountain or
 *   Cocoon process is executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallTests, {
	ResetTestsSession,
} from "../Source/Function/Sky/Bridge/InstallTests.js";
import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(async () => undefined),
}));

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const CreateServices = () => {
	const TestService = {
		onDidCancelTestRun: vi.fn(() => ({ dispose: vi.fn() })),

		publishDiff: vi.fn(),

		registerExtHost: vi.fn(() => ({ dispose: vi.fn() })),

		registerTestController: vi.fn(() => ({ dispose: vi.fn() })),
	};

	const TestProfileService = {
		addProfile: vi.fn(),

		getControllerProfiles: vi.fn(() => []),

		getGroupDefaultProfiles: vi.fn(() => []),

		onDidChange: vi.fn(() => ({ dispose: vi.fn() })),

		removeProfile: vi.fn(),

		updateProfile: vi.fn(),
	};

	const TestResultService = {
		createLiveResult: vi.fn(),

		getResult: vi.fn(),

		onResultsChanged: vi.fn(() => ({ dispose: vi.fn() })),
	};

	const Services: Record<string, unknown> = {
		Range: class FakeRange {},

		TestProfileService,

		TestResultService,

		TestService,

		URI: { parse: vi.fn((Value: string) => ({ toString: () => Value })) },

		VSBuffer: {
			fromString: vi.fn((Value: string) => ({ text: Value })),

			wrap: vi.fn((Value: Uint8Array) => ({ bytes: Value })),
		},
	};

	return { Services, TestProfileService, TestResultService, TestService };
};

afterEach(() => {
	delete Global.__LAND_EXTHOST_NATIVE_RPC__;

	ResetTestsSession();

	InstallFakeServices(null);
});

describe("Sky testing bridge native yield", () => {
	it("yields ext-host callbacks, cancel, forwarders, controllers, diffs, profiles and polling to stock MainThreadTesting", async () => {
		InstallFakeDOM();

		const { Services, TestProfileService, TestResultService, TestService } =
			CreateServices();

		InstallFakeServices(Services);

		const Polls: unknown[] = [];

		(globalThis as any).__LAND_HOST__ = {
			Invoke: vi.fn((Command: string, Args: any) => {
				if (
					Command === "MountainIPCInvoke" &&
					Args?.method === "cocoon:request" &&
					Args.params?.[0] === "test.poll"
				) {
					Polls.push(Args);
				}

				return Promise.resolve(undefined);
			}),
		};

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		const Bridge = CreateFakeBridge();

		await InstallTests({ Register: Bridge.Register });

		await Flush(4);

		await Bridge.Emit("sky://tests/controller-created", {
			capabilities: 6,

			controllerID: "native-controller",

			label: "Native",
		});

		await Bridge.Emit("sky://tests/profile", {
			profile: {
				controllerId: "native-controller",

				label: "Run",

				profileId: 1,
			},
		});

		await Bridge.Emit("sky://tests/profile-updated", {
			controllerID: "native-controller",

			profileID: 1,

			update: { label: "Updated" },
		});

		await Bridge.Emit("sky://tests/profile-removed", {
			controllerID: "native-controller",

			profileID: 1,
		});

		await Bridge.Emit("sky://tests/diff", {
			controllerID: "native-controller",

			diff: [],
		});

		await Flush(4);

		expect(TestService.registerExtHost).not.toHaveBeenCalled();

		expect(TestService.onDidCancelTestRun).not.toHaveBeenCalled();

		expect(TestService.registerTestController).not.toHaveBeenCalled();

		expect(TestService.publishDiff).not.toHaveBeenCalled();

		expect(TestResultService.onResultsChanged).not.toHaveBeenCalled();

		expect(TestProfileService.onDidChange).not.toHaveBeenCalled();

		expect(TestProfileService.addProfile).not.toHaveBeenCalled();

		expect(TestProfileService.updateProfile).not.toHaveBeenCalled();

		expect(TestProfileService.removeProfile).not.toHaveBeenCalled();

		expect(Polls.length).toBe(0);
	});

	it("rejects ext-host followup callbacks when the Cocoon request fails", async () => {
		InstallFakeDOM();

		const { Services, TestService } = CreateServices();

		InstallFakeServices(Services);

		(globalThis as any).__LAND_HOST__ = {
			Invoke: vi.fn((Command: string, Args: any) => {
				if (
					Command === "MountainIPCInvoke" &&
					Args?.method === "cocoon:request" &&
					String(Args.params?.[0]).startsWith("ExtHostTesting$")
				) {
					return Promise.reject(new Error("bridge down"));
				}

				return Promise.resolve(undefined);
			}),
		};

		const Bridge = CreateFakeBridge();

		await InstallTests({ Register: Bridge.Register });

		await Flush(2);

		expect(TestService.registerExtHost).toHaveBeenCalledTimes(1);

		const Proxy = TestService.registerExtHost.mock.calls[0]?.[0];

		await expect(Proxy.provideTestFollowups({}, {})).rejects.toThrow(
			/provideTestFollowups failed/,
		);

		await expect(Proxy.executeTestFollowup(1)).rejects.toThrow(
			/executeTestFollowup failed/,
		);

		await expect(
			Proxy.getTestsRelatedToCode(
				{ toJSON: () => ({ path: "/a.ts", scheme: "file" }) },

				{ column: 1, lineNumber: 1 },

				{},
			),
		).rejects.toThrow(/getTestsRelatedToCode failed/);
	});
});
