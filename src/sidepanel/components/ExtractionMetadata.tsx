import type { ExtractedQuestion } from '../../detection/detectionTypes';
import { formatTime } from '../../utils/formatTime';

export function ExtractionMetadata({ question }: { question: ExtractedQuestion }) {
  const items = [
    ['Options', String(question.optionCount)],
    ['Detected', formatTime(question.detectedAt)],
    ['Extraction', `${question.extractionLatencyMs.toFixed(1)} ms`],
    ['Source', question.source === 'simulator' ? 'Local simulator' : question.source],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-navy-600 pt-3 text-xs">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt className="text-slate-400">{name}</dt>
          <dd className="text-slate-200 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
