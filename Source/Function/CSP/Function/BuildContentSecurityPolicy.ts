/**
 * # Sky/Source/Function/CSP/Function/BuildContentSecurityPolicy.ts: serialises one directive table into a CSP header value.
 *
 * @module Function/CSP/Function/BuildContentSecurityPolicy
 */

import ContentSecurityPolicyConfiguration from "../Value/ContentSecurityPolicyConfiguration.js";

import type ContentSecurityPolicyTable from "../Type/ContentSecurityPolicyTable.js";

/** Serialise one directive table into a CSP header value. */
export default (
	Configuration: ContentSecurityPolicyTable = ContentSecurityPolicyConfiguration,
): string => {

	const Policy: string[] = [];

	for (const Directive in Configuration) {
		if (Object.prototype.hasOwnProperty.call(Configuration, Directive)) {
			const Value = Configuration[Directive];

			if (Value === null || Value === undefined || Value === false) {
				continue;
			}

			if (Value === true) {
				Policy.push(Directive);
			} else if (Array.isArray(Value) && Value.length > 0) {
				Policy.push(`${Directive} ${Value.join(" ")}`);
			}
		}
	}

	return Policy.join("; ");
};
