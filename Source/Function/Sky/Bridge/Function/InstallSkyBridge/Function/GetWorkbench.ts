/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/GetWorkbench.ts: reads the VS Code `IWorkbench` stored globally by Mountain.astro.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/GetWorkbench
 */

/**
 * Retrieves the VS Code `IWorkbench` stored globally by Mountain.astro.
 * Returns null if the workbench has not loaded yet.
 *
 * Defensive: `window` itself can be undefined under SSR / Astro
 * pre-render evaluation; the global access path is wrapped to keep the
 * function safe to call from any module-eval context.
 */
const GetWorkbench = (): {
	commands: {
		executeCommand(id: string, ...args: unknown[]): Promise<unknown>;
	};

	env: { openUri(target: unknown): Promise<boolean> };
} | null => {
	try {
		if (typeof window === "undefined") return null;

		return (window as any).__CEL_WORKBENCH__ ?? null;
	} catch {
		return null;
	}
};

export default GetWorkbench;
