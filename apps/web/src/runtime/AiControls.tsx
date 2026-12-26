import { useContext, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Send } from 'lucide-react';
import { useT, type TFunction } from '../i18n';
import { DataScopeContext } from './context';
import { useRecords } from '../lib/queries';
import { ApiClientError } from '../lib/api';
import type { AppSpec, EntityField, EntitySpec } from '../lib/types';
import {
  deriveAiConfig,
  findFieldAiAction,
  aiEndpointSupported,
  runScopeAiAction,
  type AiResult,
} from '../lib/runtime-ai';

function nextId(): string {
  return `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function aiErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) return t('今日 AI 额度已用完，请稍后再试');
    return error.message || t('AI 暂时不可用');
  }
  return error instanceof Error ? error.message : t('AI 暂时不可用');
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path for non-secure contexts.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

interface AiFieldAssistProps {
  spec: AppSpec;
  entity: EntitySpec;
  field: EntityField;
  /** Whole form state: classify reads a different source field than its target select. */
  values: Record<string, unknown>;
  onApply: (targetField: string, nextValue: string) => void;
}

/**
 * Field-level AI action rendered inside RecordForm / RecordEditorModal.
 * Returns null when the spec does not expose an action for this field or when
 * the runtime scope has no server AI endpoint (template preview).
 */
export function AiFieldAssist({ spec, entity, field, values, onApply }: AiFieldAssistProps) {
  const t = useT();
  const scope = useContext(DataScopeContext);
  const config = useMemo(() => deriveAiConfig(spec), [spec]);
  const action = useMemo(
    () => findFieldAiAction(config, entity.name, field),
    [config, entity.name, field],
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AiResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!action || !aiEndpointSupported(scope)) return null;

  const label = action.kind === 'summarize' ? t('AI 摘要') : t('AI 智能分类');
  // Classify is rendered next to its target select but reads `sourceField`
  // (typically the textarea elsewhere in the same form).
  const sourceRaw = values[action.sourceField] ?? values[field.name];
  const sourceText = typeof sourceRaw === 'boolean' ? '' : String(sourceRaw ?? '');
  const canApply = Boolean(action.targetField);

  async function run(): Promise<void> {
    if (!action || !scope || busy) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const response = await runScopeAiAction(scope, {
        action: action.kind,
        entity: action.entity,
        sourceField: action.sourceField,
        ...(action.targetField ? { targetField: action.targetField } : {}),
        text: sourceText,
      });
      setResult(response);
    } catch (cause) {
      setError(aiErrorMessage(cause, t));
    } finally {
      setBusy(false);
    }
  }

  function applySuggestion(): void {
    if (!result || !action?.targetField) return;
    const next = action.kind === 'classify' ? (result.value ?? result.text) : result.text;
    onApply(action.targetField, next);
  }

  async function copySuggestion(): Promise<void> {
    if (!result) return;
    const ok = await copyToClipboard(result.value ?? result.text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <span className="rt-ai">
      <button
        type="button"
        className="rt-ai-trigger"
        onClick={() => void run()}
        disabled={busy || sourceText.trim().length === 0}
        aria-busy={busy}
      >
        <Sparkles size={13} aria-hidden="true" />
        {busy ? t('AI 生成中…') : label}
      </button>

      {result && !busy && !error && (
        <span className="rt-ai-card" role="status">
          <span className="rt-ai-card-head">
            <Sparkles size={13} aria-hidden="true" />
            <strong>{t('AI 建议')}</strong>
            <em>
              {result.engine === 'model' ? t('AI 模型') : t('本地引擎')}
              {result.lowConfidence ? ` · ${t('低置信度')}` : ''}
            </em>
          </span>
          <span className="rt-ai-card-text">{result.text}</span>
          <span className="rt-ai-card-actions">
            {canApply && (
              <button type="button" className="rt-ai-apply" onClick={applySuggestion}>
                {t('采用建议')}
              </button>
            )}
            <button type="button" onClick={() => void copySuggestion()}>
              {copied ? t('已复制') : t('复制')}
            </button>
            <button type="button" onClick={() => void run()}>
              {t('重新生成')}
            </button>
          </span>
        </span>
      )}

      {error && !busy && (
        <span className="rt-ai-card rt-ai-card-error" role="alert">
          <span className="rt-ai-card-text">{error}</span>
          <span className="rt-ai-card-actions">
            <button type="button" onClick={() => void run()}>{t('重新生成')}</button>
          </span>
        </span>
      )}
    </span>
  );
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engine?: 'model' | 'local';
  isError?: boolean;
}

/** Floating in-app assistant portal. Reads the first entity's records as context. */
export function AiAssistantDrawer({ spec, embedded = false }: { spec: AppSpec; embedded?: boolean }) {
  const t = useT();
  const scope = useContext(DataScopeContext);
  const config = useMemo(() => deriveAiConfig(spec), [spec]);
  const supported = aiEndpointSupported(scope);
  const entityName = spec.entities?.[0]?.name;
  const recordsQuery = useRecords(supported ? scope : null, entityName);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, busy, open]);

  // The Studio preview pane is embedded in a larger chrome; only standalone
  // runtime surfaces (/preview/:id and /p/:slug) get the floating portal.
  if (embedded || !supported || !config.enabled || !config.assistant) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const question = input.trim();
    if (!question || busy || !scope) return;

    setMessages((current) => [...current, { id: nextId(), role: 'user', text: question }]);
    setInput('');
    setBusy(true);
    try {
      const records = (recordsQuery.data ?? []).slice(0, 20).map((record) => {
        const { id: _id, ...fields } = record;
        return fields;
      });
      const result = await runScopeAiAction(scope, { action: 'assistant', question, records });
      setMessages((current) => [
        ...current,
        { id: nextId(), role: 'assistant', text: result.text, engine: result.engine },
      ]);
    } catch (cause) {
      setMessages((current) => [
        ...current,
        { id: nextId(), role: 'assistant', text: aiErrorMessage(cause, t), isError: true },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <>
      <button
        type="button"
        className="rt-ai-fab"
        aria-label={t('AI 助手')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}
      </button>

      {open && (
        <section className="rt-ai-drawer" role="dialog" aria-modal="false" aria-label={t('AI 助手')}>
          <header className="rt-ai-drawer-head">
            <strong>
              <Sparkles size={16} aria-hidden="true" />
              {t('AI 助手')}
            </strong>
            <button type="button" className="rt-ai-icon-button" aria-label={t('关闭')} onClick={() => setOpen(false)}>
              <X size={17} />
            </button>
          </header>

          <div className="rt-ai-messages" ref={scrollRef}>
            {messages.length === 0 && (
              <p className="rt-ai-hint">{t('向 AI 助手提问，例如：总结一下最近的记录')}</p>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`rt-ai-bubble rt-ai-bubble-${message.role}${message.isError ? ' rt-ai-bubble-error' : ''}`}
              >
                <span>{message.text}</span>
                {message.role === 'assistant' && message.engine && !message.isError && (
                  <em>{message.engine === 'model' ? t('AI 模型') : t('本地引擎')}</em>
                )}
              </div>
            ))}
            {busy && (
              <div className="rt-ai-bubble rt-ai-bubble-assistant">
                <span className="rt-ai-typing">{t('AI 正在思考…')}</span>
              </div>
            )}
          </div>

          <form className="rt-ai-composer" onSubmit={(event) => void handleSubmit(event)}>
            <input
              value={input}
              maxLength={1000}
              placeholder={t('向 AI 助手提问…')}
              onChange={(event) => setInput(event.target.value)}
            />
            <button type="submit" className="rt-ai-send" aria-label={t('发送')} disabled={busy || input.trim().length === 0}>
              <Send size={15} />
            </button>
          </form>
          <p className="rt-ai-footnote">{t('AI 助手基于当前应用记录回答，不会替你修改数据。')}</p>
        </section>
      )}
    </>,
    document.body,
  );
}
