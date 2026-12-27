import { Sparkles } from 'lucide-react';
import { useT } from '../i18n';

interface PendingPreviewBodyProps {
  state?: 'generating' | 'stalled';
}

/**
 * Placeholder shown in Studio/Preview for free-prompt projects (no template
 * selected) until the first generated version exists — never the detected
 * fallback template. The real AppSpec or generated code replaces it as soon
 * as the initial Run completes.
 */
export function PendingPreviewBody({ state = 'generating' }: PendingPreviewBodyProps) {
  const t = useT();
  return (
    <div className="pending-preview" data-testid="pending-preview">
      <span className="pending-preview-orb" aria-hidden="true"><Sparkles size={26} /></span>
      <h2>{t('美好即将展现')}</h2>
      <p>
        {state === 'stalled'
          ? t('本次生成尚未完成，可在对话区查看原因并重试。')
          : t('正在按你的需求生成应用，请稍候…')}
      </p>
      {state === 'generating' && (
        <span className="pending-preview-dots" aria-hidden="true"><i /><i /><i /></span>
      )}
    </div>
  );
}
