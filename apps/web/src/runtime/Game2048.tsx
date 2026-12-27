import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Trophy } from 'lucide-react';
import type { AppBlock } from '../lib/types';
import { getString } from '../lib/spec';
import {
  applyGame2048Move,
  createGame2048Board,
  hasReachedGame2048,
  isGame2048Over,
  spawnGame2048Tile,
  type Game2048Board,
  type Game2048Direction,
} from '../lib/game2048';
import { useT } from '../i18n';

interface Game2048State {
  board: Game2048Board;
  score: number;
  best: number;
  moves: number;
}

const KEY_DIRECTIONS: Record<string, Game2048Direction> = {
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

function readBestScore(storageKey: string): number {
  try {
    if (typeof window === 'undefined') return 0;
    const raw = window.localStorage.getItem(storageKey);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(storageKey: string, value: number): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(storageKey, String(value));
  } catch {
    // Private mode / quota errors must not break gameplay.
  }
}

function createInitialState(storageKey: string): Game2048State {
  return { board: createGame2048Board(), score: 0, best: readBestScore(storageKey), moves: 0 };
}

/**
 * Interactive 2048 game rendered by the generic runtime for `game2048` blocks.
 * Keyboard (arrow keys / WASD), on-screen direction buttons, score tracking and
 * restart all run locally in the browser; no backend call is required.
 */
export function Game2048Block({ block }: { block: AppBlock }) {
  const t = useT();
  const storageKey = useMemo(() => `atomkit.game2048.${block.id}.best`, [block.id]);
  const [state, setState] = useState<Game2048State>(() => createInitialState(storageKey));

  useEffect(() => {
    if (state.best > 0) writeBestScore(storageKey, state.best);
  }, [state.best, storageKey]);

  const gameOver = isGame2048Over(state.board);
  const won = hasReachedGame2048(state.board);

  const move = useCallback((direction: Game2048Direction): void => {
    setState((current) => {
      if (isGame2048Over(current.board)) return current;
      const result = applyGame2048Move(current.board, direction);
      if (!result.moved) return current;
      const board = spawnGame2048Tile(result.board);
      const score = current.score + result.gained;
      return { board, score, best: Math.max(current.best, score), moves: current.moves + 1 };
    });
  }, []);

  const restart = useCallback((): void => {
    setState((current) => ({ board: createGame2048Board(), score: 0, best: current.best, moves: 0 }));
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && typeof target.closest === 'function'
        && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      const direction = KEY_DIRECTIONS[event.key.toLowerCase()];
      if (!direction) return;
      event.preventDefault();
      move(direction);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [move]);

  const title = getString(block.props, 'title', t('2048'));
  const subtitle = getString(block.props, 'subtitle', t('方向键 / WASD 移动，相同数字会合并。'));
  const cells = Array.from({ length: 16 }, (_, index) => state.board[index] ?? 0);

  return (
    <div className="rt-2048" data-testid="game-2048">
      <div className="rt-2048-head">
        <header className="rt-2048-intro">
          <h2 data-field-path={`${block.id}.props.title`}>{title}</h2>
          {subtitle && <p data-field-path={`${block.id}.props.subtitle`}>{subtitle}</p>}
        </header>
        <div className="rt-2048-stats">
          <div className="rt-2048-stat">
            <span>{t('分数')}</span>
            <strong data-testid="game-2048-score">{state.score}</strong>
          </div>
          <div className="rt-2048-stat">
            <span>{t('最高分')}</span>
            <strong data-testid="game-2048-best">{state.best}</strong>
          </div>
          <button type="button" className="rt-2048-restart" data-testid="game-2048-restart" onClick={restart}>
            <RotateCcw size={15} aria-hidden="true" /> {t('重新开始')}
          </button>
        </div>
      </div>

      {won && (
        <div className="rt-2048-won" data-testid="game-2048-won" role="status">
          <Trophy size={15} aria-hidden="true" /> {t('达成 2048！继续挑战更高分吧。')}
        </div>
      )}

      <div className="rt-2048-stage">
        <div className="rt-2048-board" data-testid="game-2048-board" role="group" aria-label={t('2048 棋盘')}>
          {cells.map((value, index) => (
            <div
              key={index}
              className={value > 0 ? `rt-2048-cell rt-2048-tile rt-2048-v${value > 2048 ? 'super' : value}` : 'rt-2048-cell'}
              data-testid="game-2048-cell"
              data-value={value}
              aria-label={value > 0 ? String(value) : t('空格')}
            >
              {value > 0 ? value : ''}
            </div>
          ))}
        </div>

        {gameOver && (
          <div className="rt-2048-overlay" data-testid="game-2048-over" role="status">
            <strong>{t('游戏结束')}</strong>
            <span>{t('本局得分 {score}', { score: state.score })}</span>
            <button type="button" className="runtime-button runtime-button-primary" onClick={restart}>
              {t('再来一局')}
            </button>
          </div>
        )}
      </div>

      <div className="rt-2048-controls" aria-label={t('方向控制')}>
        <button type="button" className="rt-2048-up" aria-label={t('向上移动')} onClick={() => move('up')}>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
        <button type="button" className="rt-2048-left" aria-label={t('向左移动')} onClick={() => move('left')}>
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
        <button type="button" className="rt-2048-down" aria-label={t('向下移动')} onClick={() => move('down')}>
          <ArrowDown size={17} aria-hidden="true" />
        </button>
        <button type="button" className="rt-2048-right" aria-label={t('向右移动')} onClick={() => move('right')}>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
      <p className="rt-2048-hint">{t('方向键 / WASD 移动，相同数字会合并。')}</p>
    </div>
  );
}
