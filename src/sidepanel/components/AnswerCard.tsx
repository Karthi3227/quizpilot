import type { Answer, AnswerMethod, AnswerStatus, Confidence } from '../../intelligence/answer';

const METHOD: Readonly<Record<AnswerMethod, string>> = {
  NUMERICAL: 'Numerical',
  RULE: 'Rule-based',
  KNOWLEDGE: 'Local knowledge',
  CLOUD: 'Cloud AI (Groq)',
};

const HEADING: Readonly<Record<AnswerStatus, string>> = {
  SUGGESTED: 'Suggested answer',
  UNCERTAIN: 'Not sure',
  UNRESOLVED: 'No local answer',
  ERROR: 'Something went wrong',
};

/** Fewer results than this say too little about reliability. */
const MIN_SAMPLES = 5;

/**
 * An estimate from past results. Adding one right and one wrong result keeps
 * a short perfect record from being shown as 100%.
 */
export function confidenceText({ correct, total }: Confidence): string {
  if (total < MIN_SAMPLES) return 'Not enough data';
  const percent = Math.round((100 * (correct + 1)) / (total + 2));
  return `About ${percent}% (right on ${correct} of ${total} similar test questions)`;
}

export function AnswerCard({ answer }: { answer: Answer }) {
  const isCloud = answer.reasoningMethod === 'CLOUD';
  const isSuggested = answer.status === 'SUGGESTED';
  const details: [string, string][] = [];
  if (answer.reasoningMethod) details.push(['Method', METHOD[answer.reasoningMethod]]);
  if (answer.confidence) details.push(['Confidence', confidenceText(answer.confidence)]);
  else if (isCloud && isSuggested) details.push(['Confidence', 'AI-generated, not verified']);
  details.push(['Time', `${answer.processingLatencyMs.toFixed(isCloud ? 0 : 1)} ms`]);

  return (
    <article
      aria-label={isCloud ? 'Cloud AI answer' : 'Local answer'}
      className={`space-y-3 rounded-xl bg-navy-800 p-4 ring-1 ring-inset ${isSuggested ? 'ring-accent-violet/60' : 'ring-navy-600'}`}
    >
      <div>
        <h3 className="text-xs font-semibold text-slate-400">{HEADING[answer.status]}</h3>
        {isSuggested && (
          <p className="mt-1 flex gap-2 text-sm font-medium text-white">
            <span className="shrink-0 text-violet-300">{answer.suggestedOptionId}</span>
            <span className="min-w-0 wrap-anywhere">{answer.suggestedAnswer}</span>
          </p>
        )}
      </div>
      <p className="text-sm leading-relaxed wrap-anywhere text-slate-300">{answer.explanation}</p>
      <dl className="space-y-1 border-t border-navy-600 pt-3 text-xs">
        {details.map(([name, value]) => (
          <div key={name} className="flex gap-2">
            <dt className="w-20 shrink-0 text-slate-400">{name}</dt>
            <dd className="text-slate-200">{value}</dd>
          </div>
        ))}
      </dl>
      {answer.evidence.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-slate-300">
            Evidence ({answer.evidence.length})
          </summary>
          <ul aria-label="Evidence" className="mt-2 space-y-2">
            {answer.evidence.map((item) => (
              <li key={item.title} className="rounded-lg bg-navy-900 px-3 py-2">
                <p className="font-medium text-slate-200">{item.title}</p>
                <p className="mt-0.5 leading-relaxed text-slate-400">{item.text}</p>
                <p className="mt-1 break-all text-slate-400">Source: {item.source}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
