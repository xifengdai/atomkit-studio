import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  Menu,
  X,
  Check,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Zap,
  Users,
  CalendarDays,
  BarChart3,
  FileText,
  Star,
  Box,
  MessageSquare,
} from 'lucide-react';
import type { AppBlock, AppSpec, RecordItem, VisualBlockStyle } from '../lib/types';
import { applyCountExpression, getEntity, getString } from '../lib/spec';
import { useRecords } from '../lib/queries';
import { useT } from '../i18n';
import { useDataScope, useRuntimeNavigation } from './context';
import { EntityTable, RecordForm } from './DataControls';
import { Game2048Block } from './Game2048';

const ICONS: Record<string, typeof Sparkles> = {
  sparkles: Sparkles,
  shield: ShieldCheck,
  zap: Zap,
  users: Users,
  calendar: CalendarDays,
  chart: BarChart3,
  file: FileText,
  star: Star,
  box: Box,
  message: MessageSquare,
};

type UnknownRecord = Record<string, unknown>;

interface CardItem {
  title: string;
  description?: string;
  meta?: string;
  badge?: string;
  imageUrl?: string;
}

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === 'object' ? value as UnknownRecord : {};
}

function asRecordArray(value: unknown): UnknownRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is UnknownRecord => Boolean(item) && typeof item === 'object');
}

function asCardItems(value: unknown): CardItem[] {
  return asRecordArray(value).map((item) => ({
    title: getString(item, 'title'),
    description: getString(item, 'description') || undefined,
    meta: getString(item, 'meta') || undefined,
    badge: getString(item, 'badge') || undefined,
    imageUrl: getString(item, 'imageUrl') || undefined,
  }));
}

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== false && value !== '';
}

function numberProp(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stringArrayProp(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.map((item) => String(item)) : undefined;
}

function BlockShell({ block, className = '', children }: { block: AppBlock; className?: string; children: ReactNode }) {
  const visual: VisualBlockStyle | undefined = block.visual;
  const style: CSSProperties = {
    borderRadius: typeof visual?.radius === 'number' ? visual.radius : undefined,
    background: visual?.background && visual.background !== 'transparent' ? visual.background : undefined,
    boxShadow: visual?.shadow && visual.shadow !== 'none' ? shadowFor(visual.shadow) : undefined,
    ['--visual-flow' as string]: visual?.flow,
  };
  return (
    <section
      id={block.id}
      data-block-id={block.id}
      data-block-type={block.type}
      data-flow={visual?.flow}
      className={`runtime-block runtime-block-${block.type} ${className}`}
      style={style}
    >
      {children}
    </section>
  );
}

function shadowFor(level: NonNullable<VisualBlockStyle['shadow']>): string {
  if (level === 'sm') return '0 2px 8px rgba(15,23,42,.08)';
  if (level === 'lg') return '0 24px 60px rgba(15,23,42,.18)';
  if (level === 'md') return '0 10px 30px rgba(15,23,42,.12)';
  return 'none';
}

interface RuntimeLinkProps {
  link: unknown;
  spec: AppSpec;
  className?: string;
  children?: ReactNode;
}

function RuntimeLink({ link, spec, className, children }: RuntimeLinkProps) {
  const t = useT();
  const navigate = useRuntimeNavigation();
  const linkRecord = asRecord(link);
  const label = getString(linkRecord, 'label', t('了解更多'));
  const pageId = getString(linkRecord, 'pageId');
  let href = getString(linkRecord, 'href');
  if (!href) {
    const action = asRecord(linkRecord.action);
    const actionType = getString(action, 'type');
    const target = getString(action, 'target');
    if (target && (actionType === 'anchor' || actionType === 'scroll' || actionType === 'scrollTo')) {
      href = target.startsWith('#') ? target : `#${target}`;
    }
  }
  const classNameValue = className ?? 'runtime-button runtime-button-primary';

  if (pageId && spec.pages.some((page) => page.id === pageId)) {
    return <button type="button" className={classNameValue} onClick={() => navigate(pageId)}>{children ?? label}</button>;
  }
  if (href.startsWith('#') && href.length > 1) {
    const anchorId = href.slice(1);
    const targetExists = spec.pages.some((page) => page.blocks.some((block) => block.id === anchorId));
    if (!targetExists) {
      return <span className={classNameValue} aria-disabled="true">{children ?? label}</span>;
    }
    return (
      <button
        type="button"
        className={classNameValue}
        onClick={() => {
          const target = document.getElementById(anchorId);
          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      >
        {children ?? label}
      </button>
    );
  }
  if (href) {
    const external = /^https?:/i.test(href);
    return <a className={classNameValue} href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer noopener' : undefined}>{children ?? label}</a>;
  }
  return <span className={classNameValue} aria-disabled="true">{children ?? label}</span>;
}

function NavbarBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  const navigate = useRuntimeNavigation();
  const [open, setOpen] = useState(false);
  const props = block.props;
  const brand = getString(props, 'brandLabel', spec.theme.brandName || spec.app.name);
  const links: unknown[] = Array.isArray(props.links) ? props.links : (spec.navigation?.items ?? []);
  const ctaLabel = getString(props, 'ctaLabel');
  const ctaPageId = getString(props, 'ctaPageId');

  return (
    <BlockShell block={block} className="runtime-navbar-shell">
      <nav className="runtime-navbar" aria-label={t('应用导航')}>
        <button type="button" className="runtime-brand" onClick={() => navigate(spec.settings?.defaultPageId ?? spec.pages[0].id)}>
          <span className="runtime-brand-dot" />
          <span data-field-path={`${block.id}.props.brandLabel`}>{brand}</span>
        </button>
        <div className={`runtime-nav-links ${open ? 'is-open' : ''}`}>
          {links.map((link, index) => {
            const linkRecord = asRecord(link);
            const label = getString(linkRecord, 'label', t('页面 {index}', { index: index + 1 }));
            const pageId = getString(linkRecord, 'pageId');
            const href = getString(linkRecord, 'href');
            if (pageId) {
              return <button key={`${pageId}-${index}`} type="button" onClick={() => { navigate(pageId); setOpen(false); }}>{label}</button>;
            }
            if (href) return <a key={`${href}-${index}`} href={href}>{label}</a>;
            return <span key={index}>{label}</span>;
          })}
          {ctaLabel && ctaPageId && (
            <button type="button" className="runtime-button runtime-button-primary runtime-button-sm" onClick={() => { navigate(ctaPageId); setOpen(false); }}>{ctaLabel}</button>
          )}
        </div>
        <button type="button" className="runtime-nav-toggle" aria-label={t('切换导航菜单')} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </nav>
    </BlockShell>
  );
}

function HeroBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  const p = block.props;
  const eyebrow = getString(p, 'eyebrow');
  const title = getString(p, 'title', spec.app.name);
  const subtitle = getString(p, 'subtitle');
  const bullets = Array.isArray(p.bullets) ? p.bullets.map((bullet) => String(bullet)) : [];
  const imageUrl = getString(p, 'imageUrl');
  const imageAlt = getString(p, 'imageAlt');

  return (
    <BlockShell block={block} className="runtime-hero">
      <div className="runtime-hero-copy">
        {isPresent(eyebrow) && <span className="runtime-eyebrow" data-field-path={`${block.id}.props.eyebrow`}>{eyebrow}</span>}
        <h1 data-field-path={`${block.id}.props.title`}>{title}</h1>
        {isPresent(subtitle) && <p className="runtime-hero-subtitle" data-field-path={`${block.id}.props.subtitle`}>{subtitle}</p>}
        {bullets.length > 0 && (
          <ul className="runtime-bullets">
            {bullets.map((bullet, index) => <li key={index}><Check size={16} /> {bullet}</li>)}
          </ul>
        )}
        <div className="runtime-actions">
          {isPresent(p.primaryCta) && <RuntimeLink link={p.primaryCta} spec={spec} />}
          {isPresent(p.secondaryCta) && <RuntimeLink link={p.secondaryCta} spec={spec} className="runtime-button runtime-button-secondary" />}
        </div>
      </div>
      {imageUrl ? (
        <div className="runtime-hero-visual"><img src={imageUrl} alt={imageAlt} loading="lazy" /></div>
      ) : (
        <div className="runtime-hero-visual runtime-hero-art" aria-hidden="true">
          <div className="art-card art-card-main"><BarChart3 size={28} /><strong>+24%</strong><span>{t('每周活跃')}</span></div>
          <div className="art-card art-card-sub"><Users size={22} /><strong>1,284</strong><span>{t('客户')}</span></div>
          <div className="art-orbit" />
        </div>
      )}
    </BlockShell>
  );
}

function FeatureIcon({ name }: { name?: string }) {
  const Icon = name ? ICONS[name.toLowerCase()] ?? Sparkles : Sparkles;
  return <Icon size={22} />;
}

function FeaturesBlock({ block }: { block: AppBlock }) {
  const t = useT();
  const items = asRecordArray(block.props.items);
  const columns = numberProp(block.props.columns, 3);
  const eyebrow = getString(block.props, 'eyebrow');
  const title = getString(block.props, 'title', t('核心功能'));
  const subtitle = getString(block.props, 'subtitle');

  return (
    <BlockShell block={block} className="runtime-section runtime-features">
      <header className="runtime-section-heading">
        {isPresent(eyebrow) && <span className="runtime-eyebrow">{eyebrow}</span>}
        <h2 data-field-path={`${block.id}.props.title`}>{title}</h2>
        {isPresent(subtitle) && <p>{subtitle}</p>}
      </header>
      <div className={`runtime-feature-grid runtime-cols-${Math.min(4, Math.max(2, columns))}`}>
        {items.map((item, index) => (
          <article key={index} className="runtime-feature-card">
            <span className="runtime-icon-tile"><FeatureIcon name={getString(item, 'icon') || undefined} /></span>
            <h3 data-field-path={`${block.id}.items.${index}.title`}>{getString(item, 'title')}</h3>
            <p data-field-path={`${block.id}.items.${index}.description`}>{getString(item, 'description')}</p>
          </article>
        ))}
      </div>
    </BlockShell>
  );
}

function StatValue({ value, spec }: { value: unknown; spec: AppSpec }) {
  const scope = useDataScope();
  const expression = typeof value === 'string' ? value : '';
  const parsed = expression.match(/^\{\{\s*([a-z0-9_-]+)\.count/i);
  const entityName = parsed?.[1];
  const recordsQuery = useRecords(scope, entityName);
  if (entityName) {
    const resolved = applyCountExpression(expression, recordsQuery.data ?? []);
    return <strong>{resolved ?? (recordsQuery.isLoading ? '…' : '0')}</strong>;
  }
  return <strong>{String(value ?? '')}</strong>;
}

function StatsBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const items = asRecordArray(block.props.items);
  return (
    <BlockShell block={block} className="runtime-stats">
      {items.map((item, index) => {
        const hint = getString(item, 'hint');
        return (
          <article key={index} className="runtime-stat-card">
            <StatValue value={item.value} spec={spec} />
            <span>{getString(item, 'label')}</span>
            {isPresent(hint) && <small>{hint}</small>}
          </article>
        );
      })}
    </BlockShell>
  );
}

function CardsBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const staticItems = asCardItems(block.props.items);
  const entityName = getString(block.props, 'entity');
  const scope = useDataScope();
  const recordsQuery = useRecords(scope, entityName || undefined);
  const entity = getEntity(spec, entityName);
  const columns = numberProp(block.props.columns, 3);
  const title = getString(block.props, 'title');
  const subtitle = getString(block.props, 'subtitle');

  const recordItems: CardItem[] = entity && recordsQuery.data ? recordsQuery.data.slice(0, 12).map((record: RecordItem) => ({
    title: String(record[entity.fields[0]?.name ?? 'id'] ?? record.id),
    description: entity.fields.slice(1, 3).map((field) => String(record[field.name] ?? '')).filter(Boolean).join(' · '),
    meta: entity.fields[3] ? String(record[entity.fields[3].name] ?? '') : '',
  })) : [];
  const items = staticItems.length > 0 ? staticItems : recordItems;

  return (
    <BlockShell block={block} className="runtime-section runtime-cards-section">
      {(isPresent(title) || isPresent(subtitle)) && (
        <header className="runtime-section-heading">
          {isPresent(title) && <h2>{title}</h2>}
          {isPresent(subtitle) && <p>{subtitle}</p>}
        </header>
      )}
      <div className={`runtime-card-grid runtime-cols-${Math.min(4, Math.max(2, columns))}`}>
        {items.map((item, index) => (
          <article key={index} className="runtime-content-card">
            {item.imageUrl ? <img src={item.imageUrl} alt={item.title} loading="lazy" /> : <span className="runtime-card-visual"><Star size={24} /></span>}
            <div className="runtime-card-body">
              {isPresent(item.badge) && <span className="runtime-card-badge">{item.badge}</span>}
              <h3>{item.title}</h3>
              {isPresent(item.description) && <p>{item.description}</p>}
              {isPresent(item.meta) && <small>{item.meta}</small>}
            </div>
          </article>
        ))}
      </div>
    </BlockShell>
  );
}

function ChartBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  const entityName = getString(block.props, 'entity');
  const xField = getString(block.props, 'xField');
  const yField = getString(block.props, 'yField');
  const aggregation = getString(block.props, 'aggregation', 'count');
  const scope = useDataScope();
  const recordsQuery = useRecords(scope, entityName || undefined);
  const entity = getEntity(spec, entityName);
  const records = recordsQuery.data ?? [];

  const emptyBucketLabel = t('未填写');
  const allBucketLabel = t('全部');
  const buckets = new Map<string, number>();
  records.forEach((record) => {
    const key = xField ? String(record[xField] ?? emptyBucketLabel) : allBucketLabel;
    const current = buckets.get(key) ?? 0;
    if (aggregation === 'sum' && yField) buckets.set(key, current + Number(record[yField] ?? 0));
    else if (aggregation === 'avg' && yField) buckets.set(key, current + Number(record[yField] ?? 0));
    else buckets.set(key, current + 1);
  });
  let data = Array.from(buckets.entries()).map(([label, value]) => ({ label, value }));
  if (aggregation === 'avg' && yField) {
    const counts = new Map<string, number>();
    records.forEach((record) => {
      const key = xField ? String(record[xField] ?? emptyBucketLabel) : allBucketLabel;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    data = data.map((item) => ({ ...item, value: item.value / Math.max(1, counts.get(item.label) ?? 1) }));
  }
  const max = Math.max(1, ...data.map((item) => item.value));
  const title = getString(block.props, 'title', t('数据图表'));
  const aggregationLabel = aggregation === 'sum'
    ? t('求和')
    : aggregation === 'avg'
      ? t('平均值')
      : t('计数');

  return (
    <BlockShell block={block} className="runtime-section runtime-chart-section">
      <header className="runtime-section-heading"><h2>{title}</h2>{entity && <p>{entity.labelPlural ?? entity.label} · {aggregationLabel}</p>}</header>
      {!entity ? <div className="runtime-warning">{t('图表需要绑定 entity。')}</div> : recordsQuery.isLoading ? <div className="runtime-table-state">{t('图表加载中…')}</div> : data.length === 0 ? <div className="runtime-table-state">{t('暂无图表数据。')}</div> : (
        <div className="runtime-bar-chart" role="img" aria-label={`${title}`}>
          {data.slice(0, 8).map((item) => (
            <div key={item.label} className="runtime-bar-column">
              <span className="runtime-bar-value">{Math.round(item.value * 10) / 10}</span>
              <span className="runtime-bar" style={{ height: `${Math.max(6, (item.value / max) * 150)}px` }} />
              <span className="runtime-bar-label">{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </BlockShell>
  );
}

function FaqBlock({ block }: { block: AppBlock }) {
  const t = useT();
  const items = asRecordArray(block.props.items);
  const title = getString(block.props, 'title', t('常见问题'));
  return (
    <BlockShell block={block} className="runtime-section runtime-faq">
      <header className="runtime-section-heading"><h2 data-field-path={`${block.id}.props.title`}>{title}</h2></header>
      <div className="runtime-faq-list">
        {items.map((item, index) => (
          <details key={index} className="runtime-faq-item">
            <summary data-field-path={`${block.id}.items.${index}.question`}>{getString(item, 'question')}</summary>
            <p data-field-path={`${block.id}.items.${index}.answer`}>{getString(item, 'answer')}</p>
          </details>
        ))}
      </div>
    </BlockShell>
  );
}

function CtaBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  const title = getString(block.props, 'title', t('开始使用'));
  const subtitle = getString(block.props, 'subtitle');
  const buttonRecord = asRecord(block.props.button);
  const buttonLabel = getString(buttonRecord, 'label', t('立即开始'));

  return (
    <BlockShell block={block} className="runtime-cta">
      <h2 data-field-path={`${block.id}.props.title`}>{title}</h2>
      {isPresent(subtitle) && <p>{subtitle}</p>}
      {isPresent(block.props.button) && <RuntimeLink link={block.props.button} spec={spec}><ArrowRight size={16} /> {buttonLabel}</RuntimeLink>}
    </BlockShell>
  );
}

function FooterBlock({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  const links: unknown[] = Array.isArray(block.props.links) ? block.props.links : [];
  const description = getString(block.props, 'description');
  const copyright = getString(
    block.props,
    'copyright',
    t('© {year} {name} · 由 AtomKit Demo 生成', { year: new Date().getFullYear(), name: spec.app.name }),
  );

  return (
    <BlockShell block={block} className="runtime-footer">
      <div className="runtime-footer-main">
        <strong>{spec.theme.brandName || spec.app.name}</strong>
        {isPresent(description) && <p>{description}</p>}
      </div>
      {links.length > 0 && (
        <div className="runtime-footer-links">
          {links.map((link, index) => <RuntimeLink key={index} link={link} spec={spec} className="runtime-footer-link" />)}
        </div>
      )}
      <span className="runtime-footer-copy">{copyright}</span>
    </BlockShell>
  );
}

function RichTextBlock({ block }: { block: AppBlock }) {
  const body = getString(block.props, 'body');
  const title = getString(block.props, 'title');
  return (
    <BlockShell block={block} className="runtime-section runtime-rich-text">
      {isPresent(title) && <h2 data-field-path={`${block.id}.props.title`}>{title}</h2>}
      {body.split(/\n{2,}/).map((paragraph, index) => <p key={index} data-field-path={`${block.id}.body.${index}`}>{paragraph}</p>)}
    </BlockShell>
  );
}

export function BlockRenderer({ block, spec }: { block: AppBlock; spec: AppSpec }) {
  const t = useT();
  switch (block.type) {
    case 'navbar': return <NavbarBlock block={block} spec={spec} />;
    case 'hero': return <HeroBlock block={block} spec={spec} />;
    case 'features': return <FeaturesBlock block={block} />;
    case 'stats': return <StatsBlock block={block} spec={spec} />;
    case 'entityTable':
      return (
        <BlockShell block={block} className="runtime-section runtime-entity-section">
          {(isPresent(block.props.title) || isPresent(block.props.description)) && (
            <header className="runtime-section-heading">
              {isPresent(block.props.title) && <h2>{String(block.props.title)}</h2>}
              {isPresent(block.props.description) && <p>{String(block.props.description)}</p>}
            </header>
          )}
          <EntityTable
            spec={spec}
            entityName={getString(block.props, 'entity')}
            columns={stringArrayProp(block.props.columns)}
            pageSize={numberProp(block.props.pageSize, 8)}
            searchable={block.props.searchable !== false}
            showCreate={block.props.showCreate !== false}
            createLabel={getString(block.props, 'createLabel') || undefined}
            showRowActions={block.props.showRowActions !== false}
          />
        </BlockShell>
      );
    case 'recordForm':
      return (
        <BlockShell block={block} className="runtime-section runtime-form-section">
          {(isPresent(block.props.title) || isPresent(block.props.description)) && (
            <header className="runtime-section-heading">
              {isPresent(block.props.title) && <h2>{String(block.props.title)}</h2>}
              {isPresent(block.props.description) && <p>{String(block.props.description)}</p>}
            </header>
          )}
          <RecordForm
            spec={spec}
            entityName={getString(block.props, 'entity')}
            fieldNames={stringArrayProp(block.props.fields)}
            submitLabel={getString(block.props, 'submitLabel', t('提交'))}
            successMessage={getString(block.props, 'successMessage', t('已保存'))}
            redirectPageId={getString(block.props, 'redirectPageId') || undefined}
          />
        </BlockShell>
      );
    case 'cards': return <CardsBlock block={block} spec={spec} />;
    case 'chart': return <ChartBlock block={block} spec={spec} />;
    case 'faq': return <FaqBlock block={block} />;
    case 'cta': return <CtaBlock block={block} spec={spec} />;
    case 'footer': return <FooterBlock block={block} spec={spec} />;
    case 'richText': return <RichTextBlock block={block} />;
    case 'game2048':
      return (
        <BlockShell block={block} className="runtime-section runtime-game-section">
          <Game2048Block block={block} />
        </BlockShell>
      );
    default:
      return (
        <BlockShell block={block} className="runtime-section runtime-unknown">
          <h2>{getString(block.props, 'title', block.type)}</h2>
          <p>{getString(block.props, 'body') || getString(block.props, 'description', t('该区块类型由通用 Runtime 预留渲染。'))}</p>
        </BlockShell>
      );
  }
}
