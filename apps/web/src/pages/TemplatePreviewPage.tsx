import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ExternalLink, Eye } from 'lucide-react';
import { getTemplate } from '../lib/templates';
import { useTemplatePreviewSpec } from '../lib/queries';
import { specFromResponse } from '../lib/spec';
import { seedTemplatePreview } from '../lib/template-preview-store';
import { AppRuntime } from '../runtime/AppRuntime';
import { StateView } from '../components/ui';
import { useT } from '../i18n';

/**
 * Display-only Chinese labels for template categories. The raw English union
 * value stays the filter/search contract in lib/templates; only the preview
 * eyebrow renders through this map.
 */
const TEMPLATE_CATEGORY_LABELS: Record<string, string> = {
  'Landing Page': '落地页',
  'Tool/Dashboard': '工具 / 看板',
  'Full Website': '完整网站',
  'Guided Flow': '引导流程',
};

/**
 * Directly accessible, shareable template preview (/templates/:templateId).
 * The AppSpec is generated statelessly through POST /api/templates/preview-spec
 * (no Project/Run rows); runtime record mutations live in the in-memory
 * template-preview store, so visitors can click through the real UI safely.
 */
export function TemplatePreviewPage() {
  const { templateId = '' } = useParams();
  const navigate = useNavigate();
  const t = useT();
  const template = getTemplate(templateId);
  const specQuery = useTemplatePreviewSpec(template?.id, template?.prompt, template?.name);
  const [seeded, setSeeded] = useState(false);

  // The preview-spec endpoint returns the shared wire AppSpec (flat theme
  // tokens); the runtime consumes the normalized web AppSpec (theme.colors).
  const spec = specFromResponse(specQuery.data);

  useEffect(() => {
    setSeeded(false);
  }, [templateId]);

  useEffect(() => {
    if (!spec || !template) return;
    seedTemplatePreview(template.id, spec);
    setSeeded(true);
  }, [spec, template]);

  if (!template) {
    return (
      <div className="page-container secondary-page template-preview-page">
        <StateView
          empty
          emptyTitle={t('没有找到这个模板')}
          emptyDescription={t('模板链接可能有误，或该示例已下线。')}
        >
          <></>
        </StateView>
        <div className="template-preview-back">
          <Link to="/templates" className="btn btn-secondary" data-testid="template-preview-back"><ArrowLeft size={15} /> {t('返回模板库')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container secondary-page template-preview-page" data-testid="template-preview-page">
      <div className="template-preview-bar">
        <Link to="/templates" className="btn btn-secondary btn-sm" data-testid="template-preview-back">
          <ArrowLeft size={15} /> {t('返回模板库')}
        </Link>
        <div className="template-preview-title">
          <span className="page-eyebrow"><Eye size={12} /> {t('模板实时预览')} · {t(TEMPLATE_CATEGORY_LABELS[template.category] ?? template.category)}</span>
          <h1>{t(template.name)}</h1>
          <span className="template-preview-path">/templates/{template.id}</span>
        </div>
        <div className="template-preview-actions">
          <a
            className="btn btn-secondary btn-sm"
            href={`/templates/${template.id}`}
            target="_blank"
            rel="noreferrer"
            data-testid="template-preview-new-tab"
          >
            <ExternalLink size={15} /> {t('新标签页打开')}
          </a>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="template-preview-use"
            onClick={() => navigate(`/dashboard?template=${template.id}`)}
          >
            {t('使用此模板')} <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <p className="template-preview-description">{t(template.description)}</p>

      <StateView
        loading={specQuery.isLoading || !seeded}
        error={specQuery.error}
        onRetry={() => void specQuery.refetch()}
      >
        {spec && (
          <div className="template-preview-frame" data-testid="template-preview-frame">
            <AppRuntime spec={spec} scope={{ kind: 'template', templateId: template.id }} />
          </div>
        )}
      </StateView>
    </div>
  );
}
