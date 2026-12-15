import type { ExtractedQuestion } from '../../detection/detectionTypes';
import { formatTime } from '../../utils/formatTime';
import { OptionList } from './OptionList';

export function QuestionHistory({ questions }: { questions: readonly ExtractedQuestion[] }) {
  return (
    <ul aria-label="Earlier questions" className="space-y-1.5">
      {questions.map((question) => (
        <li key={question.questionId}>
          <details className="rounded-lg bg-navy-800 px-3 py-2 text-xs ring-1 ring-navy-600 ring-inset">
            <summary className="cursor-pointer wrap-anywhere text-slate-200">
              {question.questionText}
              <span className="ml-2 whitespace-nowrap text-slate-400">
                {formatTime(question.detectedAt)} · {question.optionCount} options
              </span>
            </summary>
            <div className="mt-2">
              <OptionList options={question.options} />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
