import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js';

env.allowLocalModels = false;

let transcriber = null;
let currentModelId = 'onnx-community/whisper-base';
let loading = false;

async function ensureModel(modelId = currentModelId) {
  if (transcriber && currentModelId === modelId) return transcriber;
  if (loading) return null;
  loading = true;
  currentModelId = modelId;
  const label = modelId.includes('base') ? 'Whisper Base (High Accuracy)' : 'Whisper Tiny (Fast)';
  self.postMessage({ type: 'status', status: 'loading', message: `Loading ${label}...` });

  try {
    transcriber = await pipeline('automatic-speech-recognition', modelId, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p) => {
        if (p.status === 'progress' && typeof p.progress === 'number') {
          self.postMessage({
            type: 'status',
            status: 'loading',
            message: `Downloading ${label}: ${Math.round(p.progress)}%`,
          });
        }
      },
    });
    self.postMessage({ type: 'status', status: 'ready', message: `${label} Ready` });
    return transcriber;
  } catch (err) {
    self.postMessage({ type: 'status', status: 'error', message: `Model load failed: ${err.message}` });
    return null;
  } finally {
    loading = false;
  }
}

function cleanTranscript(raw) {
  if (!raw) return '';
  let txt = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*(?:music|applause|laughter|sigh|cough|noise|inaudible|silence)[^)]*\)/gi, ' ')
    .replace(/[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Filter out common Whisper silence hallucinations
  if (!txt || txt.length < 2) return '';
  if (/^(thank you\.?|thanks for watching\.?|you\.?|bye\.?|uh\.?|um\.?|\.+)$/i.test(txt)) return '';
  // Collapse 3+ repeated words (e.g., "the the the the")
  txt = txt.replace(/\b(\w+)(?:\s+\1){2,}\b/gi, '$1');
  return txt.trim();
}

self.onmessage = async (e) => {
  const { type, audio, language, translate, modelId, startTime, endTime } = e.data || {};
  if (type === 'init') {
    await ensureModel(modelId || currentModelId);
    return;
  }
  if (type === 'transcribe' && audio) {
    const pipe = await ensureModel(modelId || currentModelId);
    if (!pipe) return;
    try {
      const opts = {
        chunk_length_s: 20,
        stride_length_s: 3,
        return_timestamps: false,
        no_repeat_ngram_size: 3,
      };
      if (translate) {
        opts.task = 'translate';
        if (language && language !== 'auto') opts.language = language;
      } else if (language && language !== 'auto') {
        opts.language = language;
        opts.task = 'transcribe';
      }
      const result = await pipe(audio, opts);
      const text = cleanTranscript(result?.text || '');
      if (text) {
        self.postMessage({
          type: 'cue',
          text,
          startTime,
          endTime,
        });
      }
    } catch (err) {
      self.postMessage({ type: 'status', status: 'error', message: err.message });
    }
  }
};
