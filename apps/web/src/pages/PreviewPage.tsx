import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useProject, useProjectArtifact, useRuns } from '../lib/queries';
import { AppRuntime } from '../runtime/AppRuntime';
import { PendingPreviewBody } from '../studio/PendingPreview';
import { StateView } from '../components/ui';
import { useT } from '../i18n';
import { GENERATED_CODE_IFRAME_SANDBOX, generatedCodePreviewUrl } from '../lib/code-artifact';

export function PreviewPage() {
  const { projectId = '' } = useParams();
  const projectQuery = useProject(projectId);
  const artifactQuery = useProjectArtifact(projectId);
  const runsQuery = useRuns(projectId);
  const project = projectQuery.data;
  const spec = artifactQuery.data?.artifactKind === 'appspec' ? artifactQuery.data.spec : null;
  const codePreviewUrl = generatedCodePreviewUrl(artifactQuery.data);
  const pendingPreview = Boolean(project && !project.templateSelected && !project.currentVersionId);
  const latestRun = (runsQuery.data ?? [])[0] ?? null;
  const pendingState: 'generating' | 'stalled' = latestRun && ['failed', 'stopped'].includes(latestRun.status)
    ? 'stalled'
    : 'generating';
  const empty = !pendingPreview && !spec && !codePreviewUrl;
  const t = useT();

  return (
    <div className="standalone-preview">
      <header className="preview-standalone-bar">
        <Link to={`/projects/${projectId}`} className="btn btn-secondary btn-sm"><ArrowLeft size={15} /> {t('返回 Studio')}</Link>
        <div className="preview-standalone-title">
          <strong>{project?.name ?? spec?.app.name ?? t('预览')}</strong>
          <span>/preview/{projectId}</span>
        </div>
        <a className="btn btn-secondary btn-sm" href={`/preview/${projectId}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t('刷新标签页')}</a>
      </header>
      <main className="preview-standalone-main">
        <StateView loading={projectQuery.isLoading || artifactQuery.isLoading} error={projectQuery.error ?? artifactQuery.error} empty={empty} emptyTitle={t('工作稿尚未生成')} emptyDescription={t('请返回 Studio 启动 Agent 生成。')} onRetry={() => { void projectQuery.refetch(); void artifactQuery.refetch(); }}>
          {pendingPreview ? (
            <section className="pending-preview-standalone" data-testid="pending-preview-standalone">
              <PendingPreviewBody state={pendingState} />
            </section>
          ) : codePreviewUrl ? (
            <iframe
              key={codePreviewUrl}
              className="generated-code-frame"
              data-testid="generated-code-frame"
              src={codePreviewUrl}
              title={t('生成代码预览')}
              sandbox={GENERATED_CODE_IFRAME_SANDBOX}
            />
          ) : (
            spec && <AppRuntime spec={spec} scope={{ kind: 'project', projectId }} />
          )}
        </StateView>
      </main>
    </div>
  );
}
