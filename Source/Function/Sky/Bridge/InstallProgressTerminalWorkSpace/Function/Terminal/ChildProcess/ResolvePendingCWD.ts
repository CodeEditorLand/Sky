/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/ResolvePendingCWD.ts: resolves every pending cwd resolver for `ID` with `Value` and drops them.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/ResolvePendingCWD
 */

/** Resolves every pending cwd resolver for `ID` with `Value` and drops them. */
export default (
	Resolvers: globalThis.Map<number, Array<(Value: string) => void>>,

	ID: number,

	Value: string,
): void => {
	const Pending = Resolvers.get(ID);

	if (!Pending) return;

	Resolvers.delete(ID);

	for (const Resolve of Pending) {
		try {
			Resolve(Value);
		} catch {
			/* swallow */
		}
	}
};
