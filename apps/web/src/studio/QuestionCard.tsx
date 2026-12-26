import { useMemo, useState } from 'react';
import { HelpCircle, CheckCircle2, ChevronDown, Send } from 'lucide-react';
import type { AnswerValue, Interaction, Question } from '../lib/types';
import { extractAnswers, extractQuestions } from '../lib/spec';
import { Badge } from '../components/ui';
import { useT } from '../i18n';

interface QuestionCardProps {
  interaction: Interaction;
  onSubmit: (interactionId: string, answers: AnswerValue[]) => Promise<void>;
  busy?: boolean;
}

function optionLabel(option: string | { label: string; value?: string }): string {
  return typeof option === 'string' ? option : option.label;
}

function optionValue(option: string | { label: string; value?: string }): string {
  return typeof option === 'string' ? option : option.value ?? option.label;
}

export function QuestionCard({ interaction, onSubmit, busy }: QuestionCardProps) {
  const t = useT();
  const questions = useMemo<Question[]>(() => extractQuestions(interaction), [interaction]);
  const savedAnswers = useMemo<AnswerValue[]>(() => extractAnswers(interaction), [interaction]);
  const readOnly = ['answered', 'approved', 'declined', 'expired', 'cancelled'].includes(interaction.status);
  const [collapsed, setCollapsed] = useState(false);
  const [values, setValues] = useState<Record<string, string | string[] | boolean>>(() => {
    const initial: Record<string, string | string[] | boolean> = {};
    questions.forEach((question) => {
      const saved = savedAnswers.find((answer) => answer.questionId === question.id);
      if (saved) initial[question.id] = saved.value;
      else if (question.type === 'multiple') initial[question.id] = [];
      else if (question.type === 'boolean') initial[question.id] = false;
      else initial[question.id] = '';
    });
    return initial;
  });
  const [submitting, setSubmitting] = useState(false);

  async function submit(): Promise<void> {
    const answers: AnswerValue[] = questions.map((question) => ({
      questionId: question.id,
      value: values[question.id] ?? (question.type === 'multiple' ? [] : ''),
    }));
    setSubmitting(true);
    try {
      await onSubmit(interaction.id, answers);
    } finally {
      setSubmitting(false);
    }
  }

  function toggleMultiple(questionId: string, value: string): void {
    setValues((current) => {
      const existing = Array.isArray(current[questionId]) ? current[questionId] as string[] : [];
      return {
        ...current,
        [questionId]: existing.includes(value) ? existing.filter((item) => item !== value) : [...existing, value],
      };
    });
  }

  return (
    <article className={`question-card ${readOnly ? 'answered' : 'pending'}`}>
      <header>
        <button type="button" className="question-collapse" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed}>
          <HelpCircle size={17} />
          <strong>{interaction.title ?? t('问题')}</strong>
          <ChevronDown size={15} className={collapsed ? 'rotate' : ''} />
        </button>
        {readOnly ? <Badge tone="success"><CheckCircle2 size={12} /> {t('只读')}</Badge> : <Badge tone="warning">{t('待回答')}</Badge>}
      </header>
      {!collapsed && (
        <div className="question-body">
          {interaction.prompt && questions.length <= 1 && <p className="question-prompt">{interaction.prompt}</p>}
          {questions.map((question, index) => {
            const type = question.type ?? (question.options ? 'single' : 'text');
            const current = values[question.id] ?? (type === 'multiple' ? [] : '');
            return (
              <fieldset key={question.id} className="question-field">
                <legend>{index + 1}. {t(question.title ?? question.prompt ?? question.id)}{question.required && <em>*</em>}</legend>
                {type === 'text' && (
                  <textarea
                    rows={3}
                    disabled={readOnly}
                    value={String(current ?? '')}
                    placeholder={t('输入你的答案')}
                    onChange={(event) => setValues((state) => ({ ...state, [question.id]: event.target.value }))}
                  />
                )}
                {type === 'boolean' && (
                  <label className="question-option">
                    <input type="checkbox" disabled={readOnly} checked={Boolean(current)} onChange={(event) => setValues((state) => ({ ...state, [question.id]: event.target.checked }))} />
                    <span>{t('是 / 同意')}</span>
                  </label>
                )}
                {(type === 'single' || type === 'multiple') && (
                  <div className="question-options">
                    {(question.options ?? []).map((option) => {
                      const value = optionValue(option);
                      const label = optionLabel(option);
                      const checked = type === 'multiple'
                        ? Array.isArray(current) && current.includes(value)
                        : current === value;
                      return (
                        <label key={value} className={`question-option ${checked ? 'checked' : ''}`}>
                          <input
                            type={type === 'multiple' ? 'checkbox' : 'radio'}
                            name={question.id}
                            disabled={readOnly}
                            checked={checked}
                            onChange={() => type === 'multiple'
                              ? toggleMultiple(question.id, value)
                              : setValues((state) => ({ ...state, [question.id]: value }))}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            );
          })}
          {!readOnly && (
            <button type="button" className="btn btn-primary btn-sm" disabled={submitting || busy} onClick={() => void submit()}>
              {submitting ? t('提交中…') : <><Send size={14} /> {t('提交答案')}</>}
            </button>
          )}
          {readOnly && savedAnswers.length > 0 && (
            <dl className="saved-answers">
              {savedAnswers.map((answer) => (
                <div key={answer.questionId}><dt>{answer.questionId}</dt><dd>{Array.isArray(answer.value) ? answer.value.join(', ') : String(answer.value)}</dd></div>
              ))}
            </dl>
          )}
        </div>
      )}
    </article>
  );
}
