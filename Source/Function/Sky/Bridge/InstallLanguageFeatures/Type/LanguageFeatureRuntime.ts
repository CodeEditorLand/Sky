/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Type/LanguageFeatureRuntime.ts: per-install runtime state and dependency ports shared by the language-feature leaves.
 *
 * @module Bridge/InstallLanguageFeatures/Type/LanguageFeatureRuntime
 */

import type SemanticTokenState from "./SemanticTokenState.js";

/** Per-install runtime state and dependency ports shared by the language-feature leaves. */
export default interface LanguageFeatureRuntime {
	/** Reads the workbench `__CEL_SERVICES__` bag. */
	GetServices: () => Record<string, unknown> | null;

	/** Invokes one bridge command. */
	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	/**
	 * The disposables returned by every registry `register` call. They are
	 * retained for the lifetime of the page so the workbench's GC-based
	 * disposable tracker sees each registration as owned, and are disposed on
	 * the bridge's teardown (or `pagehide` when no cleanup hook was supplied).
	 */
	Registrations: Array<{ dispose?: () => void }>;

	/** Wildcard selector passed to every `LanguageFeatureRegistry.register`. */
	Selector: { exclusive: boolean; language: string };

	/** Semantic-token `resultId -> provider handle` for release callbacks. */
	SemanticTokenHandles: Map<string, number>;

	/**
	 * Semantic-token state by `full|<uri>` (document) and
	 * `range|<uri>|<start>:<end>` (document range).
	 */
	SemanticTokenStates: Map<string, SemanticTokenState>;

	/** Provider instances keyed by registry name, for metadata refresh. */
	ProviderLookup: Record<string, any>;

	/** Uptime of the last throttled metadata refresh. */
	LastMetadataRefresh: number;

	/** In-flight metadata refresh, deduplicated across callers. */
	MetadataRefresh: Promise<void> | undefined;
}
