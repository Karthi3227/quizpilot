import type { SubmitEvent } from 'react';
import { Button } from '../../components/Button';
import { ErrorBanner } from '../../components/ErrorBanner';
import type { CloudAi } from '../../hooks/useCloudAi';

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
        Optional. While this is on, any question without a reliable local answer is sent to Groq
        automatically, with its options. Groq may log requests for up to 30 days. Your key stays in
        this panel&apos;s memory and is forgotten when the panel closes, so keep the panel open.
      </p>
      {cloud.hasKey && (
        <p className="mt-2 text-xs text-slate-300">
          This session: {cloud.sent} sent to Groq, {cloud.reused} saved{' '}
          {cloud.reused === 1 ? 'answer' : 'answers'} reused.
        </p>
      )}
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
