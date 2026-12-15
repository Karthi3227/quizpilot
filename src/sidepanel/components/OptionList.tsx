import type { QuestionOption } from '../../detection/detectionTypes';

export function OptionList({ options }: { options: readonly QuestionOption[] }) {
  return (
    <ol aria-label="Answer options" className="space-y-1.5">
      {options.map((option) => (
        <li
          key={option.optionId}
          className="flex gap-3 rounded-lg bg-navy-900 px-3 py-2 text-sm ring-1 ring-navy-600 ring-inset"
        >
          <span className="shrink-0 font-semibold text-violet-300">{option.optionId}</span>
          <span className="min-w-0 wrap-anywhere text-slate-200">{option.optionText}</span>
        </li>
      ))}
    </ol>
  );
}
