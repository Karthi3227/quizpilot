import type { ExtractedQuestion } from '../../detection/detectionTypes';
import { ExtractionMetadata } from './ExtractionMetadata';
import { OptionList } from './OptionList';

/** Shows exactly what was extracted. React escapes it, so it stays plain text. */
export function QuestionDisplay({ question }: { question: ExtractedQuestion }) {
  return (
    <article className="space-y-3 rounded-xl bg-navy-800 p-4 ring-1 ring-navy-600 ring-inset">
      <p
        data-testid="question-text"
        className="text-sm leading-relaxed font-medium wrap-anywhere whitespace-pre-wrap text-white"
      >
        {question.questionText}
      </p>
      {question.options.length > 0 && <OptionList options={question.options} />}
      <ExtractionMetadata question={question} />
    </article>
  );
}
