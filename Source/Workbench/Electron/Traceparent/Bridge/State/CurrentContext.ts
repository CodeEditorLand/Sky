/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/State/CurrentContext.ts: context registered by the most recent successful `ConsumeFromPayload`.
 *
 * @module Traceparent/Bridge/State/CurrentContext
 */

import type TraceContext from "../Type/TraceContext.js";

/** Context registered by the most recent successful `ConsumeFromPayload`. */
const CurrentContext: { Current: TraceContext | undefined } = {

	Current: undefined,
};

export default CurrentContext;
