import type { ProgressInfo } from '@huggingface/transformers'

// Reduces the library's progress_callback events to what the progress bar
// shows. Pure, so it is unit tested without a worker or a download.

export interface LoadProgressState {
  percent: number // 0 to 100, overall
  loaded: number // bytes
  total: number // bytes
  currentFile: string | null
}

export const initialLoadProgress: LoadProgressState = {
  percent: 0,
  loaded: 0,
  total: 0,
  currentFile: null,
}

// Event shapes (library 4.3.2, src/utils/core.js):
//   initiate / download / done  per file, no byte counts
//   progress                    per file, loaded + total bytes
//   progress_total              aggregate over the files that have reported
//                               so far; the bar is driven by this one
//   ready                       the whole pipeline is built
//
// Two behaviours worth knowing:
// - A cached load is not silent. Each file still reports one progress event
//   with loaded === total, so the bar jumps to 100 instantly.
// - progress_total only counts files that already reported, so on a first
//   download the percentage can dip when a big file reports after small ones
//   finished. We do not smooth that; it shows what the library says.
export function reduceLoadProgress(state: LoadProgressState, info: ProgressInfo): LoadProgressState {
  switch (info.status) {
    case 'initiate':
    case 'download':
    case 'progress':
      return { ...state, currentFile: info.file }
    case 'progress_total':
      return {
        ...state,
        percent: clampPercent(info.progress),
        loaded: info.loaded,
        total: info.total,
      }
    case 'ready':
      // Covers any path that never produced a progress_total event.
      return { ...state, percent: 100, currentFile: null }
    default:
      return state
  }
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
