import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { PanelLeftOpen, AlertTriangle, Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { ChatPanel } from '../studio/ChatPanel';
import { CodeWorkspace } from '../studio/CodeWorkspace';
import { DataPanel } from '../studio/DataPanel';
import { HistoryDrawer } from '../studio/HistoryDrawer';
import { PreviewPane } from '../studio/PreviewPane';
import { PendingPreviewBody } from '../studio/PendingPreview';
import { StudioTopBar, type StudioPanel } from '../studio/StudioTopBar';
import { StateView } from '../components/ui';
import { useToast } from '../components/Toast';
import {
  queryKeys,
  useProject,
  useProjectArtifact,
  useProviderStatus,
  useRun,
  useRuns,
  useSaveWorkingSpec,
  useSendMessage,
  useWorkingSpec,
} from '../lib/queries';
import { generatedCodePreviewUrl } from '../lib/code-artifact';
import { useRunStream } from '../lib/useRunStream';
import { isMissingRunError } from '../lib/run-polling';
import { cn, downloadJson } from '../lib/format';
import type { AppSpec, CreatedMessageResponse, SelectionContext } from '../lib/types';
import { runEffectiveLabel, runUsesOfflineEngine } from '../lib/provider';
import { isActiveRunStatus, isTerminalRunStatus } from '../lib/run-status';
import { useT } from '../i18n';

function panelFromBlock(block: string | null): StudioPanel {
  if (block === 'Editor') return 'code';
  if (block === 'Data') return 'data';
  return 'preview';
}

function blockFromPanel(panel: StudioPanel): string {
  if (panel === 'code') return 'Editor';
  if (panel === 'data') return 'Data';
  return 'Preview';
}

export function StudioPage() {
  const { projectId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();

  const blockParam = searchParams.get('block');
  const runParam = searchParams.get('run');

  const projectQuery = useProject(projectId);
  const specQuery = useWorkingSpec(projectId);
  const artifactQuery = useProjectArtifact(projectId);
  const codePreviewUrl = generatedCodePreviewUrl(artifactQuery.data);
  const runsQuery = useRuns(projectId);
  const runFromUrlQuery = useRun(runParam ?? undefined);
  const providerQuery = useProviderStatus();
  const sendMessageMutation = useSendMessage(projectId);
  const saveSpecMutation = useSaveWorkingSpec(projectId);

  const [panel, setPanel] = useState<StudioPanel>(() => panelFromBlock(blockParam));
  const [historyOpen, setHistoryOpen] = useState<boolean>(() => blockParam === 'History');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [follow, setFollow] = useState(() => !searchParams.get('run'));
  const [selection, setSelection] = useState<SelectionContext | null>(null);
  const [localSpec, setLocalSpec] = useState<AppSpec | null>(null);

  const project = projectQuery.data;
  const serverSpec = specQuery.data ?? null;
  const spec = localSpec ?? serverSpec;
  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const missingRunParam = runParam && isMissingRunError(runFromUrlQuery.error) ? runParam : null;
  const selectedRun = useMemo(() => {
    const fromUrl = runFromUrlQuery.data;
    if (fromUrl) return fromUrl;
    if (runParam) {
      const matching = runs.find((run) => run.id === runParam);
      if (matching) return matching;
      if (missingRunParam) {
        return runs.find((run) => isActiveRunStatus(run.status)) ?? runs[0] ?? null;
      }
      return null;
    }
    return runs.find((run) => isActiveRunStatus(run.status)) ?? runs[0] ?? null;
  }, [runFromUrlQuery.data, missingRunParam, runParam, runs]);
  const liveRun = useMemo(
    () => runs.find((run) => isActiveRunStatus(run.status)) ?? null,
    [runs],
  );
  const liveRunId = liveRun?.id ?? null;
  const selectedRunIsTerminal = isTerminalRunStatus(selectedRun?.status);
  const stream = useRunStream(selectedRun?.id, { terminal: selectedRunIsTerminal });
  const provider = providerQuery.data;
  const providerOffline = runUsesOfflineEngine(selectedRun, provider);
  const effectiveProviderLabel = runEffectiveLabel(selectedRun, provider);
  // Free-prompt projects (no template chosen) show a neutral pending page
  // instead of the auto-detected fallback template until the first version exists.
  const pendingPreview = Boolean(project && !project.templateSelected && !project.currentVersionId);
  const pendingRun = liveRun ?? selectedRun ?? runs[0] ?? null;
  const pendingPreviewState: 'generating' | 'stalled' = pendingRun && ['failed', 'stopped'].includes(pendingRun.status)
    ? 'stalled'
    : 'generating';

  useEffect(() => {
    setLocalSpec(serverSpec);
  }, [serverSpec]);

  useEffect(() => {
    const block = searchParams.get('block');
    if (block === 'History') {
      setHistoryOpen(true);
      return;
    }
    setHistoryOpen(false);
    setPanel(panelFromBlock(block));
  }, [searchParams]);

  useEffect(() => {
    if (!missingRunParam) return;
    const next = new URLSearchParams(searchParams);
    next.delete('run');
    setSearchParams(next, { replace: true });
  }, [missingRunParam, searchParams, setSearchParams]);

  useEffect(() => {
    if (!liveRunId) return undefined;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workingSpec(projectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.artifact(projectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.files(projectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.runs(projectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages(projectId) });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [liveRunId, projectId, queryClient]);

  useEffect(() => {
    const selectedRunFinished = selectedRun && isTerminalRunStatus(selectedRun.status);
    const liveRunFinished = liveRun && isTerminalRunStatus(liveRun.status);
    if (!selectedRunFinished && !liveRunFinished) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.workingSpec(projectId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.artifact(projectId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.files(projectId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.versions(projectId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.messages(projectId) });
  }, [
    selectedRun?.id,
    selectedRun?.status,
    liveRun?.id,
    liveRun?.status,
    projectId,
    queryClient,
  ]);

  useEffect(() => {
    if (!follow || !liveRun || selectedRun?.id === liveRun.id) return;
    const next = new URLSearchParams(searchParams);
    next.set('run', liveRun.id);
    setSearchParams(next, { replace: true });
  }, [follow, liveRun, selectedRun?.id, searchParams, setSearchParams]);

  function writeLocation(nextPanel: StudioPanel, nextHistoryOpen: boolean): void {
    const next = new URLSearchParams(searchParams);
    next.set('block', nextHistoryOpen ? 'History' : blockFromPanel(nextPanel));
    if (selectedRun?.id) next.set('run', selectedRun.id);
    else if (runParam) next.set('run', runParam);
    setSearchParams(next, { replace: true });
  }

  function navigateToRun(runId: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('run', runId);
    setSearchParams(next, { replace: true });
  }

  function handlePanelChange(nextPanel: StudioPanel): void {
    setPanel(nextPanel);
    setHistoryOpen(false);
    writeLocation(nextPanel, false);
  }

  function handleOpenHistory(): void {
    setHistoryOpen(true);
    writeLocation(panel, true);
  }

  function handleCloseHistory(): void {
    setHistoryOpen(false);
    writeLocation(panel, false);
  }

  async function handleSend(body: { content: string; selection?: SelectionContext }): Promise<CreatedMessageResponse> {
    const response = await sendMessageMutation.mutateAsync({ ...body, queueIfBusy: true });
    const nextRunId = response.run?.id ?? response.activeRunId ?? (response.queued ? liveRunId : null);
    if (nextRunId) {
      setFollow(true);
      const next = new URLSearchParams(searchParams);
      next.set('run', nextRunId);
      next.set('block', historyOpen ? 'History' : blockFromPanel(panel));
      setSearchParams(next, { replace: true });
    }
    return response;
  }

  function handleSelectRun(runId: string): void {
    setFollow(false);
    navigateToRun(runId);
  }

  function handleReturnToLiveRun(): void {
    if (!liveRunId) return;
    setFollow(true);
    navigateToRun(liveRunId);
  }

  function handleToggleFollow(): void {
    const nextFollow = !follow;
    setFollow(nextFollow);
    if (nextFollow && liveRunId) navigateToRun(liveRunId);
  }

  function handleAsk(prompt: string, askSelection: SelectionContext): void {
    setSelection(askSelection);
    void handleSend({ content: prompt, selection: askSelection }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : t('发送视觉修改请求失败'));
    });
  }

  function handlePersistSpec(nextSpec: AppSpec): void {
    setLocalSpec(nextSpec);
    saveSpecMutation.mutate(nextSpec, {
      onError: (error: unknown) => {
        toast.error(error instanceof Error ? error.message : t('视觉修改保存失败，已恢复服务端工作稿'));
        void specQuery.refetch();
      },
    });
  }

  function handleExport(): void {
    if (!spec) {
      toast.error(t('AppSpec 尚未生成，暂时无法导出'));
      return;
    }
    downloadJson(`${project?.name?.trim() || 'atomkit-app'}.appspec.json`, spec);
  }

  if (projectQuery.isLoading) {
    return (
      <div className="studio-page studio-boot-state">
        <div className="studio-boot-card">
          <Loader2 size={26} className="spinner" />
          <strong>{t('正在打开 AtomKit Studio…')}</strong>
          <span>{t('加载项目、工作稿、Agent Runs 与 Provider 状态')}</span>
        </div>
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <div className="studio-page studio-boot-state">
        <StateView
          loading={false}
          error={projectQuery.error ?? new Error(t('项目不存在或 Server 未启动'))}
          empty={false}
          onRetry={() => void projectQuery.refetch()}
        >
          <></>
        </StateView>
      </div>
    );
  }

  return (
    <div className={cn('studio-page', leftCollapsed && 'studio-left-collapsed')}>
      <StudioTopBar
        project={project}
        panel={panel}
        onPanelChange={handlePanelChange}
        onOpenHistory={handleOpenHistory}
        historyOpen={historyOpen}
        follow={follow}
        onToggleFollow={handleToggleFollow}
        onToggleLeft={() => setLeftCollapsed((value) => !value)}
        activeRun={selectedRun}
        providerLabel={effectiveProviderLabel}
        providerOffline={providerOffline}
        onExport={handleExport}
      />

      <div className="studio-body">
        {!leftCollapsed && (
          <ChatPanel
            projectId={projectId}
            runs={runs}
            activeRun={selectedRun}
            liveRun={liveRun}
            events={stream.events}
            selection={selection}
            onClearSelection={() => setSelection(null)}
            onSend={handleSend}
            onSelectRun={handleSelectRun}
            onReturnToLiveRun={handleReturnToLiveRun}
            sending={sendMessageMutation.isPending}
          />
        )}

        {leftCollapsed && (
          <button type="button" className="studio-reopen-chat" onClick={() => setLeftCollapsed(false)} title={t('展开 Chat panel')}>
            <PanelLeftOpen size={17} />
            <span>{t('对话')}</span>
          </button>
        )}

        <main className="studio-main" aria-label={t('Studio 工作区')}>
          {panel === 'preview' && (
            pendingPreview ? (
              <section className="preview-pane pending-preview-pane" data-testid="pending-preview-pane">
                <PendingPreviewBody state={pendingPreviewState} />
              </section>
            ) : spec ? (
              <PreviewPane
                projectId={projectId}
                spec={spec}
                codePreviewUrl={codePreviewUrl}
                selection={selection}
                onSelectionChange={setSelection}
                onPersistSpec={handlePersistSpec}
                onAsk={handleAsk}
              />
            ) : (
              <StudioCanvasLoading specQuery={specQuery} />
            )
          )}

          {panel === 'code' && (
            spec ? <CodeWorkspace projectId={projectId} spec={spec} artifactKind={artifactQuery.data?.artifactKind} /> : <StudioCanvasLoading specQuery={specQuery} />
          )}

          {panel === 'data' && (
            spec ? <DataPanel projectId={projectId} spec={spec} /> : <StudioCanvasLoading specQuery={specQuery} />
          )}
        </main>
      </div>

      <HistoryDrawer
        projectId={projectId}
        open={historyOpen}
        currentVersionId={project.currentVersionId}
        onClose={handleCloseHistory}
        onRestored={() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.workingSpec(projectId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.artifact(projectId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.files(projectId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });
        }}
      />

      {saveSpecMutation.isError && (
        <div className="studio-inline-error" role="alert">
          <AlertTriangle size={15} />
          <span>{saveSpecMutation.error instanceof Error ? saveSpecMutation.error.message : t('工作稿保存失败')}</span>
        </div>
      )}
    </div>
  );
}

function StudioCanvasLoading({ specQuery }: { specQuery: ReturnType<typeof useWorkingSpec> }) {
  const t = useT();
  return (
    <div className="studio-canvas-loading">
      <StateView
        loading={specQuery.isLoading}
        error={specQuery.error}
        empty={!specQuery.isLoading && !specQuery.data}
        emptyTitle={t('AppSpec 尚未生成')}
        emptyDescription={t('Agent 首次生成完成后，Preview、Code 和 Data 工作区会自动出现。')}
        onRetry={() => void specQuery.refetch()}
      >
        <div className="studio-canvas-skeleton">
          <div className="skeleton-browser-bar" />
          <div className="skeleton-hero" />
          <div className="skeleton-row">
            <span />
            <span />
            <span />
          </div>
        </div>
      </StateView>
    </div>
  );
}
