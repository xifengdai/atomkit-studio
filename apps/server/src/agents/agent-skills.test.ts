import { afterEach, describe, expect, it } from 'vitest';
import { env } from '../env.js';
import {
  AGENT_SKILL_MOUNTS,
  buildAgentSkillsPrompt,
  clearAgentSkillCache,
  getAgentSkillMounts,
  listAgentSkillMounts,
  loadAgentSkill,
} from './agent-skills.js';

const originalSkillsDir = env.agentSkillsDir;

afterEach(() => {
  env.agentSkillsDir = originalSkillsDir;
  clearAgentSkillCache();
});

describe('pre-mounted agent skills', () => {
  it('mounts a skill on every agent role in the team', () => {
    for (const role of ['mike', 'emma', 'bob', 'alex', 'validator'] as const) {
      expect(AGENT_SKILL_MOUNTS[role].length).toBeGreaterThan(0);
    }
    expect(listAgentSkillMounts().map((entry) => entry.agent)).toEqual(['mike', 'emma', 'bob', 'alex', 'validator']);
  });

  it('mounts the installed frontend-design skill on Alex (frontend engineer)', () => {
    const mounts = getAgentSkillMounts('alex');
    const frontend = mounts.find((mount) => mount.id === 'frontend-design');
    expect(frontend?.installed).toBe(true);
    expect(frontend?.source).toBe('anthropics/skills');
    expect(frontend?.description.toLowerCase()).toContain('visual design');
    expect(frontend?.characters).toBeGreaterThan(1000);

    const prompt = buildAgentSkillsPrompt('alex');
    expect(prompt).toContain('Pre-mounted Agent Skills');
    expect(prompt).toContain('Mounted skill: frontend-design');
    expect(prompt).toContain('Mounted skill: theme-factory');
    expect(prompt).toContain('advisory');
  });

  it('injects role-specific skills into Mike, Emma, Bob and Validator prompts', () => {
    expect(buildAgentSkillsPrompt('mike')).toContain('internal-comms');
    expect(buildAgentSkillsPrompt('emma')).toContain('doc-coauthoring');
    expect(buildAgentSkillsPrompt('bob')).toContain('web-artifacts-builder');
    expect(buildAgentSkillsPrompt('validator')).toContain('webapp-testing');
    expect(buildAgentSkillsPrompt('system')).toBe('');
  });

  it('rejects unsafe skill ids and degrades gracefully when skills are not installed', () => {
    expect(loadAgentSkill('../secrets')).toBeNull();
    expect(loadAgentSkill('not-installed-skill')).toBeNull();

    env.agentSkillsDir = '/tmp/atomkit-missing-skills-dir';
    clearAgentSkillCache();
    const mounts = getAgentSkillMounts('alex');
    expect(mounts.every((mount) => mount.installed === false)).toBe(true);
    expect(buildAgentSkillsPrompt('alex')).toBe('');
  });
});
