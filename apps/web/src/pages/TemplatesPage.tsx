import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, Search } from 'lucide-react';
import { STARTER_TEMPLATES } from '../lib/templates';
import { filterTemplates } from '../lib/template-search';
import { cn } from '../lib/format';
import { useT } from '../i18n';

const FILTERS = ['All', 'Landing Page', 'Tool/Dashboard', 'Full Website', 'Guided Flow'] as const;

/**
 * Chinese presentation labels for template category filters and card
 * eyebrows. The English union values remain the filter/category wire values
 * consumed by filterTemplates; only rendered text is mapped.
 */
const FILTER_LABELS: Record<(typeof FILTERS)[number], string> = {
  All: '全部',
  'Landing Page': '落地页',
  'Tool/Dashboard': '工具/仪表盘',
  'Full Website': '完整网站',
  'Guided Flow': '引导流程',
};

export function TemplatesPage() {
  const t = useT();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [query, setQuery] = useState('');

  const templates = useMemo(
    () => filterTemplates(STARTER_TEMPLATES, { category: filter, query, t }),
    [filter, query, t],
  );

  return (
    <div className="page-container secondary-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">{t('起步模板 · 原创示例夹具')}</span>
          <h1>{t('模板')}</h1>
          <p>{t('选择一个起点，先打开真实可交互预览，或把模板提示词填入首页创作框；随后由后端 Agent 生成真实 AppSpec、版本和可交互运行时。')}</p>
        </div>
      </header>

      <div className="resource-toolbar templates-toolbar">
        <div className="chip-row">
          {FILTERS.map((item) => (
            <button key={item} type="button" className={cn('chip', filter === item && 'chip-active')} onClick={() => setFilter(item)}>{t(FILTER_LABELS[item])}</button>
          ))}
        </div>
        <label className="search-input">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('搜索模板')} aria-label={t('搜索模板')} />
        </label>
      </div>

      <div className="template-library-grid">
        {templates.map((template) => (
          <article key={template.id} className="template-library-card" data-testid={`template-card-${template.id}`}>
            <Link
              to={`/templates/${template.id}`}
              className="template-preview-link template-cover template-cover-lg"
              style={{ background: template.gradient }}
              data-testid={`template-cover-${template.id}`}
              aria-label={`${t('预览模板')}: ${t(template.name)}`}
            >
              <template.icon size={38} />
              <span className="template-cover-hover"><Eye size={17} /> {t('点击预览')}</span>
            </Link>
            <div className="template-library-body">
              <span className="page-eyebrow">{t(FILTER_LABELS[template.category])}</span>
              <Link to={`/templates/${template.id}`} className="template-title-link" data-testid={`template-title-${template.id}`}>
                <h2>{t(template.name)}</h2>
              </Link>
              <p>{t(template.description)}</p>
              <div className="card-tags">{template.tags.map((tag) => <i key={tag}>{t(tag)}</i>)}</div>
              <div className="template-card-actions">
                <Link
                  to={`/templates/${template.id}`}
                  className="btn btn-secondary"
                  data-testid={`template-preview-button-${template.id}`}
                >
                  <Eye size={16} /> {t('预览')}
                </Link>
                <button
                  type="button"
                  className="btn btn-primary"
                  data-testid={`template-use-${template.id}`}
                  onClick={() => navigate(`/dashboard?template=${template.id}`)}
                >
                  {t('使用模板')} <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {templates.length === 0 && <div className="inline-empty">{t('没有匹配模板，试试其他关键词。')}</div>}
    </div>
  );
}
