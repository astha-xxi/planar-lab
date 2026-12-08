import type { Point } from '../fourBar';
import type { SynthesisParameters, SynthesisResult } from './synthesisTypes';
import { runDifferentialEvolution } from './differentialEvolution';

export type SynthesisWorkerRequest =
  | { type: 'start'; requestId: number; target: Point[]; params: SynthesisParameters }
  | { type: 'cancel'; requestId: number };

export type SynthesisWorkerResponse =
  | { type: 'progress'; requestId: number; iteration: number; convergence: number[]; bestScore: number }
  | { type: 'complete'; requestId: number; result: SynthesisResult }
  | { type: 'cancelled'; requestId: number }
  | { type: 'error'; requestId: number; message: string };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<SynthesisWorkerRequest>) => void) | null;
  postMessage: (message: SynthesisWorkerResponse) => void;
};

let cancelledRequest: number | null = null;

workerScope.onmessage = (event) => {
  const message = event.data;
  if (message.type === 'cancel') {
    cancelledRequest = message.requestId;
    return;
  }
  if (message.type !== 'start') return;
  try {
    cancelledRequest = null;
    const run = runDifferentialEvolution(message.target, message.params, {
      cancelled: () => cancelledRequest === message.requestId,
      onProgress: (iteration, convergence, bestScore) =>
        workerScope.postMessage({ type: 'progress', requestId: message.requestId, iteration, convergence, bestScore }),
    });
    if (run.cancelled) {
      workerScope.postMessage({ type: 'cancelled', requestId: message.requestId });
      return;
    }
    const result: SynthesisResult = {
      candidates: run.candidates,
      best: run.result,
      iterations: run.iterations,
      validCandidates: run.candidates.filter(candidate => candidate.feasible).length,
      durationMs: run.durationMs,
      convergence: run.convergence,
      target: message.target,
    };
    workerScope.postMessage({ type: 'complete', requestId: message.requestId, result });
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      requestId: message.requestId,
      message: error instanceof Error ? error.message : 'Unknown worker error.',
    });
  }
};

