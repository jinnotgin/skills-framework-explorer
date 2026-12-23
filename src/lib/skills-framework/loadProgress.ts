export type LoadPhase = 'download' | 'unpack' | 'analyse' | 'save';

export interface LoadProgress {
  phase: LoadPhase;
  /** 0–1 within the phase, or null when the phase cannot be measured. */
  fraction: number | null;
  loaded?: number;
  total?: number;
}

export type LoadProgressListener = (progress: LoadProgress) => void;

const RANGES: Record<LoadPhase, [number, number]> = {
  download: [0, 60],
  unpack: [60, 70],
  analyse: [70, 80],
  save: [80, 100],
};

/** Null means show an indeterminate bar. Analysis is one blocking step, so it holds at its start. */
export function overallPercent({ phase, fraction }: LoadProgress): number | null {
  if (phase === 'download' && fraction === null) return null;
  const [start, end] = RANGES[phase];
  return Math.round(start + (end - start) * Math.min(1, Math.max(0, fraction ?? 0)));
}

export async function readWithProgress(response: Response, report?: LoadProgressListener): Promise<ArrayBuffer> {
  if (!report || !response.body) return response.arrayBuffer();

  // Content-Length counts compressed bytes when the host encodes the file, so
  // it only describes what the reader sees for an unencoded response.
  const encoded = response.headers.get('content-encoding');
  const total = (!encoded && Number(response.headers.get('content-length'))) || undefined;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let reported = 0;
  report({ phase: 'download', fraction: total ? 0 : null, loaded, total });
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (loaded - reported >= 100_000) {
      reported = loaded;
      report({ phase: 'download', fraction: total ? loaded / total : null, loaded, total });
    }
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes.buffer;
}
