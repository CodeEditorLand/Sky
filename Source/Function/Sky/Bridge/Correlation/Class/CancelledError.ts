/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Class/CancelledError.ts: re-export of Wind's typed cancellation rejection.
 *
 * @module Bridge/Correlation/Class/CancelledError
 *
 * ## Contract
 *
 * - Re-exports Wind's `CancelledError`; Sky and Wind share the same rejection
 *   class so `instanceof` checks agree across the shared cancellation race.
 */

export { default } from "@codeeditorland/wind/Target/Service/Correlation/Class/CancelledError.js";
