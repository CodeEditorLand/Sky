/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Value/SemanticTokenLegend.ts: legend returned by both wildcard semantic-token providers.
 *
 * @module Bridge/InstallLanguageFeatures/Value/SemanticTokenLegend
 */

import CanonicalTokenModifiers from "./CanonicalTokenModifiers.js";

import CanonicalTokenTypes from "./CanonicalTokenTypes.js";

/** The legend returned by both wildcard semantic-token providers. */
export default {
	tokenModifiers: [...CanonicalTokenModifiers],

	tokenTypes: [...CanonicalTokenTypes],
};
