import type { ScheduleKind } from '@/types/domain';

export const SCHEDULE_KIND_TEXT: Record<string, string> = {
  VISIT: '拜訪',
  ONLINE: '線上會議',
  INTERNAL: '內部',
  TASK: '工作',
};

/** 拜訪最重要，內部與工作低調處理。 */
export const SCHEDULE_KIND_TONE: Record<string, 'ink' | 'action' | 'warn'> = {
  VISIT: 'ink',
  ONLINE: 'action',
  INTERNAL: 'ink',
  TASK: 'ink',
};

export function kindText(kind: ScheduleKind | string): string {
  return SCHEDULE_KIND_TEXT[kind] ?? kind;
}
