// The one place that says which model runs and how. The worker reads it to
// build the pipeline; the page reads it to show what is running.

export const MODEL_ID = 'Xenova/bert-base-NER'

// 'q8' maps to onnx/model_quantized.onnx (about 109 MB). The library would
// pick fp32 (431 MB) by itself on any non-wasm device, so it is pinned here.
export const MODEL_DTYPE = 'q8'

// Set explicitly. 'webgpu' does not fall back to wasm when unsupported (it
// throws) and would download the fp32 file. WebGPU is out of scope for now.
export const MODEL_DEVICE = 'wasm'
