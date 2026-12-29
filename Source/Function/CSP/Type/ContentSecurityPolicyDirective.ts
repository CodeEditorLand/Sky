/**
 * # Sky/Source/Function/CSP/Type/ContentSecurityPolicyDirective.ts: one CSP directive value.
 *
 * @module Function/CSP/Type/ContentSecurityPolicyDirective
 */

/** One directive value: bare flag, source list, or omitted. */
type ContentSecurityPolicyDirective =
	| readonly string[]
	| boolean
	| null
	| undefined;

export type { ContentSecurityPolicyDirective as default };
