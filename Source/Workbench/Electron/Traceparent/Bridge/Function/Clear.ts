/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Function/Clear.ts: clears the registered trace context.
 *
 * @module Traceparent/Bridge/Function/Clear
 */

import CurrentContext from "../State/CurrentContext.js";

/**
 * Clear the registered context so a later untraced event does not inherit the
 * previous handler's trace ID. No-op outside dev.
 */
export default (): void => {

	if (!import.meta.env.DEV) return;

	CurrentContext.Current = undefined;
};
