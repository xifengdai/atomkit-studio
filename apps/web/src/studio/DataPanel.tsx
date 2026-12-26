import { useMemo, useState } from 'react';
import { Database, Table2, FileText, ChevronRight, ShieldCheck } from 'lucide-react';
import type { AppSpec } from '../lib/types';
import { getEntity } from '../lib/spec';
import { EntityTable } from '../runtime/DataControls';
import { useT } from '../i18n';

interface DataPanelProps {
  projectId: string;
  spec: AppSpec;
}

export function DataPanel({ projectId, spec }: DataPanelProps) {
  const t = useT();
  const entities = useMemo(() => spec.entities ?? [], [spec.entities]);
  const [selectedName, setSelectedName] = useState<string>(entities[0]?.name ?? '');
  const activeName = entities.some((entity) => entity.name === selectedName)
    ? selectedName
    : entities[0]?.name ?? '';
  const activeEntity = getEntity(spec, activeName);

  if (entities.length === 0 || !activeEntity) {
    return (
      <section className="data-panel data-panel-empty">
        <div className="data-empty-card">
          <span className="data-empty-icon"><Database size={26} /></span>
          <h3>{t('当前 AppSpec 还没有实体')}</h3>
          <p>{t('让 Agent 增加客户、预约、订单、反馈等实体后，这里会自动生成可搜索、新增、编辑和删除的数据表。')}</p>
          <div className="data-empty-hint">
            <ShieldCheck size={15} />
            <span>{t('所有写入都通过 `/api/projects/{projectId}/data/:entity` 持久化到演示数据库。', { projectId })}</span>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="data-panel">
      <aside className="data-entity-rail" aria-label={t('实体列表')}>
        <header>
          <Database size={16} />
          <strong>{t('数据')}</strong>
          <span className="data-entity-count">{entities.length}</span>
        </header>
        <div className="data-entity-list">
          {entities.map((entity) => (
            <button
              key={entity.name}
              type="button"
              className={`data-entity-button ${entity.name === activeName ? 'active' : ''}`}
              onClick={() => setSelectedName(entity.name)}
            >
              <Table2 size={15} />
              <span>{entity.label || entity.name}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
        <footer>
          <ShieldCheck size={14} />
          <span>{t('Schema 驱动的 CRUD')}</span>
        </footer>
      </aside>

      <div className="data-workspace">
        <header className="data-workspace-header">
          <div>
            <span className="page-eyebrow">{t('实体 · {name}', { name: activeEntity.name })}</span>
            <h2>{activeEntity.labelPlural ?? activeEntity.label}</h2>
            <p>{t('{count} 个字段 · 服务端持久化记录 · 项目级数据范围', { count: activeEntity.fields.length })}</p>
          </div>
          <span className="status-pill"><span className="status-dot status-dot-success" /> {t('实时数据表')}</span>
        </header>

        <EntityTable
          spec={spec}
          entityName={activeEntity.name}
          scope={{ kind: 'project', projectId }}
          pageSize={9}
          searchable
          showCreate
          showRowActions
        />

        <details className="data-schema-panel">
          <summary><FileText size={15} /> {t('查看实体字段结构')}</summary>
          <div className="data-field-grid">
            {activeEntity.fields.map((field) => (
              <article key={field.name} className="data-field-card">
                <header>
                  <strong>{field.label}</strong>
                  <code>{field.name}</code>
                </header>
                <div className="data-field-meta">
                  <span>{field.type}</span>
                  {field.required && <i>{t('必填')}</i>}
                  {field.options && <i>{t('{count} 个选项', { count: field.options.length })}</i>}
                </div>
                {field.helpText && <p>{field.helpText}</p>}
              </article>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}
