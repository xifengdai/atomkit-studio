import type { TFunction } from '../i18n';
import type { StarterTemplate } from './templates';

export type TemplateCategoryFilter = StarterTemplate['category'] | 'All';

export interface TemplateFilterInput {
  category: TemplateCategoryFilter;
  query: string;
  t: TFunction;
}

/**
 * Build the searchable corpus for one template. Both the canonical Chinese
 * fields and their active-language rendering are indexed: source-keyed i18n
 * keeps the Chinese constants at rest, and English-mode users must still find
 * cards by the translated words visible on screen (and vice versa).
 */
export function templateSearchCorpus(template: StarterTemplate, t: TFunction): string {
  const localizedTags = template.tags.map((tag) => t(tag));
  return [
    template.name,
    template.description,
    ...template.tags,
    t(template.name),
    t(template.description),
    ...localizedTags,
  ]
    .join(' ')
    .toLowerCase();
}

/** Filter starter templates by the active category chip and free-text query. */
export function filterTemplates(
  templates: readonly StarterTemplate[],
  input: TemplateFilterInput,
): StarterTemplate[] {
  const term = input.query.trim().toLowerCase();
  return templates.filter((template) => {
    if (input.category !== 'All' && template.category !== input.category) return false;
    if (!term) return true;
    return templateSearchCorpus(template, input.t).includes(term);
  });
}
