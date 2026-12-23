import { describe, expect, it } from 'vitest';
import { overallPercent, readWithProgress, type LoadProgress } from '../../src/lib/skills-framework/loadProgress';

function streamed(headers: Record<string, string>) {
  const chunks = [new Uint8Array(150_000).fill(1), new Uint8Array(50_000).fill(2)];
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((c) => controller.enqueue(c));
      controller.close();
    },
  });
  return new Response(body, { headers });
}

describe('dataset load progress', () => {
  it('reports bytes against the content length and keeps the file intact', async () => {
    const seen: LoadProgress[] = [];
    const bytes = new Uint8Array(await readWithProgress(streamed({ 'content-length': '200000' }), (p) => seen.push(p)));
    expect([bytes.length, bytes[149_999], bytes[150_000]]).toEqual([200_000, 1, 2]);
    expect(seen.map((p) => p.fraction)).toEqual([0, 0.75]);
  });

  it('does not invent a percentage when the size is unknown or describes encoded bytes', async () => {
    for (const headers of [{}, { 'content-length': '90000', 'content-encoding': 'gzip' }] as Record<string, string>[]) {
      const seen: LoadProgress[] = [];
      await readWithProgress(streamed(headers), (p) => seen.push(p));
      expect(seen.every((p) => overallPercent(p) === null)).toBe(true);
    }
  });

  it('never moves backwards between phases', () => {
    const values = (['download', 'unpack', 'analyse', 'save'] as const).flatMap((phase) => [
      overallPercent({ phase, fraction: 0 })!,
      overallPercent({ phase, fraction: 1 })!,
    ]);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect([values[0], values.at(-1)]).toEqual([0, 100]);
  });
});
