/**
 * # Sky/Source/Function/CSP/Value/ContentSecurityPolicy.ts: the pre-built policy value every Sky shell page renders.
 *
 * @module Function/CSP/Value/ContentSecurityPolicy
 */

import BuildContentSecurityPolicy from "../Function/BuildContentSecurityPolicy.js";

/** The pre-built policy value every Sky shell page renders. */
const ContentSecurityPolicy = BuildContentSecurityPolicy();

export default ContentSecurityPolicy;
