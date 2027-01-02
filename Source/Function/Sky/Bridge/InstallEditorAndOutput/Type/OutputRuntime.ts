/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/OutputRuntime.ts: per-install output-channel runtime state and dependency ports.
 *
 * @module Bridge/InstallEditorAndOutput/Type/OutputRuntime
 */

import type { ServiceGate } from "../../ServiceReadiness.js";

import type InstallEditorAndOutputDependencies from "./InstallEditorAndOutputDependencies.js";

/** Per-install output-channel runtime state and dependency ports. */
export default interface OutputRuntime {
	/** Installer dependencies supplied by the Sky bridge installer. */
	Dependencies: InstallEditorAndOutputDependencies;

	/** Shared readiness gate for `IOutputService` channel work. */
	OutputGate: ServiceGate<any>;
}
