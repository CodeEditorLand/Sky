/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/ArrayOf.ts: reads an array result, accepting a wrapper object with one array key.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/ArrayOf
 */

/** Read an array result, accepting a wrapper object with one array key. */
export default (Response: any, Key?: string): any[] => {
	if (Array.isArray(Response)) return Response;

	if (Key && Array.isArray(Response?.[Key])) return Response[Key];

	return [];
};
