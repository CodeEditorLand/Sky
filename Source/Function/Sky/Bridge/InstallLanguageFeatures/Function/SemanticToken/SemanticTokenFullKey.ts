/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenFullKey.ts: builds the full-document semantic-token cache key.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenFullKey
 */

/** The full-document semantic-token cache key. */
export default (URI: string): string => `full|${URI}`;
