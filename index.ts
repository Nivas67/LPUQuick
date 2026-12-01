import { config } from 'dotenv';
import { generateText } from 'ai';

config({ path: new URL('./.env.local', import.meta.url), quiet: true });

if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
  console.error(
    'Missing AI_GATEWAY_API_KEY in .env.local (or VERCEL_OIDC_TOKEN in environment). Please add your key locally in .env.local.'
  );
  process.exit(1);
}

async function main() {
  const { text, usage } = await generateText({
    model: 'google/gemini-2.5-flash-lite',
    prompt: 'Invent a new holiday and describe its traditions.',
  });

  console.log(text);
  if (usage) {
    console.log('\n--- Usage ---');
    console.log(JSON.stringify(usage));
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('AI Gateway request failed:', message);
  process.exit(1);
});
