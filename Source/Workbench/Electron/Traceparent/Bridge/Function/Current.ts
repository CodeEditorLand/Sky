/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Function/Current.ts: reads the registered trace context.
 *
 * @module Traceparent/Bridge/Function/Current
 */

import CurrentContext from "../State/CurrentContext.js";

import type TraceContext from "../Type/TraceContext.js";

/**
 * Read the context registered by the most recent `ConsumeFromPayload`; returns
 * `undefined` outside dev or when nothing has been registered.
 */
export default (): TraceContext | undefined => {

	if (!import.meta.env.DEV) return undefined;

	return CurrentContext.Current;
};
