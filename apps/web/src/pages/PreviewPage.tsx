import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useProject, useWorkingSpec } from '../lib/queries';
import { AppRuntime } from '../runtime/AppRuntime';
import { StateView } from '../components/ui';
import { useT } from '../i18n';

export function PreviewPage() {
  const { projectId = '' } = useParams();
  const projectQuery = useProject(projectId);
  const specQuery = useWorkingSpec(projectId);
  const spec = specQuery.data;
  const t = useT();

  return (
    <div className="standalone-preview">
      <header className="preview-standalone-bar">
        <Link to={`/projects/${projectId}`} className="btn btn-secondary btn-sm"><ArrowLeft size={15} /> {t('返回 Studio')}</Link>
        <div className="preview-standalone-title">
          <strong>{projectQuery.data?.name ?? spec?.app.name ?? t('预览')}</strong>
          <span>/preview/{projectId}</span>
        </div>
        <a className="btn btn-secondary btn-sm" href={`/preview/${projectId}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t('刷新标签页')}</a>
      </header>
      <main className="preview-standalone-main">
        <StateView loading={specQuery.isLoading} error={specQuery.error} empty={!spec} emptyTitle={t('工作稿尚未生成')} emptyDescription={t('请返回 Studio 启动 Agent 生成。')} onRetry={() => void specQuery.refetch()}>
          {spec && <AppRuntime spec={spec} scope={{ kind: 'project', projectId }} />}
        </StateView>
      </main>
    </div>
  );
}
