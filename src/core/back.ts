/** What the Back button of a phone does. The nearest thing closes first, so nobody loses work with one touch. */
export type BackStep = 'close-dialog' | 'stop-job' | 'to-pages' | 'home' | 'leave';

export function backStep({ dialog, job, result, tool }: { dialog: boolean; job: boolean; result: boolean; tool: string | null }): BackStep {
  if (dialog) return 'close-dialog';
  if (job) return 'stop-job';
  if (result) return 'to-pages';
  return tool === null ? 'leave' : 'home';
}
