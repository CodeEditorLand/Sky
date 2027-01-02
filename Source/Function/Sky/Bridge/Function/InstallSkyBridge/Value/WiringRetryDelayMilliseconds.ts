/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/WiringRetryDelayMilliseconds.ts: delay between bounded wiring retry passes from the generated backoff policy.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/WiringRetryDelayMilliseconds
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

/** Delay between bounded wiring retry passes, from the generated backoff policy. */
const WIRING_RETRY_DELAY_MS =
	ResolveOperationClass("Bridge.WiringRetry").RetryMilliseconds;

export default WIRING_RETRY_DELAY_MS;
