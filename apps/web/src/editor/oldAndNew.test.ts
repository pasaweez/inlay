import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readNewState,
  readOldState,
  startBothApps,
} from './bothApps.testing.ts';
import {
  addPhotos,
  createRandom,
  sendRandomInput,
  wait,
  type Session,
} from './userInputs.testing.ts';

const SEED_COUNT = Number(process.env.INLAY_SEEDS ?? 60);
const FIRST_SEED = Number(process.env.INLAY_FIRST_SEED ?? 1);
const INPUT_COUNT = 90;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function expectSame(session: Session, seed: number) {
  const where = `seed ${seed}, after: ${session.log.slice(-8).join(', ')}`;
  expect(readNewState(session), where).toEqual(readOldState(session));
  const newToasts = session.fresh.toasts;
  // The new UI shows "Template saved" itself.
  const oldToasts = session.old.toasts.filter((m) => m !== 'Template saved');
  expect(newToasts, where).toEqual(oldToasts);
}

/** Every History Step, as Undo shows it. */
async function compareHistory(session: Session, seed: number) {
  const { old, fresh } = session;
  while (old.app.hi > 0 || fresh.editor.store.getState().canUndo) {
    old.window.dispatch('keydown', { key: 'z', ctrlKey: true, target: {} });
    session.browser.window.dispatch('keydown', {
      key: 'z',
      ctrlKey: true,
      target: {},
    });
    session.log.push('undo all');
    await wait(20);
    expectSame(session, seed);
  }
}

describe('the same input to the old app and to the new Editor', () => {
  for (let seed = FIRST_SEED; seed < FIRST_SEED + SEED_COUNT; seed++)
    it(`gives the same state, seed ${seed}`, async () => {
      const session: Session = {
        ...(await startBothApps(seed % 3 === 0)),
        random: createRandom(seed * 7919),
        photoTool: 'zoom',
        fileCount: 0,
        log: [],
      };
      await addPhotos(session, 4);
      await wait(300);
      expectSame(session, seed);
      for (let input = 0; input < INPUT_COUNT; input++) {
        await sendRandomInput(session);
        expectSame(session, seed);
      }
      await compareHistory(session, seed);
    });
});
