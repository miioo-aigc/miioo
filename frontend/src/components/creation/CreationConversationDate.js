import { conversationDay } from './CreationConversationEntry.js';

/** Submission date in Beijing time; missing timestamps never invent a date. */
export function turnDay(turn) {
  const value = turn?.submittedAt ?? turn?.submitted_at ?? turn?.createdAt ?? turn?.created_at;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : conversationDay(date);
}
export function turnDateLabel(turn, previous, now = new Date()) {
  const day = turnDay(turn);
  if (!day || day === turnDay(previous) || day === conversationDay(now)) return null;
  const [, month, date] = day.split('-');
  return `${Number(month)}月${Number(date)}日`;
}
