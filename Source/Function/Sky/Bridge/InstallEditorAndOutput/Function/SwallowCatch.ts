/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/SwallowCatch.ts: swallows rejection from an optional promise-like value.
 *
 * @module Bridge/InstallEditorAndOutput/Function/SwallowCatch
 */

/** Swallows rejection from an optional promise-like value. */
export default (Promise: { catch?: (h: () => void) => void }) =>
	Promise?.catch?.(() => undefined);
