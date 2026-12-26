import { describe, expect, it } from 'vitest';
import { withProjectRunLock } from './project-run-lock.js';

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('withProjectRunLock', () => {
  it('serializes critical run-start sections for one project', async () => {
    let active = 0;
    let maxActive = 0;
    const events: string[] = [];

    const task = async (name: string, ms: number): Promise<string> => withProjectRunLock('project-lock', async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      events.push(`${name}:start`);
      await delay(ms);
      events.push(`${name}:end`);
      active -= 1;
      return name;
    });

    const results = await Promise.all([task('a', 20), task('b', 10), task('c', 5)]);

    expect(results).toEqual(['a', 'b', 'c']);
    expect(maxActive).toBe(1);
    expect(events).toEqual([
      'a:start', 'a:end',
      'b:start', 'b:end',
      'c:start', 'c:end',
    ]);
  });

  it('allows different projects to enter their critical sections concurrently', async () => {
    let active = 0;
    let maxActive = 0;

    const task = (projectId: string, ms: number): Promise<string> => withProjectRunLock(projectId, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await delay(ms);
      active -= 1;
      return projectId;
    });

    const results = await Promise.all([task('project-a', 20), task('project-b', 20)]);

    expect(results.sort()).toEqual(['project-a', 'project-b']);
    expect(maxActive).toBe(2);
  });
});
