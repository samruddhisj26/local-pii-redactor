import type { ProgressInfo } from '@huggingface/transformers'
import { describe, expect, it } from 'vitest'
import { formatBytes, initialLoadProgress, reduceLoadProgress } from './loadProgress'

const NAME = 'Xenova/bert-base-NER'
const MODEL_FILE = 'onnx/model_quantized.onnx'

const reduceAll = (events: ProgressInfo[]) => events.reduce(reduceLoadProgress, initialLoadProgress)

describe('reduceLoadProgress', () => {
  it('follows the aggregate event during a download', () => {
    const state = reduceAll([
      { status: 'initiate', name: NAME, file: MODEL_FILE },
      { status: 'download', name: NAME, file: MODEL_FILE },
      { status: 'progress', name: NAME, file: MODEL_FILE, progress: 25, loaded: 25, total: 100 },
      { status: 'progress_total', name: NAME, progress: 25, loaded: 25, total: 100, files: {} },
    ])
    expect(state).toEqual({ percent: 25, loaded: 25, total: 100, currentFile: MODEL_FILE })
  })

  it('reaches 100 percent when a cached load reports everything at once', () => {
    // Cached files still emit one progress event with loaded === total.
    const state = reduceAll([
      { status: 'progress', name: NAME, file: 'config.json', progress: 100, loaded: 999, total: 999 },
      { status: 'progress_total', name: NAME, progress: 100, loaded: 999, total: 999, files: {} },
      { status: 'progress', name: NAME, file: MODEL_FILE, progress: 100, loaded: 1000, total: 1000 },
      { status: 'progress_total', name: NAME, progress: 100, loaded: 1999, total: 1999, files: {} },
      { status: 'done', name: NAME, file: MODEL_FILE },
    ])
    expect(state.percent).toBe(100)
    expect(state.loaded).toBe(state.total)
  })

  it('shows 100 on ready even if no aggregate event ever arrived', () => {
    const state = reduceAll([{ status: 'ready', task: 'token-classification', model: NAME }])
    expect(state.percent).toBe(100)
  })

  it('keeps the last file name when a file is done', () => {
    const state = reduceAll([
      { status: 'progress', name: NAME, file: 'tokenizer.json', progress: 50, loaded: 5, total: 10 },
      { status: 'done', name: NAME, file: 'tokenizer.json' },
    ])
    expect(state.currentFile).toBe('tokenizer.json')
  })

  it('clamps out-of-range percentages', () => {
    const over = reduceAll([{ status: 'progress_total', name: NAME, progress: 100.4, loaded: 1, total: 1, files: {} }])
    const under = reduceAll([{ status: 'progress_total', name: NAME, progress: -3, loaded: 0, total: 1, files: {} }])
    expect(over.percent).toBe(100)
    expect(under.percent).toBe(0)
  })

  it('does not mutate the previous state', () => {
    const before = { ...initialLoadProgress }
    reduceLoadProgress(initialLoadProgress, { status: 'ready', task: 't', model: 'm' })
    expect(initialLoadProgress).toEqual(before)
  })
})

describe('formatBytes', () => {
  it('picks a readable unit', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(108_952_255)).toBe('103.9 MB')
  })
})
