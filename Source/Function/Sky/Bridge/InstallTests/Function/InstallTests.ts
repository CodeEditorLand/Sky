/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/InstallTests.ts: installs the testing bridge: probes services, starts the test poll and registers the guarded test channel handlers
 *
 * @module Bridge/InstallTests/Function/InstallTests
 */

import { SkyTestingAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import { HostInvoke } from "../../../../Polyfill/Host.js";

import { OnServicesReady } from "../../ServiceReadiness.js";

import type InstallTestsDependencies from "../Type/InstallTestsDependencies.js";

import ResetTestsSession from "./ResetTestsSession.js";

import ProbeTestService from "./Service/ProbeTestService.js";

import GetTestService from "./Service/GetTestService.js";

import RegisterExtHostTesting from "./ExtHost/RegisterExtHostTesting.js";

import RegisterCancelForwarder from "./ExtHost/RegisterCancelForwarder.js";

import RegisterWorkbenchForwarders from "./ExtHost/RegisterWorkbenchForwarders.js";

import RegisterTestChannels from "./Register/RegisterTestChannels.js";

import StartTestPolling from "./Poll/StartTestPolling.js";

/**
 * Stock `MainThreadTesting` receives raw ext-host test frames and owns test
 * controllers, diffs and runs in `ITestService`. Sky keeps `cel:tests:*` DOM
 * events and Mountain-native profile/callback paths, but does not register a
 * second controller or publish the same diff/run state. The yield decision is
 * the generated `SkyTestingAdapter.NativeExtensionHostOwns()` policy
 * consequence of the ownership rows (runtime native-RPC gate; non-native
 * shells keep the Sky controller/diff path).
 */
export default async (Dependencies: InstallTestsDependencies): Promise<void> => {
	const { Register, RegisterCleanup } = Dependencies;

	const Cleanup = (): void => ResetTestsSession();

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}

	ProbeTestService();

	RegisterExtHostTesting(GetTestService());

	RegisterCancelForwarder(GetTestService());

	RegisterWorkbenchForwarders(GetTestService());

	if (
		!SkyTestingAdapter.NativeExtensionHostOwns() &&
		typeof HostInvoke() === "function"
	) {
		let PollingStarted = false;

		const StartPollingWhenReady = (): void => {
			if (PollingStarted || !GetTestService()) return;

			PollingStarted = true;

			StartTestPolling();
		};

		if (GetTestService()) {
			StartPollingWhenReady();
		} else {
			OnServicesReady(StartPollingWhenReady, { Once: false });
		}
	}

	await RegisterTestChannels(Register);
};
