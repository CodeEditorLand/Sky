/**
 * # Sky/Test/TestingBridgeReadiness.test.ts: testing bridge waits for services.
 *
 * @module Test/TestingBridgeReadiness
 *
 * ## Contract
 *
 * - Controller/profile/run events emitted before `__CEL_SERVICES__.TestService`
 *   exists are queued, not dropped, and replay on `cel:services-ready`.
 * - `test.poll` starts only after the testing service bag is populated.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses fake workbench services and fake host invoke; no live Mountain.
 */

import { beforeAll, describe, expect, it, vi } from "vitest";

import InstallTests from "../Source/Function/Sky/Bridge/InstallTests.js";

import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(async () => undefined),
}));

const PendingPolls: Array<(Value: any) => void> = [];

const TestService = {

	onDidCancelTestRun: vi.fn(() => ({ dispose: vi.fn() })),

	publishDiff: vi.fn(),

	registerExtHost: vi.fn(() => ({ dispose: vi.fn() })),

	registerTestController: vi.fn(() => ({ dispose: vi.fn() })),
};

const Services: Record<string, unknown> = {

	Range: class FakeRange {},

	TestProfileService: {
		addProfile: vi.fn(),

		getControllerProfiles: vi.fn(() => []),

		getGroupDefaultProfiles: vi.fn(() => []),

		onDidChange: vi.fn(() => ({ dispose: vi.fn() })),

		removeProfile: vi.fn(),

		updateProfile: vi.fn(),
	},

	TestResultService: {
		createLiveResult: vi.fn(),

		getResult: vi.fn(),

		onResultsChanged: vi.fn(() => ({ dispose: vi.fn() })),
	},

	TestService,

	URI: { parse: vi.fn((Value: string) => ({ toString: () => Value })) },

	VSBuffer: {
		fromString: vi.fn((Value: string) => ({ text: Value })),

		wrap: vi.fn((Value: Uint8Array) => ({ bytes: Value })),
	},
};

const Bridge = CreateFakeBridge();

beforeAll(async () => {
	InstallFakeDOM();

	InstallFakeServices(null);

	(globalThis as any).__LAND_HOST__ = {
		Invoke: vi.fn((Command: string, Args: any) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:request" &&
				Args.params?.[0] === "test.poll"
			) {
				return new Promise((Resolve) => PendingPolls.push(Resolve));
			}

			return Promise.resolve(undefined);
		}),
	};

	await InstallTests({ Register: Bridge.Register });
});

describe("Sky testing bridge readiness", () => {
	it("queues controller events until services are ready and then polls", async () => {
		await Bridge.Emit("sky://tests/controller-created", {
			capabilities: 6,
			controllerID: "rust-ready",
			label: "Rust",
		});

		expect(TestService.registerTestController).not.toHaveBeenCalled();

		expect(PendingPolls.length).toBe(0);

		InstallFakeServices(Services);

		window.dispatchEvent(new CustomEvent("cel:services-ready"));

		await Flush(8);

		expect(TestService.registerTestController).toHaveBeenCalledWith(
			"rust-ready",

			expect.objectContaining({
				id: "rust-ready",
				label: expect.objectContaining({ get: expect.any(Function) }),
			}),
		);

		expect(PendingPolls.length).toBeGreaterThan(0);
	});
});
