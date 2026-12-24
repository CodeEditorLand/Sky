/**
 * # Sky/Source/Function/CSP.ts: thin router over the shared Content-Security-Policy builder.
 *
 * @module Sky/CSP
 *
 * ## Contract
 *
 * - `ContentSecurityPolicyConfiguration` (from
 *   `CSP/Value/ContentSecurityPolicyConfiguration.ts`): the one directive
 *   table every Sky shell page renders.
 * - `BuildContentSecurityPolicy(Configuration?) -> string` (from
 *   `CSP/Function/BuildContentSecurityPolicy.ts`): serialises the table into
 *   a CSP header value; `true` emits a bare directive, a non-empty array
 *   emits `directive value...`, and `false` / `null` / `undefined`
 *   directives are omitted.
 * - `ContentSecurityPolicy` (from `CSP/Value/ContentSecurityPolicy.ts`): the
 *   pre-built value used by `pages/index.astro` and
 *   `Shell/{Browser,BrowserProxy,Electron,Mountain}.astro`.
 *
 * ## Limits
 *
 * - Does not validate directive names or sources; it only serialises the
 *   table it is given.
 * - Trusted-types list is the union of every shell's required policies; it is
 *   intentionally shared so all pages emit the same policy.
 */

export type { default as ContentSecurityPolicyDirective } from "./CSP/Type/ContentSecurityPolicyDirective.js";

export type { default as ContentSecurityPolicyTable } from "./CSP/Type/ContentSecurityPolicyTable.js";

export { default as ContentSecurityPolicyConfiguration } from "./CSP/Value/ContentSecurityPolicyConfiguration.js";

export { default as BuildContentSecurityPolicy } from "./CSP/Function/BuildContentSecurityPolicy.js";

export { default as ContentSecurityPolicy } from "./CSP/Value/ContentSecurityPolicy.js";
