# Local PII Redactor

Paste text, get it back with names, emails, phone numbers and other personal data replaced by placeholders like `[PERSON_1]`, ready to paste into an AI tool. A second tab puts the originals back into the reply. It all runs in your browser tab; your text is never sent anywhere.

![The Redact tab: findings highlighted on the left, redacted text on the right](docs/screenshots/results-1440.png)

## Quick start

```sh
git clone https://github.com/samruddhisj26/local-pii-redactor.git
cd local-pii-redactor
npm install
npm run dev
```

Open the page, press **Load model** (about 110 MB once, then cached), paste text and press **Find PII**.

## How it works

- **Model:** `Xenova/bert-base-NER` (8-bit ONNX) runs in a Web Worker through [Transformers.js](https://huggingface.co/docs/transformers.js) and finds people, organisations and places.
- **Regex:** separate detectors find emails, phone numbers, IP addresses, card numbers and API keys.
- **Merge:** overlapping findings are resolved into one clean list of spans.
- **Placeholders:** each item gets a numbered placeholder; the same name always gets the same one. The mapping lives only in memory.

## Privacy

- Your text, the findings and the mapping never leave the tab.
- The only download is the model, once, from Hugging Face.
- The production build works offline and ships a Content-Security-Policy that blocks requests to anywhere else. `npm run e2e` checks this in a real Chrome.

It lowers the risk of leaking personal data; it is not a guarantee, so read the highlighted text before sharing. Details and known limits are in [docs/privacy-and-limits.md](docs/privacy-and-limits.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` / `npm run preview` | production build, then serve it |
| `npm test` | unit tests |
| `npm run e2e` | browser checks against the production build |

## Licence

MIT. The model is [`Xenova/bert-base-NER`](https://huggingface.co/Xenova/bert-base-NER), a conversion of [`dslim/bert-base-NER`](https://huggingface.co/dslim/bert-base-NER) (MIT).
