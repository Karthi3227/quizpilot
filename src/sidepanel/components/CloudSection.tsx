import type { SubmitEvent } from 'react';
import { Button } from '../../components/Button';
import { ErrorBanner } from '../../components/ErrorBanner';
import type { ExtractedQuestion } from '../../detection/detectionTypes';
import type { CloudAi } from '../../hooks/useCloudAi';
import { AnswerCard } from './AnswerCard';

/** Sends the shown question to Groq, only when the button is pressed. */
export function AskCloud({ cloud, question }: { cloud: CloudAi; question: ExtractedQuestion }) {
  const result = cloud.results[question.questionHash];
  const isLoading = result === 'loading';
  const isDone = typeof result === 'object' && result.ok;
  if (!result && !cloud.hasKey) return null;
  return (
    <div className="space-y-2">
      {cloud.hasKey && !isDone && (
        <>
          <Button className="w-full" busy={isLoading} onClick={() => void cloud.ask(question)}>
            {isLoading ? 'Asking Groq…' : 'Ask Cloud AI'}
          </Button>
          <p className="text-[11px] text-slate-400">
            Sends this question and its options to Groq. Nothing is sent until you click.
          </p>
        </>
      )}
      {isDone && <AnswerCard answer={result.answer} />}
      {typeof result === 'object' && !result.ok && <ErrorBanner message={result.message} />}
    </div>
  );
}

export function CloudSettings({ cloud }: { cloud: CloudAi }) {
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem('groq-key') as HTMLInputElement;
    const key = input.value;
    input.value = ''; // Do not leave it in the page.
    void cloud.turnOn(key);
  };
  return (
    <section aria-labelledby="cloud-heading" className="mt-4 border-t border-navy-600 pt-3">
      <h3 id="cloud-heading" className="text-xs font-semibold text-slate-400">
        Cloud AI (Groq): {cloud.hasKey ? 'on' : 'off'}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
        Optional. When you click Ask Cloud AI, that question and its options are sent to Groq. Groq
        may log requests for up to 30 days. Your key stays in this panel&apos;s memory and is
        forgotten when the panel closes.
      </p>
      {cloud.hasKey ? null : (
        <form onSubmit={submit} className="mt-3 space-y-2" autoComplete="off">
          <label htmlFor="groq-key" className="block text-xs text-slate-300">
            Groq API key
          </label>
          <input
            id="groq-key"
            name="groq-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
            className="w-full rounded-lg bg-navy-900 px-3 py-2 text-sm text-slate-100 ring-1 ring-navy-600 ring-inset"
          />
          <Button type="submit" variant="primary">
            Turn on cloud AI
          </Button>
        </form>
      )}
      {(cloud.hasKey || cloud.isAllowed) && (
        <Button className="mt-2" onClick={() => void cloud.turnOff()}>
          {cloud.hasKey ? 'Turn off and forget key' : 'Remove access to Groq'}
        </Button>
      )}
      {cloud.error && (
        <div className="mt-2">
          <ErrorBanner message={cloud.error} />
        </div>
      )}
    </section>
  );
}
