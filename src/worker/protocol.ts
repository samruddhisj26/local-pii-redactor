// The message contract between the page and the worker. Both sides import
// these types, so a mismatch is a compile error instead of a runtime surprise.
//
// To add a feature later: add a request type to WorkerRequest and a matching
// reply to WorkerReply. `type` is the discriminant that narrows each union.
import type { ProgressInfo } from '@huggingface/transformers'
import type { DetectResult } from '../pipeline/detect.ts'
import type { RawToken } from '../pipeline/rawToken.ts'

export type { RawToken }

/** The library accepts only these two values for aggregation_strategy. */
export type Aggregation = 'none' | 'simple'

/** Neighbouring tokens merged by the library ('simple'). No index is provided. */
export interface GroupedEntity {
  entity_group: string // e.g. "PER"
  score: number
  word: string
}

export type Entity = RawToken | GroupedEntity

// Page -> worker. `id` lets the page match a reply to the request that caused it.
export interface LoadModelRequest {
  id: number
  type: 'load-model'
}
export interface NerRequest {
  id: number
  type: 'ner'
  text: string
  aggregation: Aggregation
}
// Phase 2: the model's raw output for the whole text (no chunking).
// Phase 3: the full detection pipeline.
export interface DetectRequest {
  id: number
  type: 'detect'
  text: string
}
export type WorkerRequest = LoadModelRequest | NerRequest | DetectRequest

// Worker -> page, replies. Each echoes the id of its request.
export interface ModelReadyResponse {
  id: number
  type: 'model-ready'
  loadMs: number
  libraryVersion: string
}
export type NerResponse = { id: number; type: 'ner-result'; inferenceMs: number } & (
  | { aggregation: 'none'; entities: RawToken[] }
  | { aggregation: 'simple'; entities: GroupedEntity[] }
)
export type DetectResponse = { id: number; type: 'detect-result' } & DetectResult
export interface ErrorResponse {
  id: number
  type: 'error'
  message: string
}
export type WorkerReply = ModelReadyResponse | NerResponse | DetectResponse
export type WorkerResponse = WorkerReply | ErrorResponse

// Worker -> page, events. These answer no request, so they carry no id and
// must never reach the request tracker.
export interface ProgressMessage {
  type: 'progress'
  info: ProgressInfo
}
// Posted once when the worker script has loaded and its message handler is
// attached.
export interface ReadyMessage {
  type: 'ready'
}
export type WorkerEvent = ProgressMessage | ReadyMessage

export type WorkerToPageMessage = WorkerResponse | WorkerEvent
