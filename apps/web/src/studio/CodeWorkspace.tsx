import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Search,
  FileJson,
  FileCode2,
  FileText,
  File as FileIcon,
  Folder,
  FolderOpen,
  X,
  Copy,
  Check,
  Download,
  FolderTree,
} from 'lucide-react';
import { useFileContent, useFiles } from '../lib/queries';
import { api } from '../lib/api';
import { buildArtifactFiles, filterFileTree, languageForPath, normalizeFileTree } from '../lib/artifacts';
import { copyText, downloadJson } from '../lib/format';
import type { AppSpec, FileNode } from '../lib/types';
import { CodeViewer } from '../components/CodeViewer';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';

interface CodeWorkspaceProps {
  projectId: string;
  spec: AppSpec;
  artifactKind?: string;
}

interface TreeItemProps {
  node: FileNode;
  depth: number;
  selectedPath: string;
  searchActive: boolean;
  onSelect: (path: string) => void;
}

function FileIconForPath({ path, type }: { path: string; type: string }) {
  if (type === 'directory') return <Folder size={15} className="file-icon folder" />;
  if (path.endsWith('.json')) return <FileJson size={15} className="file-icon json" />;
  if (path.endsWith('.ts') || path.endsWith('.tsx') || path.endsWith('.css') || path.endsWith('.sql')) return <FileCode2 size={15} className="file-icon code" />;
  if (path.endsWith('.md')) return <FileText size={15} className="file-icon text" />;
  return <FileIcon size={15} className="file-icon" />;
}

function TreeItem({ node, depth, selectedPath, searchActive, onSelect }: TreeItemProps) {
  const [open, setOpen] = useState(depth < 1);

  useEffect(() => {
    if (searchActive) setOpen(true);
  }, [searchActive]);

  const active = node.type === 'file' && selectedPath === node.path;
  if (node.type === 'directory') {
    return (
      <div className="file-tree-directory">
        <button
          type="button"
          className="file-tree-row directory"
          style={{ paddingLeft: 10 + depth * 14 }}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <FolderOpen size={15} className="file-icon folder" /> : <Folder size={15} className="file-icon folder" />}
          <span>{node.name}</span>
        </button>
        {open && node.children?.map((child) => (
          <TreeItem
            key={child.path || child.name}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            searchActive={searchActive}
            onSelect={onSelect}
          />
        ))}
      </div>
    );
  }
  return (
    <button type="button" className={`file-tree-row file ${active ? 'active' : ''}`} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => onSelect(node.path)}>
      <FileIconForPath path={node.path} type={node.type} />
      <span>{node.name}</span>
    </button>
  );
}

export function CodeWorkspace({ projectId, spec, artifactKind }: CodeWorkspaceProps) {
  const toast = useToast();
  const t = useT();
  const isCodeArtifact = artifactKind === 'code';
  const filesQuery = useFiles(projectId);
  const fallbackFiles = useMemo(() => buildArtifactFiles(spec), [spec]);
  const sourceFiles = useMemo(
    () => filesQuery.data ?? (isCodeArtifact ? [] : fallbackFiles),
    [filesQuery.data, fallbackFiles, isCodeArtifact],
  );
  const tree = useMemo(() => normalizeFileTree(sourceFiles), [sourceFiles]);
  const filePaths = useMemo(() => sourceFiles.map((file) => file.path), [sourceFiles]);
  const preferredPath = useMemo(() => {
    if (filePaths.length === 0) return '';
    if (filePaths.includes('src/App.tsx')) return 'src/App.tsx';
    if (filePaths.includes('app.spec.json')) return 'app.spec.json';
    return filePaths[0] ?? '';
  }, [filePaths]);
  const [search, setSearch] = useState('');
  const [selectedPath, setSelectedPath] = useState(isCodeArtifact ? '' : 'app.spec.json');
  const [openTabs, setOpenTabs] = useState<string[]>(isCodeArtifact ? [] : ['app.spec.json']);
  const [copied, setCopied] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!preferredPath) return;
    if (selectedPath && filePaths.includes(selectedPath)) {
      initializedRef.current = true;
      return;
    }
    // Preserve the explicit "all tabs closed" empty state instead of
    // immediately re-opening the default file.
    if (initializedRef.current && selectedPath === '' && openTabs.length === 0) return;
    initializedRef.current = true;
    setSelectedPath(preferredPath);
    setOpenTabs((current) => {
      const kept = current.filter((path) => filePaths.includes(path));
      return kept.includes(preferredPath) ? kept : [...kept, preferredPath];
    });
  }, [filePaths, preferredPath, selectedPath, openTabs.length]);

  const contentQuery = useFileContent(projectId, selectedPath);
  const fallbackContent = isCodeArtifact ? undefined : fallbackFiles.find((file) => file.path === selectedPath)?.content;
  const content = contentQuery.data?.content ?? fallbackContent ?? (contentQuery.isLoading ? t('// 工件加载中…') : t('// 暂无可用内容。'));
  const language = contentQuery.data?.language ?? languageForPath(selectedPath);
  const visibleTree = useMemo(() => filterFileTree(tree, search), [tree, search]);
  const searchActive = search.trim().length > 0;
  const selectedTabIndex = Math.max(0, openTabs.indexOf(selectedPath));

  function selectFile(path: string): void {
    setSelectedPath(path);
    setOpenTabs((current) => (current.includes(path) ? current : [...current, path]));
  }

  function closeTab(path: string, event?: ReactMouseEvent<HTMLButtonElement>): void {
    event?.stopPropagation();
    const currentIndex = openTabs.indexOf(path);
    const nextTabs = openTabs.filter((item) => item !== path);
    setOpenTabs(nextTabs);

    if (selectedPath === path) {
      const nextIndex = Math.min(currentIndex, nextTabs.length - 1);
      setSelectedPath(nextIndex >= 0 ? nextTabs[nextIndex] : '');
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>, path: string, index: number): void {
    // The nested close button is a real button; let it handle Enter/Space natively.
    if ((event.target as HTMLElement).closest('.code-tab-close')) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % openTabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + openTabs.length) % openTabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = openTabs.length - 1;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectFile(path);
      return;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextPath = openTabs[nextIndex];
    selectFile(nextPath);
    event.currentTarget.closest('[role="tablist"]')
      ?.querySelector<HTMLElement>(`[data-tab-index="${nextIndex}"]`)
      ?.focus();
  }

  async function copyCurrent(): Promise<void> {
    const ok = await copyText(content);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
      toast.success(t('文件内容已复制'));
    } else {
      toast.error(t('复制失败'));
    }
  }

  async function exportJson(): Promise<void> {
    if (isCodeArtifact) {
      try {
        const exported = await api.exportProject(projectId);
        downloadJson('project-code.json', exported);
        toast.success(t('项目源码 JSON 已导出'));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('复制失败'));
      }
      return;
    }
    downloadJson('app.spec.json', spec);
    toast.success(t('AppSpec JSON 已导出'));
  }

  return (
    <section className="code-workspace">
      <aside className="code-sidebar">
        <div className="code-sidebar-head"><FolderTree size={16} /><strong>{t('项目文件')}</strong></div>
        <label className="code-search">
          <Search size={15} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('搜索文件')} aria-label={t('搜索文件')} />
        </label>
        <div className="file-tree">
          {visibleTree.map((node) => (
            <TreeItem
              key={node.path || node.name}
              node={node}
              depth={0}
              selectedPath={selectedPath}
              searchActive={searchActive}
              onSelect={selectFile}
            />
          ))}
          {visibleTree.length === 0 && <div className="code-empty-tree">{t('没有匹配文件')}</div>}
        </div>
        <div className="code-sidebar-footer">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void exportJson()}><Download size={14} /> {t('导出 JSON')}</button>
          <a className="btn btn-ghost btn-sm" href={api.exportProjectUrl(projectId, 'json')} target="_blank" rel="noreferrer">{t('服务端导出')}</a>
        </div>
      </aside>

      <div className="code-main">
        <div className="code-tabs-bar">
          <div className="code-tabs" role="tablist" aria-label={t('打开的工件文件')}>
            {openTabs.map((path, index) => {
              const isActive = selectedPath === path;
              const tabId = `code-tab-${index}`;
              return (
                <div
                  key={path}
                  id={tabId}
                  data-tab-index={index}
                  role="tab"
                  tabIndex={isActive ? 0 : -1}
                  aria-selected={isActive}
                  aria-controls="code-tabpanel"
                  className={`code-tab ${isActive ? 'active' : ''}`}
                  onClick={() => selectFile(path)}
                  onKeyDown={(event) => handleTabKeyDown(event, path, index)}
                >
                  <FileIconForPath path={path} type="file" />
                  <span>{path.split('/').pop()}</span>
                  <button
                    type="button"
                    className="code-tab-close"
                    aria-label={t('关闭 {path}', { path })}
                    onClick={(event) => closeTab(path, event)}
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="code-tab-actions">
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => void copyCurrent()} disabled={!selectedPath}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('已复制') : t('复制')}
            </button>
          </div>
        </div>
        <div className="code-breadcrumb mono">{selectedPath || t('未选择文件')}</div>
        {selectedPath ? (
          <div id="code-tabpanel" className="code-tabpanel" role="tabpanel" aria-labelledby={`code-tab-${selectedTabIndex}`}>
            <CodeViewer code={content} language={language} />
          </div>
        ) : (
          <div className="code-empty-state" id="code-tabpanel" role="tabpanel">
            <FileCode2 size={42} />
            <strong>{isCodeArtifact ? t('选择文件以查看生成的源码') : t('选择文件以查看生成的工件')}</strong>
            <p>
              {isCodeArtifact
                ? t('以下为当前版本真实生成的 React/HTML 源码（index.html、src/**），由模型生成并在 npm 沙箱中构建后用于预览与发布。')
                : t('所有代码视图均由 AppSpec 或服务端工件派生；Demo 不在线构建或执行任意生成代码。')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
