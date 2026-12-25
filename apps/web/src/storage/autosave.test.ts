import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/project.ts';
import { createAutosave } from './autosave.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setUp(saveProject = vi.fn(() => Promise.resolve())) {
  const getProject = vi.fn(createProject);
  const onFirstFailure = vi.fn();
  const autosave = createAutosave({ getProject, saveProject, onFirstFailure });
  return { autosave, getProject, saveProject, onFirstFailure };
}

describe('Autosave', () => {
  it('saves once, 500 ms after the last change, and reads the Project then', async () => {
    const { autosave, getProject, saveProject } = setUp();
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(400);
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(499);
    expect(getProject).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saveProject).toHaveBeenCalledTimes(1);
  });

  it('can be cancelled', async () => {
    const { autosave, saveProject } = setUp();
    autosave.schedule();
    autosave.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveProject).not.toHaveBeenCalled();
  });

  it('tells only about the first failure', async () => {
    const { autosave, onFirstFailure, saveProject } = setUp(
      vi.fn(() => Promise.reject(new Error('full'))),
    );
    for (let i = 0; i < 2; i++) {
      autosave.schedule();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(saveProject).toHaveBeenCalledTimes(2);
    expect(onFirstFailure).toHaveBeenCalledTimes(1);
  });
});
