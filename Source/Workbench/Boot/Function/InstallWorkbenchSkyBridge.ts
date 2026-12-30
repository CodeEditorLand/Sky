/**
 * # Sky/Source/Workbench/Boot/Function/InstallWorkbenchSkyBridge.ts: installs SkyBridge after the workbench has services.
 *
 * @module Workbench/Boot/Function/InstallWorkbenchSkyBridge
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import InstallWorkbenchHost from "./InstallWorkbenchHost.js";

import Mark from "./Mark.js";

import ResolveInstalledHost from "./ResolveInstalledHost.js";

import WaitForServices from "./WaitForServices.js";

import WaitForTauriInvoke from "./WaitForTauriInvoke.js";

/**
 * Install SkyBridge after the workbench has services. Waits for the host
 * invoke (Tauri globals only on a Tauri host) and `__CEL_SERVICES__` (with a
 * timeout fallback), marks the outcome and never rejects.
 */
export default async (
	Tag: string,

	TimeoutMs = ResolveOperationClass("Boot.ServiceReadiness")
		.TimeoutMilliseconds,
): Promise<void> => {

	await InstallWorkbenchHost();

	const Host = ResolveInstalledHost();

	if (!Host) {
		Mark(Tag, "skybridge:skipped");

		return;
	}

	if (Host.Kind === "TauriBridge") {
		if (typeof (await WaitForTauriInvoke(TimeoutMs)) !== "function") {
			Mark(Tag, "skybridge:skipped");

			return;
		}
	}

	await WaitForServices(TimeoutMs);

	try {
		const { default: InstallSkyBridge } =
			await import("../../../Function/Sky/Bridge/Function/InstallSkyBridge.js");

		await InstallSkyBridge();

		Mark(Tag, "skybridge:installed");
	} catch (Error) {
		Mark(Tag, "skybridge:error");

		try {
			console.warn(`[${Tag}] InstallSkyBridge failed:`, Error);
		} catch {
			/* console may be replaced */
		}
	}
};
