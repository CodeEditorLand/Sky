/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/ResolveUIRequest.ts: resolves a pending Mountain UI request by identifier.
 *
 * @module Bridge/InstallEditorAndOutput/Type/ResolveUIRequest
 */

/** Resolves a pending Mountain UI request by identifier. */
type ResolveUIRequest = (RequestID: string, Result: unknown) => unknown;

export type { ResolveUIRequest as default };
