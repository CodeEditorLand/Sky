/**
 * # Sky/Source/Function/RestBundle/Function/Fail.ts: throws one prefixed manifest error.
 *
 * @module Function/RestBundle/Function/Fail
 */

/** Throw one prefixed manifest error. */
export default (Message: string): never => {

	throw new Error(`[Sky/RestBundle] ${Message}`);
};
