export type CandidateMode = 'old' | 'new';

/** Which app the candidate is. A wrong setup stops the run, so it never tests the old app by accident. */
export function candidateMode(): CandidateMode {
  const mode = process.env.INLAY_CANDIDATE;
  const address = process.env.INLAY_NEW_URL;
  if (mode === 'new') {
    if (!address)
      throw new Error('INLAY_CANDIDATE=new needs an address in INLAY_NEW_URL');
    return mode;
  }
  if (mode && mode !== 'old')
    throw new Error(`INLAY_CANDIDATE is "${mode}". It must be old or new`);
  if (!mode && process.env.CI)
    throw new Error('CI must set INLAY_CANDIDATE to old or new');
  if (address)
    throw new Error('INLAY_NEW_URL is set, so set INLAY_CANDIDATE=new');
  return 'old';
}
