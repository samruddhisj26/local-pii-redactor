// Runs the same model id, dtype and options as the worker, in Node. Node uses
// onnxruntime-node (native), the browser uses onnxruntime-web (WASM), so this
// shows the real output SHAPE, not browser behaviour or speed.
//
// Usage (the first run downloads about 110 MB into node_modules/.../.cache):
//   node scripts/check-model-node.mjs                  print the tokens for each sentence
//   node scripts/check-model-node.mjs --save-fixtures  also write src/pipeline/fixtures/<name>.json
//
// The fixtures are what the alignment tests run against, so they hold the
// model's real answers, including its mistakes. Re-run only when you want to
// change the sentences; the tests never call the model.
import { mkdirSync, writeFileSync } from 'node:fs'
import { pipeline } from '@huggingface/transformers'

const SENTENCES = {
  // The case the library's 'simple' grouping gets wrong: "##or" is labelled O.
  okafor: 'Maria Okafor emailed Daniel Reyes from Acme Corp in Lisbon.',
  // The same name twice, so a cursor that does not move forward would reuse the first one.
  'repeated-name': 'Anna Lopez saw Anna Lopez again, and later Anna waved at Lopez.',
  // Hyphens and apostrophes (straight and curly) split a name into several tokens.
  'hyphen-apostrophe': 'Mary-Jane O’Brien-Smith met Sean O\'Connor in Dublin.',
  // Accents, an umlaut, a Polish letter and a tilde.
  'non-ascii': 'José Müller-Łukasiewicz visited São Paulo with Zoë.',
  // An address inside a sentence: the model sees "daniel . reyes @ acme - corp . com" pieces.
  'email-in-text': 'Please write to Daniel Reyes at daniel.reyes@acme-corp.com about the Lisbon office.',
  // Things that do not appear literally in the tokens: an emoji becomes [UNK] (and is
  // missing from the output), a zero-width space and a soft hyphen are deleted by the tokenizer.
  'unknown-and-invisible': 'Contact Jo\u200bhn Smith 😀 or Ana\u00adlise Rey today.',
  // Tabs, repeated spaces and Windows line breaks between words.
  whitespace: 'Dear  Sam\tCarter,\r\n\r\nthanks from Berlin.',
  // The model labels one person's name with two types: the given name B-PER, the surname
  // I-ORG (or I-LOC/I-MISC pieces mixed in). "Sanvi Jadhao" is invented; it reproduces
  // the split in these two shapes.
  'split-name-greeting': 'Hi Sanvi Jadhao, your order has shipped.',
  'split-name-from-header': 'From: Sanvi Jadhao <sanvi.jadhao@example.com>',
  // A person directly followed by an organisation, no word between (the cost of the cross-word rule).
  'person-then-org': 'Maria Okafor Google engineers joined.',
  'contact-person-org': 'Contact Daniel Reyes Acme Corp',
  // An organisation directly followed by a person: the person's surname is I-PER in one, B-PER in the other.
  'org-then-person-i': 'Acme Corp Daniel Reyes joined the call.',
  'org-then-person-b': 'Google Daniel Reyes joined.',
}

const saveFixtures = process.argv.includes('--save-fixtures')
const classifier = await pipeline('token-classification', 'Xenova/bert-base-NER', { dtype: 'q8', device: 'cpu' })

for (const [name, text] of Object.entries(SENTENCES)) {
  // ignore_labels: [] keeps the O tokens. Without it the library drops them, and
  // alignment cannot tell "this token is outside an entity" from "this token is missing".
  const output = await classifier(text, { ignore_labels: [] })
  // Copy the four documented fields only; the library's types also promise
  // start/end offsets that its code never sets.
  const tokens = output.map(({ entity, score, index, word }) => ({ entity, score, index, word }))
  console.log(`--- ${name}: ${JSON.stringify(text)}`)
  console.log(tokens.map((t) => `${t.index}:${t.word}/${t.entity}`).join('  '))

  if (saveFixtures) {
    const directory = new URL('../src/pipeline/fixtures/', import.meta.url)
    mkdirSync(directory, { recursive: true })
    writeFileSync(new URL(`${name}.json`, directory), JSON.stringify({ text, tokens }, null, 1) + '\n')
  }
}

// Kept from phase 2: the library's own grouping, to see why we do not use it.
const grouped = await classifier(SENTENCES.okafor, { aggregation_strategy: 'simple' })
console.log("--- the library's 'simple' grouping of the first sentence")
console.log(JSON.stringify(grouped, null, 1))
