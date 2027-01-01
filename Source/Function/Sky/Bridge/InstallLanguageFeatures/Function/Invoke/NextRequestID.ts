/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Invoke/NextRequestID.ts: mints a unique request id for `language:cancelRequest`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Invoke/NextRequestID
 */

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

/** A unique request id for `language:cancelRequest`. */
export default (): string => `sky-language-${MintRequestID()}`;
