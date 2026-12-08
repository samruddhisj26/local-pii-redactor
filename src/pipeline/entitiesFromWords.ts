import { isBlankText, type PlacedWord } from './locateWords.ts'
import type { RawToken } from './rawToken.ts'

/** An entity in the model's own vocabulary: `tag` is "PER", "ORG", "LOC" or "MISC". */
export interface Entity {
  start: number
  end: number
  tag: string
  score: number
}

// Characters that join two name words when they sit between them with no
// space: Mary-Jane, O'Brien, O’Brien. The model labels them O, so without
// this rule "O’Brien" would be cut in three.
const NAME_CONNECTORS = new Set(['-', "'", '’', '‐', '‑'])

interface WordLabel {
  startsEntity: boolean // B- (or S-) tag
  tag: string
  scoreSum: number
  labelledPieces: number
}

interface OpenEntity {
  start: number
  end: number
  tag: string
  scoreSum: number
  labelledPieces: number
  startsEntity: boolean // whether the entity's first word carries a B- tag
  scoreByTag: Record<string, number> // summed piece scores per type, for mergePersonOrgRuns
}

/**
 * Turns located words into entities, in two steps.
 *
 * 1. Word level: a word is an entity if ANY of its pieces has an entity label,
 *    even when other pieces say O. The first labelled piece decides the tag and
 *    whether it starts a new entity. This is what repairs "Okafor" = Ok, ##af
 *    (I-PER) + ##or (O): the whole word is a person.
 * 2. B-/I- scheme: a B- word starts a new entity. An I- word continues the
 *    previous entity when the type is the same and only whitespace lies between
 *    them (a word that is not an entity in between breaks the chain, because
 *    its letters are not whitespace). Two words with only a hyphen or apostrophe
 *    between them, and the same type, always join, whatever their prefixes.
 *    Any other I- word starts a new entity.
 *
 * 3. Cross-word repair: see mergePersonOrgRuns.
 *
 * Score of an entity: the mean of the scores of its pieces that carry an
 * entity label. Pieces repaired from O are left out, because their score is
 * the probability of O, not of the entity.
 */
export function groupWordsIntoEntities(text: string, words: readonly PlacedWord[]): Entity[] {
  const entities: OpenEntity[] = []
  for (const word of words) {
    const label = labelWord(word.tokens)
    if (!label) continue

    const previous = entities[entities.length - 1]
    if (previous && continues(previous, label, text.slice(previous.end, word.start))) {
      previous.end = word.end
      previous.scoreSum += label.scoreSum
      previous.labelledPieces += label.labelledPieces
      previous.scoreByTag[label.tag] += label.scoreSum
    } else {
      entities.push({
        start: word.start,
        end: word.end,
        tag: label.tag,
        scoreSum: label.scoreSum,
        labelledPieces: label.labelledPieces,
        startsEntity: label.startsEntity,
        scoreByTag: { [label.tag]: label.scoreSum },
      })
    }
  }
  return mergePersonOrgRuns(text, entities).map(({ start, end, tag, scoreSum, labelledPieces }) => ({
    start,
    end,
    tag,
    score: scoreSum / labelledPieces,
  }))
}

function labelWord(pieces: readonly RawToken[]): WordLabel | null {
  const labelled = pieces.filter((piece) => piece.entity !== 'O')
  if (labelled.length === 0) return null

  const first = labelled[0].entity
  const hasPrefix = first[1] === '-'
  return {
    startsEntity: hasPrefix && (first[0] === 'B' || first[0] === 'S'),
    tag: hasPrefix ? first.slice(2) : first,
    scoreSum: labelled.reduce((sum, piece) => sum + piece.score, 0),
    labelledPieces: labelled.length,
  }
}

function continues(previous: OpenEntity, label: WordLabel, gap: string): boolean {
  if (previous.tag !== label.tag) return false
  if (NAME_CONNECTORS.has(gap)) return true
  return !label.startsEntity && isBlankText(gap)
}

const PERSON_AND_ORG = new Set(['PER', 'ORG'])

/**
 * Joins a PER entity and an ORG entity that touch, in either order, into one
 * entity whose type is the one with the larger summed piece score.
 *
 * Why: bert-base-NER sometimes types the two words of one name differently,
 * e.g. the given name B-PER and every piece of the surname I-ORG, which would
 * otherwise redact "Jane" as a person and "Doe" as an organisation.
 *
 * It only joins when the later word carries an I- tag, so the model itself says
 * "this continues an entity" while disagreeing on the type. A B- tag means the
 * model saw a new entity start, and those stay separate. Gaps are joined the same
 * way as in step 2: whitespace only, or one hyphen/apostrophe.
 *
 * Known cost: a person directly followed by a company name that the model
 * labelled I-ORG (no word between) becomes one entity.
 */
function mergePersonOrgRuns(text: string, entities: OpenEntity[]): OpenEntity[] {
  const merged: OpenEntity[] = []
  for (const entity of entities) {
    const previous = merged[merged.length - 1]
    const gap = previous ? text.slice(previous.end, entity.start) : ''
    const touches = NAME_CONNECTORS.has(gap) || isBlankText(gap)
    const isPersonOrgPair = previous && previous.tag !== entity.tag && PERSON_AND_ORG.has(previous.tag) && PERSON_AND_ORG.has(entity.tag)
    if (previous && isPersonOrgPair && touches && !entity.startsEntity) {
      const scoreByTag = {
        PER: (previous.scoreByTag.PER ?? 0) + (entity.scoreByTag.PER ?? 0),
        ORG: (previous.scoreByTag.ORG ?? 0) + (entity.scoreByTag.ORG ?? 0),
      }
      merged[merged.length - 1] = {
        start: previous.start,
        end: entity.end,
        tag: scoreByTag.PER >= scoreByTag.ORG ? 'PER' : 'ORG',
        scoreSum: previous.scoreSum + entity.scoreSum,
        labelledPieces: previous.labelledPieces + entity.labelledPieces,
        startsEntity: previous.startsEntity,
        scoreByTag,
      }
    } else {
      merged.push(entity)
    }
  }
  return merged
}
