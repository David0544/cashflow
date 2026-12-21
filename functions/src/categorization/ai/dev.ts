// Entry point for the Genkit Dev UI (`npm run genkit -w functions`): lists the flows so they
// can be run by hand and their traces inspected. Uses your own Google credentials
// (gcloud auth application-default login) and GOOGLE_CLOUD_PROJECT.
export { adjustFlow, ai, categorizeFlow } from './genkit.js';
