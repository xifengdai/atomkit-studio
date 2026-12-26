import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Modal, Spinner } from './ui';
import { useToast } from './Toast';
import { useCreateAutomation, useProjects, useUpdateAutomation } from '../lib/queries';
import {
  AUTOMATION_TIMEZONES,
  applyFrequencyPreset,
  applyRepeatUnit,
  automationToForm,
  buildAutomationPayload,
  clampIntervalValue,
  createDefaultAutomationForm,
  formatTimezoneOption,
  isAutomationFormValid,
  validateAutomationForm,
  type AutomationFormState,
} from '../lib/automation-form';
import type { Automation, AutomationFrequency, AutomationRepeatUnit } from '../lib/types';
import { cn } from '../lib/format';
import { useT } from '../i18n';

interface AutomationCreateModalProps {
  open: boolean;
  onClose: () => void;
  /** When provided the modal works in edit mode and PATCHes this automation. */
  initial?: Automation | null;
  /** Prefill the task draft when opened from a scenario preset. */
  presetTask?: string;
  workspaceId: string;
}

function errorText(code: string | undefined, t: ReturnType<typeof useT>): string | null {
  if (!code) return null;
  switch (code) {
    case 'task_required':
      return t('请填写任务描述（至少 2 个字符）。');
    case 'task_too_short':
      return t('任务描述太短，请补充具体内容。');
    case 'project_required':
      return t('使用已有会话时必须选择一个项目。');
    case 'interval_range':
      return t('间隔需为 1–365 的整数。');
    case 'time_format':
      return t('时间格式应为 HH:MM。');
    case 'timezone_unknown':
      return t('时区无效，请重新选择。');
    default:
      return t('表单内容有误，请检查后重试。');
  }
}

export function AutomationCreateModal({ open, onClose, initial = null, presetTask, workspaceId }: AutomationCreateModalProps) {
  const t = useT();
  const toast = useToast();
  const isEdit = Boolean(initial);

  const [form, setForm] = useState<AutomationFormState>(createDefaultAutomationForm);
  const [submitted, setSubmitted] = useState(false);

  const projectsQuery = useProjects('all', '', workspaceId);
  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const projectIds = useMemo(() => projects.map((project) => project.id), [projects]);

  const createMutation = useCreateAutomation();
  const updateMutation = useUpdateAutomation(initial?.id ?? '');
  const pending = createMutation.isPending || updateMutation.isPending;

  // Reset the draft every time the modal opens for a different target.
  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    if (initial) {
      setForm(automationToForm(initial));
    } else {
      const defaults = createDefaultAutomationForm();
      if (presetTask?.trim()) defaults.task = presetTask;
      setForm(defaults);
    }
  }, [open, initial, presetTask]);

  const errors = validateAutomationForm(form, projectIds);
  const formValid = isAutomationFormValid(form, projectIds);
  const visibleErrors = submitted ? errors : {};

  function update(patch: Partial<AutomationFormState>): void {
    setForm((current) => ({ ...current, ...patch }));
  }

  async function handleSubmit(): Promise<void> {
    setSubmitted(true);
    const currentErrors = validateAutomationForm(form, projectIds);
    if (Object.keys(currentErrors).length > 0) return;
    const payload = buildAutomationPayload(form, workspaceId);
    try {
      if (initial) {
        await updateMutation.mutateAsync(payload);
        toast.success(t('自动化已保存'));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t('自动化已创建，调度器将按计划真实执行'));
      }
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('保存自动化失败'));
    }
  }

  const intervalUnitKey = form.repeatUnit === 'hourly'
    ? '小时'
    : form.repeatUnit === 'weekly'
      ? '周'
      : form.repeatUnit === 'monthly'
        ? '个月'
        : '天';

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={880}
      title={isEdit ? t('编辑自动化') : t('新建自动化')}
      footer={(
        <>
          <button type="button" className="btn btn-secondary" data-testid="automation-cancel" onClick={onClose} disabled={pending}>
            {t('取消')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="automation-submit"
            disabled={!formValid || pending}
            onClick={() => void handleSubmit()}
          >
            {pending && <Spinner size={15} />}
            {isEdit ? t('保存修改') : t('创建')}
          </button>
        </>
      )}
    >
      <div className="automation-modal-grid" data-testid="automation-modal">
        <div className="automation-modal-left">
          <label className="am-field" htmlFor="automation-task-input">
            <span className="am-label">{t('任务')}</span>
            <textarea
              id="automation-task-input"
              data-testid="automation-task-input"
              value={form.task}
              onChange={(event) => update({ task: event.target.value })}
              placeholder={t('描述要运行的任务。')}
              maxLength={12000}
              rows={6}
            />
            {visibleErrors.task && <span className="field-error" role="alert">{errorText(visibleErrors.task, t)}</span>}
          </label>

          <span className="am-label am-runs-label" id="automation-runs-label">{t('运行位置')}</span>
          <div className="scope-radio-grid" role="radiogroup" aria-labelledby="automation-runs-label">
            <button
              type="button"
              role="radio"
              aria-checked={form.runScope === 'new_chat'}
              data-testid="automation-scope-new"
              className={cn('scope-radio-card', form.runScope === 'new_chat' && 'scope-radio-card-active')}
              onClick={() => update({ runScope: 'new_chat' })}
            >
              <span className="scope-radio-dot" aria-hidden="true" />
              <span className="scope-radio-text">
                <strong>{t('创建新会话')}</strong>
                <small>{t('在独立的新聊天中开始。')}</small>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={form.runScope === 'existing_chat'}
              data-testid="automation-scope-existing"
              className={cn('scope-radio-card', form.runScope === 'existing_chat' && 'scope-radio-card-active')}
              onClick={() => update({ runScope: 'existing_chat' })}
            >
              <span className="scope-radio-dot" aria-hidden="true" />
              <span className="scope-radio-text">
                <strong>{t('使用已有会话')}</strong>
                <small>{t('使用此聊天的上下文。')}</small>
              </span>
            </button>
          </div>

          <label className="am-field" htmlFor="automation-chat-select">
            <span className="am-label">{t('聊天')}</span>
            <select
              id="automation-chat-select"
              data-testid="automation-chat-select"
              value={form.projectId}
              disabled={form.runScope !== 'existing_chat' || projectsQuery.isLoading}
              onChange={(event) => update({ projectId: event.target.value })}
            >
              <option value="">
                {projectsQuery.isLoading ? t('正在加载项目…') : t('选择一个已有项目（聊天）…')}
              </option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
            {form.runScope === 'existing_chat' && visibleErrors.projectId && (
              <span className="field-error" role="alert">{errorText(visibleErrors.projectId, t)}</span>
            )}
            {form.runScope === 'existing_chat' && !projectsQuery.isLoading && projects.length === 0 && (
              <small className="am-hint">{t('当前工作区还没有项目，请先在首页创建一个聊天。')}</small>
            )}
          </label>
        </div>

        <div className="automation-modal-right">
          <fieldset className="schedule-panel">
            <legend>{t('计划')}</legend>

            <div className="schedule-row">
              <label htmlFor="automation-frequency">{t('频率')}</label>
              <select
                id="automation-frequency"
                data-testid="automation-frequency"
                value={form.frequency}
                onChange={(event) => setForm((current) => applyFrequencyPreset(current, event.target.value as AutomationFrequency))}
              >
                <option value="custom">{t('自定义')}</option>
                <option value="hourly">{t('每小时')}</option>
                <option value="daily">{t('每天')}</option>
                <option value="weekly">{t('每周')}</option>
                <option value="monthly">{t('每月')}</option>
              </select>
            </div>

            <div className="schedule-row">
              <label htmlFor="automation-repeat-unit">{t('重复')}</label>
              <select
                id="automation-repeat-unit"
                data-testid="automation-repeat-unit"
                value={form.repeatUnit}
                onChange={(event) => setForm((current) => applyRepeatUnit(current, event.target.value as AutomationRepeatUnit))}
              >
                <option value="hourly">{t('每小时')}</option>
                <option value="daily">{t('每天')}</option>
                <option value="weekly">{t('每周')}</option>
                <option value="monthly">{t('每月')}</option>
              </select>
            </div>

            <div className="schedule-row schedule-interval-row">
              <label id="automation-interval-label">{t('每隔')}</label>
              <div className="interval-stepper" role="group" aria-labelledby="automation-interval-label">
                <button
                  type="button"
                  className="interval-step-button"
                  aria-label={t('减少间隔')}
                  data-testid="automation-interval-dec"
                  disabled={form.intervalValue <= 1}
                  onClick={() => update({ intervalValue: clampIntervalValue(String(form.intervalValue - 1)) })}
                >
                  <Minus size={14} />
                </button>
                <input
                  data-testid="automation-interval"
                  aria-label={t('重复间隔数值')}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.intervalValue}
                  onChange={(event) => update({ intervalValue: clampIntervalValue(event.target.value) })}
                />
                <button
                  type="button"
                  className="interval-step-button"
                  aria-label={t('增加间隔')}
                  data-testid="automation-interval-inc"
                  disabled={form.intervalValue >= 365}
                  onClick={() => update({ intervalValue: clampIntervalValue(String(form.intervalValue + 1)) })}
                >
                  <Plus size={14} />
                </button>
              </div>
              <span className="interval-unit">{t(intervalUnitKey)}</span>
            </div>
            {visibleErrors.intervalValue && <span className="field-error schedule-field-error" role="alert">{errorText(visibleErrors.intervalValue, t)}</span>}

            <div className="schedule-row">
              <label htmlFor="automation-time">{t('时间')}</label>
              <input
                id="automation-time"
                data-testid="automation-time"
                type="time"
                step={60}
                value={form.timeOfDay}
                disabled={form.repeatUnit === 'hourly'}
                onChange={(event) => update({ timeOfDay: event.target.value })}
              />
            </div>
            {form.repeatUnit !== 'hourly' && visibleErrors.timeOfDay && (
              <span className="field-error schedule-field-error" role="alert">{errorText(visibleErrors.timeOfDay, t)}</span>
            )}

            <div className="schedule-row">
              <label htmlFor="automation-timezone">{t('时区')}</label>
              <select
                id="automation-timezone"
                data-testid="automation-timezone"
                value={form.timezone}
                onChange={(event) => update({ timezone: event.target.value })}
              >
                {AUTOMATION_TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>{formatTimezoneOption(zone)}</option>
                ))}
              </select>
            </div>
            {visibleErrors.timezone && <span className="field-error schedule-field-error" role="alert">{errorText(visibleErrors.timezone, t)}</span>}
          </fieldset>

          <label className="am-field notify-field" htmlFor="automation-notify">
            <span className="am-label">{t('通知')}</span>
            <select
              id="automation-notify"
              data-testid="automation-notify"
              value={form.notifyLevel}
              onChange={(event) => update({ notifyLevel: event.target.value as AutomationFormState['notifyLevel'] })}
            >
              <option value="important">{t('重要更新')}</option>
              <option value="all">{t('所有运行结果')}</option>
              <option value="none">{t('不发送通知')}</option>
            </select>
          </label>
        </div>
      </div>
    </Modal>
  );
}
