/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/Invoke.ts: correlated Mountain invoke shared by every Sky bridge leaf.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/Invoke
 */

import CorrelateInvoke from "../../../Correlation/Function/CorrelateInvoke.js";
import Renderer from "../../../Value/Renderer.js";

// Every bridge module below receives this function as its `Invoke`
// dependency, so wrapping it here puts a correlation id on every
// `MountainIPCInvoke` the Sky tier sends - one place instead of twenty call
// sites. A caller that mints its own id (to cancel it) keeps it; see
// `Bridge/Correlation.ts`.
const Invoke = CorrelateInvoke(
	Renderer.Invoke as unknown as Parameters<typeof CorrelateInvoke>[0],
);

export default Invoke;
