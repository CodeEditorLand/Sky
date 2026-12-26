/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Type/CancellationTokenLike.ts: structural mirror of VS Code's `CancellationToken`.
 *
 * @module Bridge/Correlation/Type/CancellationTokenLike
 */

/**
 * Structural mirror of VS Code's `CancellationToken`, so this module does not
 * import the workbench to name the type. The search provider receives one.
 */
type CancellationTokenLike = {

	readonly isCancellationRequested?: boolean;

	onCancellationRequested?: (
		Listener: (Event?: unknown) => void,
	) => { dispose(): void } | undefined;
};

export type { CancellationTokenLike as default };
