import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import type { WorkflowRun, WorkflowRunEvent } from '../domain/types.js';

type WorkflowListener = {
  id: string;
  bookId: string;
  reply: ServerResponse;
};

const listeners = new Map<string, WorkflowListener>();

const formatSse = (event: WorkflowRunEvent) => `event: ${event.kind}\ndata: ${JSON.stringify(event)}\n\n`;

export class WorkflowEventsService {
  subscribe(bookId: string, reply: ServerResponse) {
    const id = randomUUID();
    const listener: WorkflowListener = { id, bookId, reply };
    listeners.set(id, listener);
    return () => {
      listeners.delete(id);
    };
  }

  publish(bookId: string, run: WorkflowRun) {
    const event: WorkflowRunEvent = {
      eventId: randomUUID(),
      kind: 'workflow-run-updated',
      bookId,
      run,
      sentAt: new Date().toISOString()
    };

    const payload = formatSse(event);
    for (const listener of listeners.values()) {
      if (listener.bookId !== bookId) {
        continue;
      }
      listener.reply.write(payload);
    }
  }

  heartbeat(bookId: string, reply: ServerResponse) {
    reply.write(`event: heartbeat\ndata: ${JSON.stringify({ bookId, sentAt: new Date().toISOString() })}\n\n`);
  }
}

export const workflowEvents = new WorkflowEventsService();
