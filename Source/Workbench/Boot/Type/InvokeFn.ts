/**
 * # Sky/Source/Workbench/Boot/Type/InvokeFunction.ts: a Tauri invoke function.
 *
 * @module Workbench/Boot/Type/InvokeFunction
 */

/** A Tauri invoke function: command name plus optional arguments. */
type InvokeFunction = (Command: string, Args?: unknown) => Promise<unknown>;

export type { InvokeFunction as default };
