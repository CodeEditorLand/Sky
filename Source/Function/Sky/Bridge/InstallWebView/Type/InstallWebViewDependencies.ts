/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Type/InstallWebViewDependencies.ts: install-time dependencies supplied by the Sky bridge installer.
 *
 * @module Bridge/InstallWebView/Type/InstallWebViewDependencies
 */

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallWebViewDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	/** Apply one webview HTML string to the parked workbench webview or view. */
	ApplyHTMLToWebView: (view: any, html: string) => string;

	/** Invoke one Mountain Tauri command. */
	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}
