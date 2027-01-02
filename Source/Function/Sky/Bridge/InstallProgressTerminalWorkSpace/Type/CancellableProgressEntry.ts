/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/CancellableProgressEntry.ts: cancellable progress entry tracked by progress id.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/CancellableProgressEntry
 */


export default interface CancellableProgressEntry {
	Resolve: () => void;

	Report?: {
		report(Value: { message?: string; increment?: number }): void;
	};

	Pending?: { message?: string; increment?: number };
}
