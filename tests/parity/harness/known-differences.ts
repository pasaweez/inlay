// Accepted differences between the old app and the new one. They count only with INLAY_CANDIDATE=new.
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from '@playwright/test';
import { candidateMode } from './candidate-mode.ts';

export type DifferenceKind =
  'pixels' | 'bytes' | 'state' | 'storage' | 'roles' | 'motion' | 'hover';

export interface KnownDifference {
  /** The title of the test. */
  test: string;
  /** The screen or label of one comparison. Without it, the whole test must fail. */
  comparison?: string;
  /** Without it, every kind of comparison with this name. */
  kind?: DifferenceKind;
  reason: string;
  /** A link to the decision that accepts it. */
  decision: string;
}

export const knownDifferences: KnownDifference[] = [];

const entriesFor = (title: string) =>
  candidateMode() === 'new'
    ? knownDifferences.filter((difference) => difference.test === title)
    : [];

const reached = new Set<KnownDifference>();

/** Fails when the candidate differs, or, for a listed difference, when it no longer does. */
export function expectParity(
  kind: DifferenceKind,
  name: string,
  candidate: unknown,
  reference: unknown,
) {
  const listed = entriesFor(test.info().title).find(
    (difference) =>
      difference.comparison === name && (difference.kind ?? kind) === kind,
  );
  if (!listed)
    return expect.soft(candidate, `${kind}: ${name}`).toStrictEqual(reference);
  reached.add(listed);
  expect
    .soft(
      isDeepStrictEqual(candidate, reference),
      `${kind}: ${name}: the difference "${listed.reason}" is gone, so remove it from the list`,
    )
    .toBe(false);
}

/** Call before a test. Returns the check to run after it. */
export function watchKnownDifferences() {
  const info = test.info();
  const entries = entriesFor(info.title);
  for (const entry of entries)
    if (!entry.comparison) info.fail(true, entry.reason);
  entries.forEach((entry) => reached.delete(entry));
  return () => {
    if (info.status !== 'passed') return;
    expect(
      entries.filter((entry) => entry.comparison && !reached.has(entry)),
      'listed differences that no comparison reached',
    ).toEqual([]);
  };
}
