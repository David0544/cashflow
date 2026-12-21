// Entry point for the Genkit Dev UI (`npm run genkit -w functions`): lists the flow so it
// can be run by hand and its traces inspected. Uses your own Google credentials
// (gcloud auth application-default login) and GOOGLE_CLOUD_PROJECT.
export { ai, categorizeFlow } from './genkit.js';
