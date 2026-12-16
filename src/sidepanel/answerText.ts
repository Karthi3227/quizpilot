import type { CloudResult } from '../cloud/groq';
import type { Answer } from '../intelligence/answer';
import type { DetectionDescription } from './detectionText';

interface AnswerProgress {
  answer: Answer | null;
  /** The local answer is missing or not reliable enough. */
  isNeeded: boolean;
  isMonitoring: boolean;
  hasKey: boolean;
  result: CloudResult | 'loading' | undefined;
}

const NOT_SURE = 'Not sure — insufficient evidence.';

/** Where the answer to the current question stands. */
export function describeAnswer(progress: AnswerProgress): DetectionDescription {
  const { answer, isNeeded, isMonitoring, hasKey, result } = progress;
  if (!answer) {
    return { label: 'Analyzing locally…', tone: 'busy', message: 'This runs on your computer.' };
  }
  if (typeof result === 'object') {
    if (!result.ok) {
      const message = isNeeded ? 'There is no reliable local answer.' : 'The local answer remains.';
      return { label: 'Cloud request failed.', tone: 'bad', message };
    }
    return result.answer.status === 'SUGGESTED'
      ? { label: 'Groq answer received.', tone: 'good', message: 'AI-generated, so check it.' }
      : { label: NOT_SURE, tone: 'warn', message: 'Groq could not settle on one option either.' };
  }
  if (!isNeeded) {
    const message =
      result === 'loading' ? 'Also checking with Groq…' : 'Worked out on your computer.';
    return { label: 'Local answer found.', tone: 'good', message };
  }
  if (!hasKey) {
    return {
      label: NOT_SURE,
      tone: 'warn',
      message: 'To have Groq answer questions like this, add an API key in Settings.',
    };
  }
  if (!isMonitoring) {
    return { label: NOT_SURE, tone: 'warn', message: 'Groq is not asked while monitoring is off.' };
  }
  return {
    label: 'Local answer unavailable — contacting Groq…',
    tone: 'busy',
    message: 'Sending this question and its options.',
  };
}
