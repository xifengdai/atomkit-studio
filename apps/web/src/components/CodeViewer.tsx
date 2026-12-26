import { useMemo, type ReactNode } from 'react';

interface CodeViewerProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'import', 'from', 'export', 'default', 'interface', 'type',
  'extends', 'new', 'if', 'else', 'for', 'while', 'await', 'async', 'class', 'public', 'private', 'readonly',
  'select', 'insert', 'update', 'delete', 'create', 'table', 'primary', 'key', 'not', 'null', 'default',
]);

function highlightGeneric(code: string): ReactNode[] {
  const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b([A-Za-z_$][\w$]*)\b|(\d+(?:\.\d+)?)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(code)) !== null) {
    if (match.index > last) nodes.push(code.slice(last, match.index));
    const [whole, comment, string, word, number] = match;
    if (comment) nodes.push(<span key={key++} className="tok-comment">{whole}</span>);
    else if (string) nodes.push(<span key={key++} className="tok-string">{whole}</span>);
    else if (word && KEYWORDS.has(word.toLowerCase())) nodes.push(<span key={key++} className="tok-keyword">{whole}</span>);
    else if (number) nodes.push(<span key={key++} className="tok-number">{whole}</span>);
    else nodes.push(whole);
    last = match.index + whole.length;
  }
  if (last < code.length) nodes.push(code.slice(last));
  return nodes;
}

function highlightJson(code: string): ReactNode[] {
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(code)) !== null) {
    if (match.index > last) nodes.push(code.slice(last, match.index));
    const [whole, quoted, colon, literal, number] = match;
    if (quoted && colon) {
      nodes.push(<span key={key++} className="tok-key">{quoted}</span>, colon);
    } else if (quoted) {
      nodes.push(<span key={key++} className="tok-string">{quoted}</span>);
    } else if (literal) {
      nodes.push(<span key={key++} className="tok-literal">{literal}</span>);
    } else if (number) {
      nodes.push(<span key={key++} className="tok-number">{number}</span>);
    } else {
      nodes.push(whole);
    }
    last = match.index + whole.length;
  }
  if (last < code.length) nodes.push(code.slice(last));
  return nodes;
}

export function CodeViewer({ code, language = 'text', showLineNumbers = true }: CodeViewerProps) {
  const highlighted = useMemo(() => (language === 'json' ? highlightJson(code) : highlightGeneric(code)), [code, language]);
  const lines = useMemo(() => code.split('\n').length, [code]);

  return (
    <div className="code-viewer">
      {showLineNumbers && (
        <div className="code-line-numbers" aria-hidden="true">
          {Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}
        </div>
      )}
      <pre className="code-pre"><code>{highlighted}</code></pre>
    </div>
  );
}
