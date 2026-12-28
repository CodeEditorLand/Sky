/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/NextCorrelationID.ts: mints monotonic, per-document-salted correlation ids.
 *
 * @module Bridge/Correlation/Function/NextCorrelationID
 *
 * The shared owner is `Common/TypeScript/Function/Identity.ts`
 * (`CreateCorrelationIDMint`); this file only binds Sky's `sky` prefix.
 */

import { CreateCorrelationIDMint } from "@codeeditorland/common/Target/Function/Identity.js";

const NextCorrelationID = CreateCorrelationIDMint("sky");

export default NextCorrelationID;
