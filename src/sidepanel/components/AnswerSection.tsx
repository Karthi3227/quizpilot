import { useEffect } from 'react';
import { Button } from '../../components/Button';
import { ErrorBanner } from '../../components/ErrorBanner';
import { isReliable } from '../../cloud/fallback';
import type { ExtractedQuestion } from '../../detection/detectionTypes';
import type { CloudAi } from '../../hooks/useCloudAi';
import type { Answer } from '../../intelligence/answer';
import { AnswerCard } from './AnswerCard';
import { StatusLine } from './StatusLine';
import { describeAnswer } from '../answerText';

interface AnswerSectionProps {
  question: ExtractedQuestion | null;
  /** The local answer. null while the question is incomplete. */
  answer: Answer | null;
  /** The session is running, not paused, and connected to its page. */
  isMonitoring: boolean;
  cloud: CloudAi;
}

/** The local answer, and Groq's when the local one is not reliable enough. */
export function AnswerSection({ question, answer, isMonitoring, cloud }: AnswerSectionProps) {
  const { show } = cloud;
  const isNeeded = answer !== null && !isReliable(answer);
  const active = isMonitoring && answer ? question : null;
  useEffect(() => show(active, isNeeded), [show, active, isNeeded]);

  if (!question || (!answer && question.detectionStatus === 'WAITING_FOR_OPTIONS')) return null;
  const result = cloud.results[question.questionHash];
  const reply = typeof result === 'object' && result.ok ? result.answer : null;
  const failure = typeof result === 'object' && !result.ok ? result.message : null;
  const isLoading = result === 'loading';
  const canAsk = cloud.hasKey && isMonitoring && !reply && (!isNeeded || failure !== null);

  return (
    <>
      <StatusLine
        name="Answer status"
        {...describeAnswer({ answer, isNeeded, isMonitoring, hasKey: cloud.hasKey, result })}
      />
      {reply && <AnswerCard answer={reply} />}
      {answer && (answer.status === 'SUGGESTED' || !reply) && <AnswerCard answer={answer} />}
      {failure && <ErrorBanner message={failure} />}
      {answer && canAsk && (
        <Button className="w-full" busy={isLoading} onClick={() => void cloud.ask()}>
          {isLoading ? 'Asking Groq…' : failure ? 'Retry Groq' : 'Check with Groq'}
        </Button>
      )}
    </>
  );
}
