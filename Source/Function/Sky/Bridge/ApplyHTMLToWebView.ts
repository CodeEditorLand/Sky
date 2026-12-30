/**
 * # Element/Sky/Source/Function/Sky/Bridge/ApplyHTMLToWebView.ts: applies an HTML string to a parked workbench `WebviewView` or `WebviewPanel`.
 *
 * ## Contract
 *
 * - `ApplyHTMLToWebView(<ParkedView>, <HTMLString>) -> "method" | "setter" | "skipped"`: calls `ParkedView.webview.setHtml(<HTMLString>)` when it is a function and returns `"method"`; otherwise assigns `ParkedView.webview.html = <HTMLString>` and returns `"setter"`.
 * - Refuses to apply when `<ParkedView>` has no `webview`: returns `"skipped"` (mechanism: early return).
 *
 * ## Limits
 *
 * - Returns `"skipped"` when the setter throws; the caller sees only the strategy string, not the error.
 * - The property path exists for any parked view that exposes a settable `html`; `IOverlayWebview` panels and views take the `setHtml` method path.
 *
 * Because: stock VS Code's `IOverlayWebview` exposes `setHtml(html)` as a method, so assigning to `webview.html` is a silent no-op on the real workbench webview.
 */
/** Apply `<HTMLString>` to `<ParkedView>.webview` and return the strategy that worked. */
export default (
	ParkedView: any,

	HTMLString: string,
): "method" | "setter" | "skipped" => {
	if (!ParkedView?.webview) {
		return "skipped";
	}

	try {
		if (typeof ParkedView.webview.setHtml === "function") {
			ParkedView.webview.setHtml(HTMLString);

			return "method";
		}
	} catch {
		/* swallow-policy: justified expected setter probe fallback */
	}

	try {
		ParkedView.webview.html = HTMLString;

		return "setter";
	} catch {
		return "skipped";
	}
};
