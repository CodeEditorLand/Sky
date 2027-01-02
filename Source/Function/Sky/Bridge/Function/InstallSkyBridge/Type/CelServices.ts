/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelServices.ts: service handles written to `globalThis.__CEL_SERVICES__` by the workbench accessor.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelServices
 */

// Concrete workbench service handles written by the Output transform
// plugin `ExposeWorkbenchAccessor.ts` at `globalThis.__CEL_SERVICES__`.
// Resolved inside web.main.js right after `workbench.startup()` so the
// DI container has populated every `createDecorator`-registered service.
// Method surfaces (`addEntry`, `executeCommand`, `registerCommand`) are
// stable public API and survive the mangler pass.

import type CelStatusbarService from "./CelStatusbarService.js";

import type CelCommandService from "./CelCommandService.js";

import type CelCommandRegistry from "./CelCommandRegistry.js";

import type CelSearchService from "./CelSearchService.js";

import type CelTreeView from "./CelTreeView.js";

import type CelViewsService from "./CelViewsService.js";

import type CelOutputService from "./CelOutputService.js";

import type CelOutputChannelRegistry from "./CelOutputChannelRegistry.js";

import type CelDecorationsService from "./CelDecorationsService.js";

import type CelURICtor from "./CelURICtor.js";

/** Service handles written to `globalThis.__CEL_SERVICES__` by the workbench accessor. */
export default interface CelServices {
	/** Any other exposed service. */
	[Key: string]: unknown;

	/** Statusbar service. */
	Statusbar: CelStatusbarService;

	/** Command service. */
	Commands: CelCommandService;

	/** Command registry. */
	CommandRegistry: CelCommandRegistry;

	/** Search service. */
	Search: CelSearchService;

	/** Views service (`IViewsService`). */
	Views?: CelViewsService;

	/** Alias of `Views` filled by `GetServices`. */
	ViewsService?: CelViewsService;

	/** Output service (`IOutputService`). */
	Output?: CelOutputService;

	/** Alias of `Output` filled by `GetServices`. */
	OutputService?: CelOutputService;

	/** Output channel registry (`IOutputChannelRegistry`), when exposed. */
	OutputChannelRegistry?: CelOutputChannelRegistry;

	/** Resource decorations service (`IDecorationsService`), when exposed. */
	Decorations?: CelDecorationsService;

	/** Alias of `Decorations` filled by `GetServices`. */
	DecorationsService?: CelDecorationsService;

	/** Quick input service (`IQuickInputService`), when exposed. */
	QuickInput?: unknown;

	/** Alias of `QuickInput` filled by `GetServices`. */
	QuickInputService?: unknown;

	/** Progress service (`IProgressService`), when exposed. */
	Progress?: unknown;

	/** Alias of `Progress` filled by `GetServices`. */
	ProgressService?: unknown;

	/** Editor service (`IEditorService`), when exposed. */
	Editor?: unknown;

	/** Alias of `Editor` filled by `GetServices`. */
	EditorService?: unknown;

	/** Alias of `Commands` filled by `GetServices`. */
	CommandService?: unknown;

	/** SCM service (`ISCMService`), when exposed. */
	SCM?: unknown;

	/** Alias of `SCM` filled by `GetServices`. */
	SCMService?: unknown;

	/** Test service (`ITestService`), when exposed. */
	TestService?: unknown;

	/** Alias of `TestService` filled by `GetServices`. */
	Tests?: unknown;

	/** Look up a tree view by view id. */
	TreeViewByViewID?: (viewId: string) => CelTreeView | null;

	/** URI class. */
	URI?: CelURICtor;
}
