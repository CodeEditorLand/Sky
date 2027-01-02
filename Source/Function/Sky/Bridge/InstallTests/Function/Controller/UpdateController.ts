/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/UpdateController.ts: applies a controller label or capability patch to the registered adapter observables
 *
 * @module Bridge/InstallTests/Function/Controller/UpdateController
 */

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/** Apply an ext-host `$updateController` label/capability patch to the adapter. */
const UpdateController = (ID: string, Patch: any): void => {
	if (!ID || !Patch || typeof Patch !== "object") return;

	const Adapter = TestsBridgeState.RegisteredAdapters.get(ID);

	if (!Adapter) return;

	if (typeof Patch.label === "string") {
		Adapter.labelObservable?.set(Patch.label);
	}

	if (
		typeof Patch.capabilities === "number" &&
		Number.isFinite(Patch.capabilities)
	) {
		Adapter.capabilitiesObservable?.set(Patch.capabilities);
	}
};

export default UpdateController;
