export function AppHeader() {
  return (
    <header className="flex flex-col gap-4">
      <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
        Local <span className="bg-ink px-2 text-paper">PII</span> Redactor
      </h1>
      <p className="max-w-prose text-lg text-ink-soft">
        Paste text, and names, places, emails, phone numbers, IP addresses, card numbers and API keys are replaced with
        placeholders such as <span className="font-mono text-base text-ink">[PERSON_1]</span>. Later you can put the
        originals back.
      </p>
      <p className="max-w-prose border-l-4 border-ink pl-3 text-sm">
        <strong>Your text stays in this tab.</strong> The model runs here, in your browser. The only download is the
        model itself, once, from Hugging Face.
      </p>
    </header>
  )
}
