/**
 * # Sky/Source/Function/Debug/Value/Host.ts: site and dev-server host for Sky.
 *
 * @module Function/Debug/Value/Host
 */

import { ReadHost } from "@codeeditorland/common/Generated/EnvironmentRegistry/OS.js";

import On from "../../Shared/Value/On.js";

/** Host for the site URL and dev server; `HOST` env or localhost in development. */
const Host = ReadHost() ?? (On ? "http://localhost:9999" : undefined);

export default Host;
