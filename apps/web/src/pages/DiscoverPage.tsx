import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Search, Eye, Copy } from 'lucide-react';
import { useDiscover } from '../lib/queries';
import { StateView } from '../components/ui';
import { gradientFor } from '../lib/format';
import { useT } from '../i18n';

const CATEGORIES = ['All', 'Landing', 'Tool', 'Website', 'Game', 'Other'];

/**
 * Presentation labels for category filter values. Filter state and the API
 * query keep the original English wire values; only rendered text is mapped.
 * Published sites may also carry lowercase category values from the publish
 * form, so both casings are covered.
 */
const CATEGORY_LABELS: Record<string, string> = {
  All: '全部',
  all: '全部',
  Landing: '落地页',
  landing: '落地页',
  Tool: '工具',
  tool: '工具',
  Website: '网站',
  website: '网站',
  Game: '游戏',
  game: '游戏',
  Other: '其他',
  other: '其他',
  General: '综合',
  general: '综合',
};

function categoryLabel(value: string | null | undefined): string {
  if (!value) return '应用';
  return CATEGORY_LABELS[value] ?? value;
}

export function DiscoverPage() {
  const t = useT();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const discoverQuery = useDiscover(query, category === 'All' ? '' : category.toLowerCase());
  const items = discoverQuery.data ?? [];

  return (
    <div className="page-container secondary-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">{t('公开画廊 · 只读公开投影')}</span>
          <h1>{t('发现')}</h1>
          <p>{t('浏览已发布且允许出现在发现页中的示例应用。打开应用即可体验真实数据流程，也可以二次创作为自己的项目。')}</p>
        </div>
      </header>

      <div className="resource-toolbar">
        <div className="chip-row">
          {CATEGORIES.map((item) => (
            <button key={item} type="button" className={category === item ? 'chip chip-active' : 'chip'} onClick={() => setCategory(item)}>{t(CATEGORY_LABELS[item] ?? item)}</button>
          ))}
        </div>
        <label className="search-input">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('搜索公开应用')} aria-label={t('搜索发现页应用')} />
        </label>
      </div>

      <StateView
        loading={discoverQuery.isLoading}
        error={discoverQuery.error}
        empty={items.length === 0}
        emptyTitle={t('还没有公开应用')}
        emptyDescription={t('在 Studio 中完成一个应用，点击「发布」，并勾选「在发现页展示」。')}
        onRetry={() => void discoverQuery.refetch()}
      >
        <div className="discover-grid">
          {items.map((item) => (
            <Link key={item.slug} to={`/p/${item.slug}`} className="discover-card resource-card">
              <span className="resource-cover discover-cover" style={{ background: item.coverGradient ?? gradientFor(item.slug) }}>
                <Compass size={34} />
                <span className="discover-category">{t(categoryLabel(item.category))}</span>
              </span>
              <div className="resource-card-body">
                <h2>{item.title}</h2>
                <p>{item.description ?? t('一个由 AtomKit Agent 生成并发布的可交互应用。')}</p>
                <div className="resource-meta-row">
                  <span><Eye size={14} /> {item.viewCount ?? 0}</span>
                  <span><Copy size={14} /> {t('Remix {count} 次', { count: item.remixCount ?? 0 })}</span>
                  <span className="live-link">/p/{item.slug}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </StateView>
    </div>
  );
}
