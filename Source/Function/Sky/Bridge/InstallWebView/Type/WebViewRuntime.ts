/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Type/WebViewRuntime.ts: per-install runtime state and dependency ports shared by the webview bridge leaves.
 *
 * @module Bridge/InstallWebView/Type/WebViewRuntime
 */

import type InstallWebViewDependencies from "./InstallWebViewDependencies.js";

import type PendingWebViewCreate from "./PendingWebViewCreate.js";

/** Per-install runtime state and dependency ports shared by the webview bridge leaves. */
export default interface WebViewRuntime {
	/** Installer dependencies supplied by the Sky bridge installer. */
	Dependencies: InstallWebViewDependencies;

	/** Pending webview HTML keyed by viewId. */
	PendingWebViewHTML: Map<string, string>;

	/** Pending webview HTML keyed by panel handle. */
	PendingWebViewHTMLByHandle: Map<string | number, string>;

	/** Whether the first `WebviewCreate` diagnostic has been emitted. */
	WebViewCreateFirstLogged: boolean;

	/** Panel create descriptors awaiting a workbench `openWebview` service, keyed by handle. */
	PendingWebViewCreates: Map<string | number, PendingWebViewCreate>;

	/** Whether the first `WebviewSetHTML` diagnostic has been emitted. */
	WebViewSetHTMLFirstLogged: boolean;

	/** Map of registered viewId to its Cocoon handle. */
	WebviewViewResolvers: Map<string, number>;

	/** Disposables returned by `IWebviewViewService.register`, keyed by viewId. */
	WebviewViewResolverDisposables: Map<string, any>;

	/** Whether the first `WebviewRegisterView` diagnostic has been emitted. */
	WebViewRegisterViewFirstLogged: boolean;

	/** Registered custom-editor capability disposables keyed by viewType. */
	CustomEditorCapabilityHandles: Map<string, any>;

	/** Registered custom-editor webview resolver disposables keyed by viewType. */
	CustomEditorResolvers: Map<string, any>;

	/** Monotonic suffix for custom-editor panel handles minted by Sky. */
	// ---- Custom-editor working-copy bridge ----
	// The workbench's `CustomEditorInput` expects an `ICustomEditorModel` in
	// `ICustomEditorService.models`: save, revert, undo/redo and the dirty
	// indicator all go through it. Sky owns the webview panel, so it registers
	// a lightweight model whose operations forward to Mountain's
	// `webview.customEditor.*` effects (which update Mountain's
	// `CustomEditorProvider` state and proxy to Cocoon). Edits reported by the
	// extension host (`sky://editor/apply-text-edits` mirrored to
	// `cel:editor:applyEdits`) are pushed as undo/redo elements, mirroring
	// vanilla `MainThreadCustomEditorModel.pushEdit`.
	/** Live custom-editor models keyed by `<resource>@@@<viewType>`. */
	CustomEditorModels: Map<string, any>;

	/**
	 * Live outline/navigation surfaces keyed by the same
	 * `<resource>@@@<viewType>` model key. A document can have more than one
	 * editor (`supportsMultipleEditorsPerDocument`), so each key holds a set of
	 * per-handle surfaces that all receive Mountain's outline/selection
	 * snapshots.
	 */
	CustomEditorSurfaces: Map<string, Set<any>>;

	/** Disposables returned by `WebviewPanels.registerResolver`, keyed by view type. */
	SerializerResolvers: Map<string, any>;
}
