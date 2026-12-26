import { useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Plus, Search, Pencil, Trash2, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useRecordMutations, useRecords, type DataScope } from '../lib/queries';
import { getEntity } from '../lib/spec';
import type { AppSpec, EntityField, EntitySpec, RecordItem } from '../lib/types';
import { useT } from '../i18n';
import { translateExternal } from '../i18n/store';
import { DataScopeContext, useRuntimeNavigation } from './context';
import { AiFieldAssist } from './AiControls';

type FormValues = Record<string, string | boolean>;

function fieldInitialValue(field: EntityField, record?: RecordItem | null): string | boolean {
  const existing = record?.[field.name];
  if (existing !== undefined && existing !== null) {
    if (field.type === 'boolean') return Boolean(existing);
    return String(existing);
  }
  if (field.type === 'boolean') return Boolean(field.defaultValue);
  return field.defaultValue === undefined || field.defaultValue === null ? '' : String(field.defaultValue);
}

function buildInitialValues(entity: EntitySpec, record?: RecordItem | null): FormValues {
  return Object.fromEntries(entity.fields.map((field) => [field.name, fieldInitialValue(field, record)]));
}

function validateValues(entity: EntitySpec, values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  entity.fields.forEach((field) => {
    const value = values[field.name];
    if (field.required && (value === undefined || value === '')) {
      errors[field.name] = translateExternal('{label}为必填项', { label: field.label });
      return;
    }
    if (field.type === 'number' && value !== '' && typeof value === 'string' && !Number.isFinite(Number(value))) {
      errors[field.name] = translateExternal('请输入有效数字');
    }
    if (field.type === 'email' && typeof value === 'string' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors[field.name] = translateExternal('请输入有效邮箱');
    }
  });
  return errors;
}

function toPayload(entity: EntitySpec, values: FormValues): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  entity.fields.forEach((field) => {
    const value = values[field.name];
    if (field.type === 'boolean') {
      payload[field.name] = Boolean(value);
    } else if (field.type === 'number') {
      if (value === '') return;
      payload[field.name] = Number(value);
    } else if (value !== undefined && value !== '') {
      payload[field.name] = String(value);
    }
  });
  return payload;
}

export function FieldInput({ field, value, onChange, invalid }: {
  field: EntityField;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
  invalid?: boolean;
}) {
  const t = useT();
  const commonClass = invalid ? 'runtime-input runtime-input-invalid' : 'runtime-input';
  if (field.type === 'textarea') {
    return <textarea className={commonClass} rows={4} value={String(value ?? '')} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />;
  }
  if (field.type === 'select') {
    return (
      <select className={commonClass} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('请选择{label}', { label: field.label })}</option>
        {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }
  if (field.type === 'boolean') {
    return (
      <label className="runtime-checkbox">
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        <span>{field.helpText ?? t('是 / 已完成')}</span>
      </label>
    );
  }
  const inputType = field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : field.type === 'date' ? 'date' : field.type === 'url' ? 'url' : 'text';
  return <input className={commonClass} type={inputType} value={String(value ?? '')} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />;
}

interface RecordFormProps {
  spec: AppSpec;
  entityName: string;
  fieldNames?: string[];
  submitLabel?: string;
  successMessage?: string;
  redirectPageId?: string;
  scope?: DataScope;
  compact?: boolean;
}

export function RecordForm({ spec, entityName, fieldNames, submitLabel, successMessage, redirectPageId, scope, compact }: RecordFormProps) {
  const t = useT();
  const resolvedSubmitLabel = submitLabel ?? t('提交');
  const resolvedSuccessMessage = successMessage ?? t('已保存');
  const entity = getEntity(spec, entityName);
  const contextScope = useContext(DataScopeContext);
  const dataScope = scope ?? contextScope;
  const navigate = useRuntimeNavigation();
  const fields = useMemo(() => {
    if (!entity) return [];
    if (!fieldNames || fieldNames.length === 0) return entity.fields;
    return fieldNames.map((name) => entity.fields.find((field) => field.name === name)).filter((field): field is EntityField => Boolean(field));
  }, [entity, fieldNames]);
  const [values, setValues] = useState<FormValues>(() => entity ? buildInitialValues({ ...entity, fields }) : {});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const mutations = useRecordMutations(dataScope, entityName);

  if (!entity) return <div className="runtime-warning">{t('表单引用了不存在的实体：{name}', { name: entityName })}</div>;
  if (!dataScope) return <div className="runtime-warning">{t('数据组件缺少 DataScope。')}</div>;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!entity) return;
    const validation = validateValues({ ...entity, fields }, values);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;
    try {
      await mutations.create.mutateAsync(toPayload({ ...entity, fields }, values));
      setFeedback({ tone: 'success', message: resolvedSuccessMessage });
      setValues(buildInitialValues({ ...entity, fields }));
      if (redirectPageId) window.setTimeout(() => navigate(redirectPageId), 650);
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : t('保存失败') });
    }
  }

  return (
    <form className={compact ? 'record-form record-form-compact' : 'record-form'} onSubmit={(event) => void handleSubmit(event)}>
      {fields.map((field) => (
        <label key={field.name} className="runtime-field">
          <span>{field.label}{field.required && <em>*</em>}</span>
          <FieldInput field={field} value={values[field.name] ?? ''} onChange={(next) => setValues((current) => ({ ...current, [field.name]: next }))} invalid={Boolean(errors[field.name])} />
          <AiFieldAssist
            spec={spec}
            entity={entity}
            field={field}
            values={values}
            onApply={(targetField, nextValue) => setValues((current) => ({ ...current, [targetField]: nextValue }))}
          />
          {errors[field.name] ? <small className="field-error">{errors[field.name]}</small> : field.helpText ? <small>{field.helpText}</small> : null}
        </label>
      ))}
      {feedback && (
        <div className={`runtime-feedback runtime-feedback-${feedback.tone}`} role="status">
          {feedback.tone === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}{feedback.message}
        </div>
      )}
      <button type="submit" className="runtime-button runtime-button-primary" disabled={mutations.create.isPending}>
        {mutations.create.isPending ? t('保存中…') : resolvedSubmitLabel}
      </button>
    </form>
  );
}

interface EditorModalProps {
  spec: AppSpec;
  entity: EntitySpec;
  scope: DataScope;
  record: RecordItem | null;
  onClose: () => void;
}

function RecordEditorModal({ spec, entity, scope, record, onClose }: EditorModalProps) {
  const t = useT();
  const [values, setValues] = useState<FormValues>(() => buildInitialValues(entity, record));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutations = useRecordMutations(scope, entity.name);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const validation = validateValues(entity, values);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;
    const payload = toPayload(entity, values);
    try {
      if (record) await mutations.update.mutateAsync({ id: record.id, body: payload });
      else await mutations.create.mutateAsync(payload);
      onClose();
    } catch (error) {
      setErrors({ _form: error instanceof Error ? error.message : t('保存失败') });
    }
  }

  return (
    <div className="runtime-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="runtime-modal" role="dialog" aria-modal="true" aria-label={record ? t('编辑{label}', { label: entity.label }) : t('新增{label}', { label: entity.label })}>
        <header>
          <h3>{record ? t('编辑 {label}', { label: entity.label }) : t('新增 {label}', { label: entity.label })}</h3>
          <button type="button" className="runtime-icon-button" aria-label={t('关闭')} onClick={onClose}><X size={18} /></button>
        </header>
        <form onSubmit={(event) => void save(event)}>
          <div className="runtime-modal-grid">
            {entity.fields.map((field) => (
              <label key={field.name} className={field.type === 'textarea' ? 'runtime-field runtime-field-wide' : 'runtime-field'}>
                <span>{field.label}{field.required && <em>*</em>}</span>
                <FieldInput field={field} value={values[field.name] ?? ''} onChange={(next) => setValues((current) => ({ ...current, [field.name]: next }))} invalid={Boolean(errors[field.name])} />
                <AiFieldAssist
                  spec={spec}
                  entity={entity}
                  field={field}
                  values={values}
                  onApply={(targetField, nextValue) => setValues((current) => ({ ...current, [targetField]: nextValue }))}
                />
                {errors[field.name] && <small className="field-error">{errors[field.name]}</small>}
              </label>
            ))}
          </div>
          {errors._form && <div className="runtime-feedback runtime-feedback-error">{errors._form}</div>}
          <footer>
            <button type="button" className="runtime-button" onClick={onClose}>{t('取消')}</button>
            <button type="submit" className="runtime-button runtime-button-primary" disabled={mutations.create.isPending || mutations.update.isPending}>{t('保存')}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function formatCell(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? translateExternal('是') : translateExternal('否');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

interface EntityTableProps {
  spec: AppSpec;
  entityName: string;
  columns?: string[];
  pageSize?: number;
  searchable?: boolean;
  showCreate?: boolean;
  createLabel?: string;
  showRowActions?: boolean;
  scope?: DataScope;
}

export function EntityTable({ spec, entityName, columns, pageSize = 8, searchable = true, showCreate = true, createLabel, showRowActions = true, scope }: EntityTableProps) {
  const t = useT();
  const entity = getEntity(spec, entityName);
  const contextScope = useContext(DataScopeContext);
  const dataScope = scope ?? contextScope;
  const recordsQuery = useRecords(dataScope, entityName);
  const mutations = useRecordMutations(dataScope, entityName);
  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [page, setPage] = useState(1);

  if (!entity) return <div className="runtime-warning">{t('表格引用了不存在的实体：{name}', { name: entityName })}</div>;
  if (!dataScope) return <div className="runtime-warning">{t('数据组件缺少 DataScope。')}</div>;
  const visibleFields = columns && columns.length > 0
    ? columns.map((name) => entity.fields.find((field) => field.name === name)).filter((field): field is EntityField => Boolean(field))
    : entity.fields.slice(0, 6);
  const records = recordsQuery.data ?? [];
  const filtered = records.filter((record) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return entity.fields.some((field) => ['text', 'textarea', 'email', 'phone'].includes(field.type) && String(record[field.name] ?? '').toLowerCase().includes(q));
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRecords = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function handleDelete(record: RecordItem): Promise<void> {
    if (!window.confirm(t('删除这条{label}？', { label: entity?.label ?? t('记录') }))) return;
    try {
      await mutations.remove.mutateAsync(record.id);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : t('删除失败'));
    }
  }

  return (
    <div className="entity-table-shell">
      <div className="entity-table-toolbar">
        {searchable && (
          <label className="runtime-search">
            <Search size={15} />
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={t('搜索{label}', { label: entity.labelPlural ?? entity.label })} />
          </label>
        )}
        <div className="entity-table-count">{t('{count} 条记录', { count: filtered.length })}</div>
        {showCreate && entity.capabilities?.create !== false && (
          <button type="button" className="runtime-button runtime-button-primary runtime-button-sm" onClick={() => { setEditing(null); setEditorOpen(true); }}>
            <Plus size={15} /> {createLabel ?? t('新增{label}', { label: entity.label })}
          </button>
        )}
      </div>

      {recordsQuery.isLoading ? <div className="runtime-table-state">{t('记录加载中…')}</div> :
        recordsQuery.isError ? <div className="runtime-table-state runtime-error">{recordsQuery.error instanceof Error ? recordsQuery.error.message : t('记录加载失败')}</div> :
        pageRecords.length === 0 ? <div className="runtime-table-state">{t('暂无数据，点击“新增”创建第一条记录。')}</div> : (
          <div className="runtime-table-wrap">
            <table className="runtime-table">
              <thead>
                <tr>
                  {visibleFields.map((field) => <th key={field.name}>{field.label}</th>)}
                  {showRowActions && <th className="runtime-actions-col">{t('操作')}</th>}
                </tr>
              </thead>
              <tbody>
                {pageRecords.map((record) => (
                  <tr key={record.id}>
                    {visibleFields.map((field) => <td key={field.name} data-label={field.label}>{formatCell(record[field.name])}</td>)}
                    {showRowActions && (
                      <td className="runtime-actions-col">
                        <div className="runtime-row-actions">
                          {entity.capabilities?.edit !== false && (
                            <button type="button" className="runtime-icon-button" aria-label={t('编辑')} onClick={() => { setEditing(record); setEditorOpen(true); }}><Pencil size={15} /></button>
                          )}
                          {entity.capabilities?.delete !== false && (
                            <button type="button" className="runtime-icon-button runtime-danger-icon" aria-label={t('删除')} onClick={() => void handleDelete(record)}><Trash2 size={15} /></button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      {pageCount > 1 && (
        <div className="runtime-pagination">
          <button type="button" className="runtime-button runtime-button-sm" disabled={safePage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{t('上一页')}</button>
          <span>{safePage} / {pageCount}</span>
          <button type="button" className="runtime-button runtime-button-sm" disabled={safePage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>{t('下一页')}</button>
        </div>
      )}

      {editorOpen && dataScope && (
        <RecordEditorModal spec={spec} entity={entity} scope={dataScope} record={editing} onClose={() => setEditorOpen(false)} />
      )}
    </div>
  );
}

export function DataScopeProvider({ scope, children }: { scope: DataScope; children: ReactNode }) {
  return <DataScopeContext.Provider value={scope}>{children}</DataScopeContext.Provider>;
}
