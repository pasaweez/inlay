import { describe, expect, it } from 'vitest';
import { createProject } from '../domain/project.ts';
import { openProjectStorage } from './projectStorage.ts';

// Node has no IndexedDB, so this is the path of a browser without it.
describe('projectStorage without IndexedDB', () => {
  it('loads nothing and saves nothing', async () => {
    const storage = await openProjectStorage();
    await storage.saveProject(createProject());
    await storage.clear();
    expect(await storage.loadProject()).toBeNull();
    expect(await storage.loadPhotos()).toStrictEqual([]);
  });
});
