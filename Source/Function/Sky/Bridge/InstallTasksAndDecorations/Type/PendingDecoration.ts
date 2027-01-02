/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Type/PendingDecoration.ts: one in-flight file decoration request awaiting a `decorations.provide` reply
 *
 * @module Bridge/InstallTasksAndDecorations/Type/PendingDecoration
 */

/** One in-flight file decoration request awaiting one `decorations.provide` reply. */
export default interface PendingDecoration {
	/** Request id sent to `decorations.provide`. */
	ID: number;

	/** Settles the workbench provider promise with the decoded decoration. */
	Resolve: (Value: any) => void;

	/** Workbench URI-like value awaiting serialization. */
	URI: any;
}
