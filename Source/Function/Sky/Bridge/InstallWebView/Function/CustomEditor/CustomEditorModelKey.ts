/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/CustomEditorModelKey.ts: builds the model-manager key for one custom editor document.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/CustomEditorModelKey
 */

/** Builds the model-manager key for one custom editor document. */
export default (
	ResourceURI: string,

	ViewType: string,
): string => `${ResourceURI}@@@${ViewType}`;
