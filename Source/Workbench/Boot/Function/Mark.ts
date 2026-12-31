/**
 * # Sky/Source/Workbench/Boot/Function/Mark.ts: compatibility re-export of the shared Common performance mark.
 *
 * @module Workbench/Boot/Function/Mark
 */

/** Compatibility re-export: the shared `Common` `Mark` owns the unguarded `land:<Tag>:<Suffix>` performance mark. */
export { Mark as default } from "@codeeditorland/common/Target/Function/TraceMark.js";
