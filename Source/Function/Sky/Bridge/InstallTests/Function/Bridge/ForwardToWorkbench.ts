/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/ForwardToWorkbench.ts: forwards lifecycle data to the workbench `ITestService` when available
 *
 * @module Bridge/InstallTests/Function/Bridge/ForwardToWorkbench
 */

import GetTestService from "../Service/GetTestService.js";

/**
 * Forward test lifecycle data to `ITestService` if available. Wraps
 * every method call in try/catch so one bad shape doesn't silence the
 * rest of the bridge.
 */
const ForwardToWorkbench = (Method: string, Args: any[]): void => {
	const Svc = GetTestService();

	if (!Svc) return;

	try {
		const MethodName = Svc[Method];

		if (typeof MethodName === "function") {
			MethodName.apply(Svc, Args);
		}
	} catch {
		/* swallow - service method may not exist or shape may differ */
	}
};

export default ForwardToWorkbench;
