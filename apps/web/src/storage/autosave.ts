import type { Project } from '../domain/types.ts';

// Long enough that a run of quick changes makes one write.
const SAVE_DELAY_MS = 500;

export interface Autosave {
  schedule(): void;
  cancel(): void;
}
/** Reads the Project when the delay ends, not when schedule() is called. */
export function createAutosave(options: {
  getProject: () => Project;
  saveProject: (project: Project) => Promise<void>;
  onFirstFailure: () => void;
}): Autosave {
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  // One message is enough. Each later change would fail in the same way.
  let hasReportedFailure = false;

  async function saveNow(): Promise<void> {
    try {
      await options.saveProject(options.getProject());
    } catch {
      if (hasReportedFailure) return;
      hasReportedFailure = true;
      options.onFirstFailure();
    }
  }

  return {
    schedule() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void saveNow(), SAVE_DELAY_MS);
    },
    cancel() {
      clearTimeout(saveTimer);
    },
  };
}
