// What the old app does today and should not. These run on the old app only, and nothing here is a
// requirement for the new app. Each one is fixed after parity, in its own change.
import { knownBugs } from '../harness/known-bugs.ts';
import { test } from '../harness/test.ts';

for (const bug of knownBugs)
  test(`${bug.id}: ${bug.title} @known-bug`, async ({ openApp }) => {
    await bug.show((options) => openApp('reference', options));
  });
