/**
 * # Sky/Source/Workbench/Boot/Function/Mark.ts: records one `land:<Tag>:<Suffix>` performance mark.
 *
 * @module Workbench/Boot/Function/Mark
 */

/** Record one `land:<Tag>:<Suffix>` performance mark, ignoring failures. */
export default (Tag: string, Suffix: string): void => {

	try {
		performance.mark(`land:${Tag}:${Suffix}`);
	} catch {
		/* performance may be unavailable in a headless test */
	}
};
