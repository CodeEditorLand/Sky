/**
 * # Sky/vitest.config.ts: Vitest configuration for Sky
 *
 * @module Sky/vitest.config
 *
 * ## Contract
 *
 * - `defineConfig({...})`: includes only `Test/` test files matching `*.test.ts`.
 * - Pins the transform tsconfig to `./tsconfig.check.json` so Vite's oxc transform reads the Sky project config instead of failing to resolve the workspace base (`@playform/build/tsconfig`) from the nearest `tsconfig.json`.
 *
 * ## Limits
 *
 * - Nothing else at this level: configuration file; Vitest owns the runner and environment.
 */
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
	// Resolve the canonical Common functions from their authored TypeScript
	// source so tests do not depend on a built `Common/Target` tree.
	resolve: {
		alias: {
			"@codeeditorland/common/Target/Function": fileURLToPath(
				new URL("../Common/TypeScript/Function", import.meta.url),
			),
			"@codeeditorland/common/Generated": fileURLToPath(
				new URL("../Common/TypeScript/Generated", import.meta.url),
			),
		},
	},

	test: {
		include: ["Test/**/*.test.ts"],
	},

	tsconfig: "./tsconfig.check.json",
});
