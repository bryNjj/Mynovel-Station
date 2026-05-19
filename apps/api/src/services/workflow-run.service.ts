import path from 'node:path';
import type { WorkflowRun, WorkflowStep } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { paths, writeJson } from '../storage/file-store.js';
import { workflowEvents, WorkflowEventsService } from './workflow-events.service.js';

const terminalStatuses = new Set<WorkflowRun['status']>(['completed', 'failed', 'cancelled', 'interrupted']);

type ActiveWorkflowContext = {
  controller: AbortController;
  cancelRequested: boolean;
  reason?: string;
};

const cloneRun = (run: WorkflowRun): WorkflowRun => ({
  ...run,
  steps: run.steps.map((step) => ({ ...step })),
  error: run.error ? { ...run.error } : undefined,
  resultRefs: run.resultRefs ? [...run.resultRefs] : undefined
});

const resolveCurrentStepIndex = (run: WorkflowRun) => {
  const runningIndex = run.steps.findIndex((step) => step.status === 'running');
  if (runningIndex !== -1) {
    return runningIndex;
  }
  return Math.min(run.stepIndex, Math.max(run.steps.length - 1, 0));
};

export class WorkflowCancelledError extends Error {
  constructor(message = '工作流已被用户终止') {
    super(message);
    this.name = 'WorkflowCancelledError';
  }
}

export const isAbortError = (error: unknown) => error instanceof Error && error.name === 'AbortError';

export class WorkflowRunService {
  private readonly activeRuns = new Map<string, ActiveWorkflowContext>();

  constructor(
    private readonly books: BookRepository,
    private readonly events: WorkflowEventsService
  ) {}

  private runsPath(bookId: string) {
    return path.join(paths.booksDir, bookId, 'workflow', 'runs.json');
  }

  isTerminalStatus(status: WorkflowRun['status']) {
    return terminalStatuses.has(status);
  }

  createAbortController(runId: string) {
    const controller = new AbortController();
    this.activeRuns.set(runId, { controller, cancelRequested: false });
    return controller;
  }

  release(runId: string) {
    this.activeRuns.delete(runId);
  }

  async saveRun(bookId: string, run: WorkflowRun): Promise<WorkflowRun> {
    const runs = await this.books.getWorkflowRuns(bookId);
    const existingIndex = runs.findIndex((item) => item.id === run.id);
    const existing = existingIndex === -1 ? undefined : runs[existingIndex];

    if (existing && this.isTerminalStatus(existing.status) && existing.status !== run.status) {
      return existing;
    }

    const nextRun = cloneRun(run);
    if (existingIndex === -1) {
      runs.unshift(nextRun);
    } else {
      runs[existingIndex] = nextRun;
    }

    await writeJson(this.runsPath(bookId), runs);
    this.events.publish(bookId, nextRun);
    return nextRun;
  }

  async cancelRun(bookId: string, runId: string, reason = '用户终止工作流'): Promise<WorkflowRun> {
    const runs = await this.books.getWorkflowRuns(bookId);
    const existingIndex = runs.findIndex((item) => item.id === runId);
    if (existingIndex === -1) {
      throw new Error('未找到指定工作流');
    }

    const existing = cloneRun(runs[existingIndex]);
    if (this.isTerminalStatus(existing.status)) {
      return existing;
    }

    const stepIndex = resolveCurrentStepIndex(existing);
    const step = existing.steps[stepIndex];
    if (step) {
      existing.steps[stepIndex] = {
        ...step,
        status: step.status === 'completed' ? 'completed' : 'skipped',
        message: reason,
        startedAt: step.startedAt ?? new Date().toISOString(),
        finishedAt: step.finishedAt ?? new Date().toISOString()
      } satisfies WorkflowStep;
      existing.stepIndex = stepIndex;
    }

    existing.status = 'cancelled';
    existing.finishedAt = new Date().toISOString();
    delete existing.error;

    runs[existingIndex] = existing;
    await writeJson(this.runsPath(bookId), runs);
    this.events.publish(bookId, existing);

    const active = this.activeRuns.get(runId);
    if (active) {
      active.cancelRequested = true;
      active.reason = reason;
      active.controller.abort(new WorkflowCancelledError(reason));
    }

    return existing;
  }

  async throwIfCancellationRequested(run: Pick<WorkflowRun, 'id' | 'bookId'>) {
    const active = this.activeRuns.get(run.id);
    if (active?.cancelRequested) {
      throw new WorkflowCancelledError(active.reason);
    }

    const runs = await this.books.getWorkflowRuns(run.bookId);
    const current = runs.find((item) => item.id === run.id);
    if (current?.status === 'cancelled' || current?.status === 'interrupted') {
      throw new WorkflowCancelledError(current.error?.message || '工作流已被用户终止');
    }
  }
}

const workflowRunRepository = new BookRepository();
export const workflowRuns = new WorkflowRunService(workflowRunRepository, workflowEvents);
