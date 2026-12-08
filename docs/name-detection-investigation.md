# Name detection investigation (2026-12-07)

The investigation scripts and raw outputs this refers to are kept out of the repository.

Question: why does the app sometimes label the given name of [the author's name] as a person and the surname as an organisation, and would another rule or another model do better?

Note: the scripts and outputs under `scripts/investigation/` contain [the author's name] in full, so that folder is git-ignored and not part of the published repository; this write-up keeps the findings and leaves the name out.

This is a 41-input sanity comparison to help choose a next step. It is not a benchmark. Everything below was run in Node (onnxruntime-node 1.30.0, device cpu), with @huggingface/transformers 4.3.2. The browser uses onnxruntime-web (WASM), which was not run here. No source under `src/` was changed.

## What was tested

- `scripts/investigation/names.json`: 41 inputs (the brief asked for about 24; I added 7 more variants of the user's name after the first run showed the failure depended on context). 43 expected persons, 10 expected organisations. Groups: the user's name in 13 contexts, 10 other South Asian inputs, East Asian, African, Arabic, Hispanic, Western controls, and organisations (Infosys, Tata Consultancy Services, University of Pune, Wipro, Flipkart, Initech, and two made-up startup names). 13 inputs are bare strings, 28 are sentences or sign-offs. Each input also lists "control" words (days, cities) that must not become PERSON or ORG.
- Scoring (per expected string): **correct** = spans of the right type whose union is exactly the string (a name split into two adjacent PERSON spans counts, because it redacts the same). **wrong-type** = the whole string is covered but at least one covering span has another type (the text is hidden, the label is wrong). **boundary** = right type but the span runs past the string (none occurred). **partial** = only some characters covered (leaks). **miss** = nothing covered (leaks). False positives = PERSON or ORG spans overlapping no expected string.
- Scripts: `make-names.mjs` (writes names.json), `run-model.mjs <id> <dtype> <label>` (all tokens, labels, scores, spans), `report.mjs` (tables), `analyse-current.mjs`, `run-rule-risk.mjs`, `lib.mjs`. Outputs in `scripts/investigation/out/` (`*.raw.txt` has every token including O with its label and score; `report.txt` has the full tables and every non-correct item).
- The scratch copy of the app's rule ("first labelled piece decides the word") reproduces `tokensToSpans` from `src/pipeline/nerSpans.ts` exactly on all 41 inputs for the current model (0 mismatches), so the rule comparison below is on the app's real behaviour.

## Results (rule "first", i.e. the app's current rule)

| Model (dtype, quantized file size) | Persons correct | wrong-type / partial / miss | Orgs correct | wrong-type / partial / miss | Bare / sentence persons | False pos. |
|---|---|---|---|---|---|---|
| Xenova/bert-base-NER, current (q8, 108,952,255 B) | 39/43 | 3 / 0 / 1 | 10/10 | 0 / 0 / 0 | 10/10, 29/33 | 0 |
| same, fp32 (431,172,606 B) | 41/43 | 1 / 0 / 1 | 10/10 | 0 / 0 / 0 | 10/10, 31/33 | 0 |
| Xenova/distilbert-base-multilingual-cased-ner-hrl (q8, 135,359,829 B) | 36/43 | 2 / 2 / 3 | 8/10 | 0 / 0 / 2 | 10/10, 26/33 | 0 |
| Mozilla/smart-pii-redactor-v1-onnx (q8, 20,116,600 B) | 38/43 | 4 / 1 / 0 | 2/10 | 2 / 1 / 5 | 7/10, 31/33 | 0 |
| onnx-community/bert-small-pii-detection-ONNX (q8, 28,748,527 B) | 39/43 | 2 / 1 / 1 | 7/10 | 2 / 0 / 1 | 8/10, 31/33 | 4 (1 on a control) |
| Horizon-Labs/pii-redactor-small (q8, 268,496,006 B) | 43/43 | 0 / 0 / 0 | 2/10 | 1 / 1 / 6 | 10/10, 33/33 | 0 |
| **Current model + "run" rule (below)** | 42/43 | 0 / 0 / 1 | 10/10 | 0 / 0 / 0 | not split | 0 |

Redaction reading: wrong-type still hides the text; partial and miss leak it. So the current model leaks 1 person (an all-lowercase name), and mislabels 3 (all the user's own name).

Model facts (from the hub, looked up 2026-12-07; all four loaded and ran in Node with this library version, q8 file, first try):

| Model | Architecture | Training data | Labels | Licence |
|---|---|---|---|---|
| Xenova/distilbert-base-multilingual-cased-ner-hrl | DistilBERT multilingual cased | Davlan's mix of news NER corpora for 10 languages (CoNLL03/02, ANERcorp, Europeana, I-CAB, Latvian NER, Paramopama, MSRA) | PER, ORG, LOC, DATE | afl-3.0 on the Davlan base card (the Xenova repo carries no licence tag) |
| Mozilla/smart-pii-redactor-v1-onnx | mMiniLMv2-L6-H384 (XLM-R tokenizer), 6 layers | project's own set of 385,669 chat messages, 8 languages | PERSON, PUBLIC_NAME, ORG, LOCATION, PRODUCT, DATE, STREET_ADDRESS, DOB, USERNAME, ID_IN_CONTEXT, SECRET_IN_CONTEXT (22 B-/I- labels + O) | apache-2.0 |
| onnx-community/bert-small-pii-detection-ONNX | BERT-small, uncased, English | beki/privy, gretelai/synthetic_pii_finance_multilingual, conll2003 | 24 types (PERSON, ORGANIZATION, LOCATION, EMAIL_ADDRESS, ...) | apache-2.0 |
| Horizon-Labs/pii-redactor-small | mmBERT-small (ModernBERT architecture, Gemma-2 tokenizer, multilingual) | ai4privacy/pii-masking-openpii-1.5m, nvidia/Nemotron-PII, gretelai/gretel-pii-masking-en-v1 | 29 types incl. PERSON, ORGANIZATION, LOCATION, EMAIL, PHONE, CREDIT_CARD, IP_ADDRESS, ... | apache-2.0 |

Also considered, not run (size or fit): onnx-community/multilang-pii-ner-ONNX (XLM-R base, MIT, 278,680,637 B q8, en/de/fr/it only), onnx-community/distilbert-NER-ONNX (65.8 MB, same CoNLL data as the current model), the 560 MB to 2 GB PII models.

## Diagnosis

1. **The model's own token labels are wrong; the word-level rule is not the cause.** In all three failures ("Hi [the author's name],", the invoice line, the "From:" header) every labelled piece of the surname is I-ORG (first piece 0.43/0.65/0.69, second piece 0.33/0.30/0.40), and the given name is PER. No piece of the surname says PER first, so no within-word rule can fix it. Across all 41 inputs only 2 of 122 entity words have pieces of two different types (the given name in the invoice line, Okonkwo), and summing scores per label across a word's pieces (with the library's top score, or with full softmax probabilities) changes the type of 0 words. The failure is across words: the model is unsure about the surname and a different context flips it.
2. **A cross-word rule fixes it here.** The "run" rule: when two entities of different type (one PERSON, one ORG) are separated only by a space, treat them as one name and pick the type with the larger summed probability. On this model it turns all 3 wrong-type cases into correct PERSON spans (persons 39/43 to 42/43), with no change on the 29 other person strings, the 4 Western controls, the 10 organisations, or false positives (0). It also merges "Min-jun Park" into one span. The one remaining leak is a name typed entirely in lowercase, which every cased model misses (the PII models that are uncased or multilingual cope better).
3. **Context matters a lot for this name, little for the rest.** Alone (just the name) and after "Dear", "Regards,", "My name is", or with "from Initech" it is PERSON; in 3 of 13 contexts it splits. The other 10 South Asian inputs and all other regional names were correct on the current model, so the test does not show a general weakness on South Asian names, but it does show that this particular surname is fragile (it tokenizes to four word pieces, with little evidence in either direction). Bare strings: 10/10 persons on the current model; sentences: 29/33, so bare strings are not a safe stand-in for real text.
4. **q8 vs fp32:** fp32 fixed 2 of the 3 failures by itself (u2 and u12 become correct; the invoice line stays wrong) and also joined "Min-jun Park". So quantization costs a little here, but the larger fix is the rule, and fp32 is 4x the download.

Risk of the run rule: it can only act on a person directly next to an organisation with no separator. On "Maria Okafor Google engineers joined." it labels "Maria Okafor Google" as one PERSON (over-redaction, label wrong, text still hidden). The current rule has its own failure there: "Contact Daniel Reyes Acme Corp for details." comes out as one ORG, and the run rule does not change that. It was designed after seeing these three failures, so 42/43 is not an independent estimate.

## Recommendation

Option 1 now: keep Xenova/bert-base-NER (q8) and add the cross-word run rule (about 20 lines in `entitiesFromWords.ts`, with tests built from the u2/u11/u12 fixtures). It costs no extra download and fixes every mislabel in this set without touching the controls.

Switching is not justified by this set. Horizon-Labs/pii-redactor-small is the only candidate that got every person right (43/43, including the lowercase name and bare/sentence alike), but it found 2 of 10 organisations (it treats ORGANIZATION as rarely worth flagging), is 268 MB (2.5x today's 109 MB), needs a 58-label mapping onto `SpanType` (and would partly overlap the regex detectors), and its WASM behaviour in the browser was not tested. Mozilla's model is tiny (20 MB) but misses most organisations and labels common Western names as PUBLIC_NAME. If person recall on unusual names becomes the priority, the follow-up is option 3 (Horizon for PERSON, current model for ORG, merged), which needs a bigger test set first and would be about 377 MB of download.

## What was implemented (2026-12-07)

The cross-word rule is in `src/pipeline/entitiesFromWords.ts` as `mergePersonOrgRuns`. It is narrower than the scratch "run" rule: it merges an adjacent PERSON and ORG (either order) only when the later word carries an I- tag; a B- tag keeps them separate. In all three recorded failures the surname's first labelled piece is I-ORG, so this scope was enough and the unconditional version was not needed. The type is the one with the larger summed piece score across the run.

With the real pipeline code on the same 41 inputs (`scripts/investigation/compare-real-pipeline.mjs`): persons correct 39/43 to 42/43 (u2, u11, u12 fixed; u13, the lowercase name, still missed), organisations 10/10 before and after, false positives 0 before and after.

Behaviour on the risky inputs, recorded as tests in `src/pipeline/personOrgRule.test.ts` (real model tokens, fixtures from `scripts/check-model-node.mjs`):
- "Maria Okafor Google engineers joined." stays two spans (PERSON, ORG), because "Google" is B-ORG. The scratch rule would have merged it.
- "Contact Daniel Reyes Acme Corp" is one ORG span: the model itself calls the whole run ORG, so the rule has nothing to do. Still a miss on the person.
- "Acme Corp Daniel Reyes joined the call." becomes one ORG span covering "Acme Corp Daniel Reyes", because "Reyes" is I-PER after an ORG run: this is the known over-merge.
- "Google Daniel Reyes joined." stays two spans, because "Daniel" is B-PER.

Fixtures: the invoice-line shape did not reproduce with any invented name (about 40 tried), so a fixture for it was recorded with the author's real name. That fixture and its test cases were removed before publishing; the greeting and From: fixtures use an invented name ("Sanvi Jadhao") that reproduces the same split, so the rule is still covered.

## Limits

- 41 inputs, one hand-picked set, one user name; counts of 1 to 3 are anecdotes. No confidence intervals.
- Node's onnxruntime-node, not the browser's onnxruntime-web; latency and WASM compatibility of the alternatives (notably ModernBERT in Horizon, and q8 `MatMulNBits` in Mozilla's card) were not checked in a browser.
- For the four alternatives I wrote the word-grouping and character-offset code myself (the app's `locateWords.ts` only handles BERT WordPiece); it handled all 41 inputs, but it is not the app's code.
- Training-data licences (ai4privacy, Nemotron-PII, gretel, beki/privy, Davlan's corpora) were not audited; only the model-repo licences above were read. The distilbert multilingual licence is on the original Davlan card, not the Xenova mirror.
- Types the alternative models emit beyond PERSON/ORG (PUBLIC_NAME, PRODUCT, ...) count as "wrong-type" here even if a product might reasonably want them.
- Disk and compute: about 880 MB downloaded in total (the 431 MB fp32 file was deleted from `node_modules` afterwards; the others are in the session scratchpad cache), and a few seconds of CPU per model after loading.
