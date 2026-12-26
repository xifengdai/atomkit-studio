import { describe, expect, it } from 'vitest';
import { normalizeSpec, updateSpecBySelector } from './spec';
import type { AppSpec } from './types';

const canonicalCrmSpec = {
  schemaVersion: '1.0',
  name: 'Canonical CRM',
  description: 'Canonical server spec',
  theme: {
    mode: 'light',
    primaryColor: '#2563eb',
    accentColor: '#0ea5e9',
    radius: 16,
    font: 'inter',
    density: 'comfortable',
  },
  navigation: {
    brand: 'Canonical CRM',
    items: [
      { label: 'Overview', pageId: 'page_home' },
      { label: 'Customers', pageId: 'page_customers' },
    ],
  },
  pages: [
    {
      id: 'page_home',
      title: 'Overview',
      slug: 'home',
      blocks: [
        {
          id: 'hero_home',
          type: 'hero',
          title: 'Customer workspace',
          primaryCtaLabel: 'Add customer',
          primaryCtaPageId: 'page_customers',
        },
      ],
    },
    {
      id: 'page_customers',
      title: 'Customers',
      slug: 'customers',
      blocks: [
        { id: 'form_contact', type: 'recordForm', entityName: 'Contact', submitLabel: 'Save customer' },
        { id: 'table_contact', type: 'entityTable', entityName: 'Contact' },
      ],
    },
  ],
  entities: [
    {
      name: 'Contact',
      label: 'Contact',
      labelPlural: 'Contacts',
      fields: [
        { name: 'name', label: 'Full name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
      ],
    },
  ],
  settings: { language: 'zh-CN' },
};

describe('web AppSpec adapter', () => {
  it('adapts canonical server pages and blocks for the generic runtime', () => {
    const spec = normalizeSpec(canonicalCrmSpec);

    expect(spec).not.toBeNull();
    const app = spec as AppSpec;
    const customers = app.pages.find((page) => page.id === 'page_customers');

    expect(app.theme.colors.primary).toBe('#2563eb');
    expect(app.theme.primaryColor).toBe('#2563eb');
    expect(app.theme.radius).toBe(16);
    expect(app.navigation?.brand).toBe('Canonical CRM');
    expect(customers?.name).toBe('Customers');
    expect(customers?.path).toBe('/customers');

    const form = customers?.blocks.find((block) => block.id === 'form_contact');
    const table = customers?.blocks.find((block) => block.id === 'table_contact');
    expect(form?.props.entity).toBe('Contact');
    expect(form?.props.submitLabel).toBe('Save customer');
    expect(table?.props.entity).toBe('Contact');

    const hero = app.pages[0].blocks[0];
    expect(hero.props.primaryCta).toMatchObject({ label: 'Add customer', pageId: 'page_customers' });
  });

  it('keeps visual overrides in an immutable and server-compatible shape', () => {
    const spec = normalizeSpec(canonicalCrmSpec) as AppSpec;
    const next = updateSpecBySelector(
      spec,
      { blockId: 'hero_home', selectorLabel: 'hero' },
      { visual: { radius: 20, background: '#ecfdf5', shadow: 'md', flow: 'vertical' } },
    );

    expect(spec.visualOverrides).toBeUndefined();
    expect(next).not.toBe(spec);
    expect(next.visualOverrides?.hero_home).toMatchObject({ radius: 20, background: '#ecfdf5' });
    expect(next.pages[0].blocks[0].visual).toMatchObject({ radius: 20, flow: 'vertical' });
  });
});
