/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelViewsService.ts: subset of `IViewsService` the bridge reads.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelViewsService
 */

/** The subset of `IViewsService` the bridge reads. */
export default interface CelViewsService {
	/** Open (and optionally focus) a view by id. */
	openView?(id: string, focus?: boolean): Promise<unknown> | unknown;

	/** Whether a view is currently visible. */
	isViewVisible?(id: string): boolean;

	/** Return the active view with `<id>`, if any. */
	getActiveViewWithId?(id: string): unknown;
}
