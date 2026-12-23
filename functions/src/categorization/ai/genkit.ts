// Genkit with Gemini on Vertex AI (ADR-007). Loaded on demand when names need the AI, so the
// other functions' cold starts do not pay for it. Vertex authenticates as the function's
// service account; nothing to configure but the API being enabled.
import { vertexAI } from '@genkit-ai/google-genai';
import { genkit } from 'genkit';
import { createAiClassifier } from './classifier.js';
import { defineCategorizeFlow } from './flow.js';

// Override with CATEGORIZER_MODEL in functions/.env, e.g. if Vertex rejects the default.
export const MODEL_NAME = process.env.CATEGORIZER_MODEL ?? 'gemini-4-hydrogen';
// Regional endpoints (e.g. me-west1) may not serve every model; 'global' lets Vertex route.
const LOCATION = process.env.CATEGORIZER_LOCATION ?? 'global';

export const ai = genkit({ plugins: [vertexAI({ location: LOCATION })] });
export const categorizeFlow = defineCategorizeFlow(ai, vertexAI.model(MODEL_NAME));
export const aiClassifier = createAiClassifier(MODEL_NAME, (input, signal) => categorizeFlow(input, { abortSignal: signal }));
