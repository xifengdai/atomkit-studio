import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { AGENT_DISPLAY_NAMES, type AgentRole } from '@atomkit/shared';
import { env } from '../env.js';

/**
 * Pre-mounted Agent Skills.
 *
 * Skills are installed into the project with the `skills` CLI, for example:
 *   npx skills add https://github.com/anthropics/skills --skill frontend-design
 * and live under `.agents/skills/<id>/SKILL.md`. They are loaded here as
 * prompt guidance for the matching agent role. Only SKILL.md text is injected;
 * skill scripts and external packages are never executed by this runtime.
 */

export interface AgentSkillMount {
  id: string;
  source: string;
  installed: boolean;
  description: string;
  characters: number;
}

export interface LoadedAgentSkill {
  id: string;
  source: string;
  description: string;
  body: string;
}

export const AGENT_SKILL_MOUNTS: Record<AgentRole, string[]> = {
  mike: ['internal-comms'],
  emma: ['doc-coauthoring'],
  bob: ['web-artifacts-builder'],
  alex: ['frontend-design', 'theme-factory'],
  validator: ['webapp-testing'],
  iris: [],
  system: [],
};

const AGENT_SKILL_SOURCE = 'anthropics/skills';
const MAX_SKILL_CHARS = 24_000;
const SKILL_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const SKILL_ADVISORY =
  'Skill guidance is advisory inside this runtime: scripts, external npm installs or network steps referenced by a skill are unavailable. Apply the skill’s principles to the AppSpec / React / HTML work without claiming scripts were run.';

const cache = new Map<string, LoadedAgentSkill | null>();

function parseFrontmatter(raw: string): { description: string; body: string } {
  if (!raw.startsWith('---')) return { description: '', body: raw.trim() };
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return { description: '', body: raw.trim() };
  const header = raw.slice(3, end);
  const body = raw.slice(end + 4).trim();
  const lines = header.split(/\r?\n/);
  let description = '';
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const match = line.match(/^description:\s*(.*)$/);
    if (!match) continue;
    const inline = (match[1] ?? '').trim();
    if (inline && inline !== '>' && inline !== '|') {
      description = inline;
      break;
    }
    const parts: string[] = [];
    for (let next = index + 1; next < lines.length; next += 1) {
      const child = lines[next] ?? '';
      if (!/^\s+/.test(child)) break;
      parts.push(child.trim());
    }
    description = parts.join(' ').replace(/\s+/g, ' ').trim();
    break;
  }
  return { description, body };
}

/** Load one installed skill from `.agents/skills/<id>/SKILL.md` (cached per path). */
export function loadAgentSkill(id: string): LoadedAgentSkill | null {
  if (!SKILL_ID_PATTERN.test(id)) return null;
  const skillDir = path.resolve(env.agentSkillsDir, id);
  const root = path.resolve(env.agentSkillsDir);
  if (!skillDir.startsWith(`${root}${path.sep}`)) return null;
  const filePath = path.join(skillDir, 'SKILL.md');
  if (cache.has(filePath)) return cache.get(filePath) ?? null;
  if (!existsSync(filePath)) {
    cache.set(filePath, null);
    return null;
  }
  try {
    const raw = readFileSync(filePath, 'utf8').slice(0, MAX_SKILL_CHARS);
    const { description, body } = parseFrontmatter(raw);
    const loaded: LoadedAgentSkill = { id, source: AGENT_SKILL_SOURCE, description, body };
    cache.set(filePath, loaded);
    return loaded;
  } catch {
    cache.set(filePath, null);
    return null;
  }
}

export function clearAgentSkillCache(): void {
  cache.clear();
}

/** Metadata for the skills pre-mounted on one agent role. */
export function getAgentSkillMounts(role: AgentRole): AgentSkillMount[] {
  return (AGENT_SKILL_MOUNTS[role] ?? []).map((id) => {
    const skill = loadAgentSkill(id);
    return {
      id,
      source: AGENT_SKILL_SOURCE,
      installed: Boolean(skill),
      description: skill?.description ?? '',
      characters: skill?.body.length ?? 0,
    };
  });
}

export interface AgentSkillMountListEntry {
  agent: AgentRole;
  displayName: string;
  skills: AgentSkillMount[];
}

/** All pre-mounted agent skills (for API/UI display). */
export function listAgentSkillMounts(): AgentSkillMountListEntry[] {
  const roles: AgentRole[] = ['mike', 'emma', 'bob', 'alex', 'validator'];
  return roles.map((agent) => ({
    agent,
    displayName: AGENT_DISPLAY_NAMES[agent] ?? agent,
    skills: getAgentSkillMounts(agent),
  }));
}

/**
 * Prompt block injected into a role's model calls. Returns an empty string
 * when no skill files are installed for that role.
 */
export function buildAgentSkillsPrompt(role: AgentRole): string {
  const mounts = getAgentSkillMounts(role);
  const loaded = mounts
    .map((mount) => loadAgentSkill(mount.id))
    .filter((skill): skill is LoadedAgentSkill => Boolean(skill));
  if (loaded.length === 0) return '';
  const sections = loaded.map((skill) => [
    `### Mounted skill: ${skill.id} (source: ${skill.source})`,
    skill.description ? `Purpose: ${skill.description}` : '',
    skill.body,
  ].filter(Boolean).join('\n'));
  return [
    '## Pre-mounted Agent Skills',
    SKILL_ADVISORY,
    ...sections,
  ].join('\n\n');
}
