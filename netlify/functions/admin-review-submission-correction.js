import { withNetlifyRuntime } from './utils/runtime-adapter.js';
import { handler as coreHandler } from '../../server/functions/admin-review-submission-correction.js';

export const handler = withNetlifyRuntime(coreHandler);
