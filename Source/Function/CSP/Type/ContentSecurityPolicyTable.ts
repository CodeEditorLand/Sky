/**
 * # Sky/Source/Function/CSP/Type/ContentSecurityPolicyTable.ts: the directive table shared by every Sky page.
 *
 * @module Function/CSP/Type/ContentSecurityPolicyTable
 */

import type ContentSecurityPolicyDirective from "./ContentSecurityPolicyDirective.js";

/** The directive table shared by every Sky page. */
type ContentSecurityPolicyTable = Readonly<
	Record<string, ContentSecurityPolicyDirective>
>;

export type { ContentSecurityPolicyTable as default };
