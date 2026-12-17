import { vertexAI } from '@genkit-ai/google-genai';
import { genkit } from 'genkit';
import { defineCategorizeFlow } from './flow.js';

// The Vertex AI plugin's known-model list (1.45) does not include gemini-4-hydrogen;
// unknown gemini-* names are passed through as-is, so set CATEGORIZER_MODEL to
// e.g. gemini-3.8-flash if Vertex rejects it.
export const MODEL_NAME = process.env.CATEGORIZER_MODEL ?? 'gemini-4-hydrogen';
// Regional endpoints (e.g. me-west1) may not serve every model; 'global' lets Vertex route.
const LOCATION = process.env.CATEGORIZER_LOCATION ?? 'global';

export const ai = genkit({
  plugins: [vertexAI({ location: LOCATION })]
});

export const categorizeFlow = defineCategorizeFlow(ai, vertexAI.model(MODEL_NAME));
