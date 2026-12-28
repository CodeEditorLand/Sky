/**
 * # Sky/Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts: the single policy every Sky shell page emits.
 *
 * @module Function/CSP/Value/ContentSecurityPolicyConfiguration
 */

import type ContentSecurityPolicyTable from "../Type/ContentSecurityPolicyTable.js";

/** The single policy every Sky shell page emits. */
const ContentSecurityPolicyConfiguration: ContentSecurityPolicyTable = {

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

export default ContentSecurityPolicyConfiguration;
