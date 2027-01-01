/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenRangeKey.ts: builds the range semantic-token cache key for a document range.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenRangeKey
 */

import SemanticTokenRangePositions from "./SemanticTokenRangePositions.js";

/** The range semantic-token cache key for a document range. */
export default (URI: string, Range: any): string => {
	const Positions = SemanticTokenRangePositions(Range);

	return (
		`range|${URI}|${Positions.start.line}:${Positions.start.character}` +
		`:${Positions.end.line}:${Positions.end.character}`
	);
};
