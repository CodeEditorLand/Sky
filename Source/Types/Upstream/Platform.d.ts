/**
 * Authored declarations for the upstream `vs/base/common/platform.js` runtime
 * module consumed by Sky. The upstream declaration uses a `const enum`, which
 * cannot be read under `verbatimModuleSyntax`; Rest's compiled module exports
 * the same runtime enum object.
 */

export declare enum Platform {

	Web = 0,

	Mac = 1,

	Linux = 2,

	Windows = 3,
}
