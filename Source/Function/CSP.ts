/**
 * # Sky/Source/Function/CSP.ts: shared Content-Security-Policy builder
 *
 * @module Sky/CSP
 *
 * ## Contract
 *
 * - `ContentSecurityPolicyConfiguration`: the one directive table every Sky
 *   shell page renders.
 * - `BuildContentSecurityPolicy(Configuration?) -> string`: serialises the
 *   table into a CSP header value; `true` emits a bare directive, a non-empty
 *   array emits `directive value...`, and `false` / `null` / `undefined`
 *   directives are omitted.
 * - `ContentSecurityPolicy`: the pre-built value used by `pages/index.astro`
 *   and `Shell/{Browser,BrowserProxy,Electron,Mountain}.astro`.
 *
 * ## Limits
 *
 * - Does not validate directive names or sources; it only serialises the
 *   table it is given.
 * - Trusted-types list is the union of every shell's required policies; it is
 *   intentionally shared so all pages emit the same policy.
 */

/** One directive value: bare flag, source list, or omitted. */
export type ContentSecurityPolicyDirective =
	readonly string[] | boolean | null | undefined;

/** The directive table shared by every Sky page. */
export type ContentSecurityPolicyTable = Readonly<
	Record<string, ContentSecurityPolicyDirective>
>;

/** The single policy every Sky shell page emits. */
export const ContentSecurityPolicyConfiguration: ContentSecurityPolicyTable = {

	"block-all-mixed-content": true,

	"connect-src": [
		"'self'",

		"blob:",

		"ipc:",

		// Tauri v2 IPC on Windows/WebView2 uses http://ipc.localhost (and the
		// HTTPS form when the app scheme is configured that way).
		"http://ipc.localhost",

		"https://ipc.localhost",

		"vscode-file:",

		"vscode-file://vscode-app",

		"http://localhost:*",

		// Loopback IPv4 + IPv6 - covers the OTLP collector
		// (127.0.0.1:4318) when `Inspect=1` / `OTLPEnabled=true`
		// fires the exporter.
		"http://127.0.0.1:*",

		"https://tauri.localhost",

		"wss://tauri.localhost",

		"https:",
	],

	"default-src": ["'none'"],

	"font-src": [
		"'self'",

		"vscode-file:",

		"vscode-file://vscode-app",

		"vscode-remote-resource:",

		"vscode-managed-remote-resource:",

		"http://localhost:*",

		"https://tauri.localhost",
	],

	"frame-src": [
		"'self'",

		"vscode-webview:",

		"vscode-webview.net",

		"*.vscode-cdn.net",

		"*.vscode-webview.net",

		"http://localhost:*",

		"https://tauri.localhost",

		"https://*.vscode-cdn.net",
	],

	"img-src": [
		"'self'",

		"data:",

		"blob:",

		"vscode-remote-resource:",

		"vscode-managed-remote-resource:",

		"vscode-file:",

		"vscode-webview-resource:",

		"http://localhost:*",

		"https://tauri.localhost",

		"https:",
	],

	"manifest-src": ["'self'", "http://localhost:*", "https://tauri.localhost"],

	"media-src": ["'self'", "http://localhost:*", "https://tauri.localhost"],

	"script-src": [
		"'self'",

		"'unsafe-inline'",

		"'unsafe-eval'",

		"blob:",

		"vscode-file:",

		"vscode-file://vscode-app",

		"http://localhost:*",

		"https://tauri.localhost",
	],

	"style-src": [
		"'self'",

		"'unsafe-inline'",

		"vscode-file:",

		"http://localhost:*",

		"https://tauri.localhost",
	],

	"trusted-types": [
		"WorkerApplication",

		"amdLoader",

		"cellRendererEditorText",

		"chatDebugTokenizer",

		"defaultWorkerFactory",

		"diffEditorWidget",

		"diffReview",

		"domLineBreaksComputer",

		"dompurify",

		"editorGhostText",

		"editorViewLayer",

		"htmlToMarkdown",

		"notebookRenderer",

		"stickyScrollViewLayer",

		"tokenizeToString",

		"notebookChatEditController",

		"richScreenReaderContent",

		"collapsedCellPreview",
	],

	"upgrade-insecure-requests": false,
};

/** Serialise one directive table into a CSP header value. */
export const BuildContentSecurityPolicy = (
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

/** The pre-built policy value every Sky shell page renders. */
export const ContentSecurityPolicy = BuildContentSecurityPolicy();
