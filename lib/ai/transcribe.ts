/** 會議錄音 → 逐字稿 → MeetingSummary（structured output）。 */
import { getCustomer360 } from '@/lib/db/repositories';
import { provider } from './provider';
import { chatSettings } from './provider/settings';
import { meetingSummaryPrompt } from './prompts';
import { meetingSummary, type MeetingSummary } from './schemas';

export async function transcribeAudio(audio: Buffer, mime = 'audio/m4a'): Promise<string> {
  return (await provider()).transcribe(audio, mime);
}

export async function summarizeMeeting(transcript: string, accountId: string | null): Promise<MeetingSummary> {
  const c360 = accountId ? await getCustomer360(accountId) : null;
  const openOpps = (c360?.opportunities ?? []).filter((o) => !['WON', 'LOST'].includes(o.stage));

  const parsed = await (await provider()).structured<MeetingSummary>({
    instructions: meetingSummaryPrompt({
      accountName: c360?.account.name ?? null,
      opportunities: openOpps.map((o) => `- ${o.id} ${o.name}（${o.stage} ${o.probability}% close ${o.close_date}）`).join('\n'),
    }),
    schemaName: 'meeting_summary',
    schema: meetingSummary,
    reasoning: chatSettings.reasoning,
    turns: [{ role: 'user', parts: [{ type: 'text', text: `逐字稿：\n${transcript.slice(0, 60_000)}` }] }],
  });

  // 模型只能引用既有商機；不在清單裡的一律丟掉
  const validIds = new Set(openOpps.map((o) => o.id));
  return {
    ...parsed,
    account_id: parsed.account_id ?? accountId,
    opportunity_updates: parsed.opportunity_updates.filter((u) => validIds.has(u.opportunity_id)),
  };
}
