/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Type/PendingWebViewCreate.ts: one panel create descriptor kept while the workbench `openWebview` service is unavailable.
 *
 * @module Bridge/InstallWebView/Type/PendingWebViewCreate
 */

/** One panel create descriptor kept while the workbench `openWebview` service is unavailable. */
export default interface PendingWebViewCreate {
	Handle: string | number;

	ViewType: string;

	Title: string;

	IconPath: unknown;

	ExtensionOptions: Record<string, unknown>;

	PreserveFocus: boolean;

	ViewColumn: unknown;

	Origin: string;
}
