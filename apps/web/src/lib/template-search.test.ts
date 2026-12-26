import { describe, expect, it } from 'vitest';
import { STARTER_TEMPLATES } from './templates';
import { filterTemplates, type TemplateCategoryFilter } from './template-search';
import { translate } from '../i18n/translate';
import { enDictionary } from '../i18n/en';
import type { TFunction } from '../i18n';

const translateEn: TFunction = (source, params) => translate('en', source, params, enDictionary);
const translateZh: TFunction = (source, params) => translate('zh-CN', source, params);

function matchingIds(
  query: string,
  t: TFunction,
  category: TemplateCategoryFilter = 'All',
): string[] {
  return filterTemplates(STARTER_TEMPLATES, { category, query, t }).map((template) => template.id);
}

describe('filterTemplates localized search corpus', () => {
  it('returns every template for a blank query', () => {
    expect(matchingIds('   ', translateZh)).toHaveLength(STARTER_TEMPLATES.length);
  });

  it('matches canonical Chinese description words in zh-CN mode', () => {
    expect(matchingIds('菜单', translateZh)).toEqual(['cafe-booking']);
  });

  it('matches English words from translated descriptions in en mode (review MEDIUM regression)', () => {
    expect(matchingIds('menu', translateEn)).toEqual(['cafe-booking']);
  });

  it('matches translated tags that only exist after localization', () => {
    expect(matchingIds('negotiation', translateEn)).toEqual(['crm']);
  });

  it('keeps the canonical Chinese corpus searchable while English mode is active', () => {
    expect(matchingIds('菜单', translateEn)).toEqual(['cafe-booking']);
  });

  it('combines the category chip with the search term', () => {
    expect(matchingIds('menu', translateEn, 'Full Website')).toEqual(['cafe-booking']);
    expect(matchingIds('menu', translateEn, 'Landing Page')).toEqual([]);
  });

  it('returns an empty list for a term present in no corpus', () => {
    expect(matchingIds('zzz-no-such-template', translateEn)).toEqual([]);
  });
});
