import { GoogleGenAI } from '@google/genai';
import { config } from '../config';
import { EXPLAIN_SYSTEM_PROMPT, buildUserPrompt } from './prompt/explain.prompt';
import { ExplainInput, ExplainService, toFacts } from './explain.service';

/** Real provider: Google Gemini Interactions API via @google/genai. */
export class LlmExplainService implements ExplainService {
  readonly name = 'llm' as const;

  async explain(input: ExplainInput): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
    const interaction = await ai.interactions.create(
      {
        model: config.geminiModel,
        system_instruction: EXPLAIN_SYSTEM_PROMPT,
        input: buildUserPrompt(toFacts(input)),
        store: false,
        generation_config: {
          max_output_tokens: 700,
          temperature: 0.2,
        },
      },
      { timeout: 30_000 },
    );
    const text = (interaction.output_text ?? '').trim();
    if (!text) throw new Error('LLM provider returned no text');
    return text;
  }
}
