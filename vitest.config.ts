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
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["Test/**/*.test.ts"],
	},

	tsconfig: "./tsconfig.check.json",
});
