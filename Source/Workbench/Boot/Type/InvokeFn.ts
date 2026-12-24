/**
 * # Sky/Source/Workbench/Boot/Type/InvokeFn.ts: a Tauri invoke function.
 *
 * @module Workbench/Boot/Type/InvokeFn
 */

/** A Tauri invoke function: command name plus optional arguments. */
type InvokeFn = (Command: string, Args?: unknown) => Promise<unknown>;

export type { InvokeFn as default };
