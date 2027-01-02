/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelStatusbarEntryAccessor.ts: statusbar entry accessor returned by the workbench `addEntry`.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelStatusbarEntryAccessor
 */

/** The statusbar entry accessor the workbench returns from `addEntry`. */
export default interface CelStatusbarEntryAccessor {
	/** Replace the entry. */
	update(entry: unknown): void;

	/** Remove the entry. */
	dispose(): void;
}
