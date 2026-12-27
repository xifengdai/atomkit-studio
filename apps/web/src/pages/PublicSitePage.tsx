import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Copy, Sparkles, ArrowRight, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { specFromResponse } from '../lib/spec';
import { AppRuntime } from '../runtime/AppRuntime';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/ui';
import { useT } from '../i18n';
import { GENERATED_CODE_IFRAME_SANDBOX, generatedCodePreviewUrlFromPublic } from '../lib/code-artifact';

export function PublicSitePage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const t = useT();
  const [remixing, setRemixing] = useState(false);

  const siteQuery = useQuery({
    queryKey: ['public-site', slug],
    queryFn: () => api.getPublicSite(slug),
    retry: false,
  });
  const spec = specFromResponse(siteQuery.data);
  const codePreviewUrl = generatedCodePreviewUrlFromPublic(siteQuery.data);

  const remixMutation = useMutation({
    mutationFn: () => api.remixSite(slug, { copyData: true }),
    onSuccess: (result) => {
      const target = result.redirectUrl ?? `/projects/${result.projectId}`;
      navigate(target);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('二次创作失败')),
  });

  async function handleRemix(): Promise<void> {
    setRemixing(true);
    try {
      await remixMutation.mutateAsync();
    } finally {
      setRemixing(false);
    }
  }

  if (siteQuery.isLoading) {
    return <div className="public-loading"><Spinner size={28} /><span>{t('正在加载公开应用…')}</span></div>;
  }

  if (siteQuery.isError || (!spec && !codePreviewUrl)) {
    return (
      <div className="public-not-found">
        <AlertTriangle size={34} />
        <h1>{t('公开应用不可访问')}</h1>
        <p>{siteQuery.error instanceof Error ? siteQuery.error.message : t('站点可能尚未发布、已下线，或链接有误。')}</p>
        <div className="not-found-actions">
          <Link className="btn btn-primary" to="/dashboard"><Sparkles size={16} /> {t('创建我的应用')}</Link>
          <Link className="btn btn-secondary" to="/discover">{t('浏览发现页')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="public-site-page">
      <header className="public-remix-bar">
        <Link to="/dashboard" className="public-powered"><span className="brand-mark brand-mark-sm"><Sparkles size={15} /></span> AtomKit Demo</Link>
        <span className="public-slug">/p/{slug}</span>
        <div className="public-bar-spacer" />
        <button type="button" className="btn btn-primary btn-sm" disabled={remixing} onClick={() => void handleRemix()}>
          {remixing ? <Spinner size={15} /> : <Copy size={15} />} {t('二次创作这个应用')} <ArrowRight size={15} />
        </button>
      </header>
      <main className="public-runtime-main">
        {codePreviewUrl ? (
          <iframe
            key={codePreviewUrl}
            className="generated-code-frame"
            data-testid="generated-code-frame"
            src={codePreviewUrl}
            title={t('生成代码应用')}
            sandbox={GENERATED_CODE_IFRAME_SANDBOX}
          />
        ) : (
          spec && <AppRuntime spec={spec} scope={{ kind: 'public', slug }} />
        )}
      </main>
    </div>
  );
}
