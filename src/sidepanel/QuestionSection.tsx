import type { ReactNode } from 'react';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { SectionHeader } from '../components/SectionHeader';
import { useDetection } from '../hooks/useDetection';
import { isSessionRunning, type SessionSnapshot } from '../session/sessionTypes';
import type { CloudAi } from '../hooks/useCloudAi';
import { AnswerCard } from './components/AnswerCard';
import { AskCloud } from './components/CloudSection';
import { DetectionStatus } from './components/DetectionStatus';
import { QuestionDisplay } from './components/QuestionDisplay';
import { QuestionHistory } from './components/QuestionHistory';
import { describeDetection } from './detectionText';

export const NO_SESSION = 'No active practice session';

function ClearButton({ label, onClick }: { label: string; onClick: () => void }): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded px-2 py-0.5 text-xs text-slate-300 hover:bg-navy-700"
    >
      Clear
    </button>
  );
}

export function QuestionSection({ session, cloud }: { session: SessionSnapshot; cloud: CloudAi }) {
  const { detection, error, clearCurrent, clearHistory } = useDetection();
  const running = isSessionRunning(session.state);
  // The worker clears this data on stop; never show leftovers meanwhile.
  const current = running ? detection.current : null;
  const earlier = running
    ? detection.history.filter((q) => q.questionId !== detection.current?.questionId)
    : [];

  return (
    <>
      <section aria-labelledby="question-heading" className="space-y-2">
        <SectionHeader
          title="Current question"
          id="question-heading"
          action={
            current && (
              <ClearButton label="Clear current question" onClick={() => void clearCurrent()} />
            )
          }
        />
        {running ? (
          <DetectionStatus {...describeDetection(session, detection)} />
        ) : (
          <EmptyState
            title={NO_SESSION}
            description="Start a session on a supported practice page to detect its questions."
          />
        )}
        {error && <ErrorBanner message={error} />}
        {current && <QuestionDisplay question={current} />}
        {current && detection.answer && (
          <>
            <AnswerCard answer={detection.answer} />
            <AskCloud cloud={cloud} question={current} />
          </>
        )}
      </section>

      {earlier.length > 0 && (
        <section aria-labelledby="history-heading">
          <SectionHeader
            title="Earlier questions"
            id="history-heading"
            action={
              <ClearButton label="Clear question history" onClick={() => void clearHistory()} />
            }
          />
          <QuestionHistory questions={earlier} />
        </section>
      )}
    </>
  );
}
