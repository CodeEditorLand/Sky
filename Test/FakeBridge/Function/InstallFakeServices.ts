/**
 * # Sky/Test/FakeBridge/Function/InstallFakeServices.ts: writes or clears the `__CEL_SERVICES__` bag.
 *
 * @module Test/FakeBridge/Function/InstallFakeServices
 */

/** Write (or clear) the `__CEL_SERVICES__` bag on both global and window. */
export default (Services: Record<string, unknown> | null): void => {

	const Global = globalThis as any;

	if (Services === null) {
		delete Global.__CEL_SERVICES__;

		if (Global.window) delete Global.window.__CEL_SERVICES__;

		return;
	}

	Global.__CEL_SERVICES__ = Services;

	if (Global.window) Global.window.__CEL_SERVICES__ = Services;
};
