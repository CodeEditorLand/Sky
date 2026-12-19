/**
 * # Sky/vitest.config.ts: Vitest configuration for Sky
 *
 * @module Sky/vitest.config
 *
 * ## Contract
 *
 * - `defineConfig({...})`: includes only `Test/` test files matching `*.test.ts`.
 *
 * ## Limits
 *
 * - Nothing at this level: configuration file; Vitest owns the runner and environment.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["Test/**/*.test.ts"],
	},
});
