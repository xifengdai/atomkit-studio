import { describe, expect, it } from 'vitest';
import {
  applyGame2048Move,
  createGame2048Board,
  emptyGame2048Board,
  hasGame2048Moves,
  hasReachedGame2048,
  highestGame2048Tile,
  isGame2048Over,
  slideGame2048Line,
  spawnGame2048Tile,
} from './game2048';

function fixedRandom(...values: number[]): () => number {
  let index = 0;
  return () => values[index++] ?? 0;
}

describe('2048 line merging rules', () => {
  it('merges equal neighbors once and compacts to the left', () => {
    expect(slideGame2048Line([2, 2, 2, 0])).toEqual({ line: [4, 2, 0, 0], gained: 4 });
    expect(slideGame2048Line([2, 2, 2, 2])).toEqual({ line: [4, 4, 0, 0], gained: 8 });
    expect(slideGame2048Line([2, 2, 4, 0])).toEqual({ line: [4, 4, 0, 0], gained: 4 });
    expect(slideGame2048Line([4, 4, 4, 4])).toEqual({ line: [8, 8, 0, 0], gained: 16 });
  });

  it('does not merge distinct or already-merged tiles in the same move', () => {
    expect(slideGame2048Line([2, 4, 2, 4])).toEqual({ line: [2, 4, 2, 4], gained: 0 });
    expect(slideGame2048Line([0, 2, 0, 4])).toEqual({ line: [2, 4, 0, 0], gained: 0 });
  });
});

describe('2048 board moves', () => {
  const board = [
    2, 2, 0, 0,
    4, 0, 4, 0,
    0, 0, 0, 0,
    8, 8, 8, 8,
  ];

  it('moves and merges left immutably', () => {
    const snapshot = [...board];
    const result = applyGame2048Move(board, 'left');
    expect(result.moved).toBe(true);
    expect(result.gained).toBe(4 + 8 + 32);
    expect(result.board).toEqual([
      4, 0, 0, 0,
      8, 0, 0, 0,
      0, 0, 0, 0,
      16, 16, 0, 0,
    ]);
    expect(board).toEqual(snapshot);
  });

  it('moves and merges right', () => {
    const result = applyGame2048Move([
      0, 0, 2, 2,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ], 'right');
    expect(result.board.slice(0, 4)).toEqual([0, 0, 0, 4]);
    expect(result.gained).toBe(4);
  });

  it('moves and merges up and down', () => {
    const columnBoard = [
      2, 0, 0, 0,
      2, 0, 0, 0,
      4, 0, 0, 0,
      4, 0, 0, 0,
    ];
    const up = applyGame2048Move(columnBoard, 'up');
    expect(up.board.slice(0, 12)).toEqual([4, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0]);
    expect(up.gained).toBe(12);

    const down = applyGame2048Move(columnBoard, 'down');
    expect(down.board.slice(4, 16)).toEqual([0, 0, 0, 0, 4, 0, 0, 0, 8, 0, 0, 0]);
    expect(down.gained).toBe(12);
  });

  it('reports no movement when the board cannot change', () => {
    const blocked = applyGame2048Move([
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 2,
    ], 'left');
    expect(blocked.moved).toBe(false);
    expect(blocked.gained).toBe(0);
  });
});

describe('2048 spawning and game-over detection', () => {
  it('starts with exactly two tiles', () => {
    const fresh = createGame2048Board(fixedRandom(0.1, 0.1, 0.2, 0.5));
    expect(fresh).toHaveLength(16);
    expect(fresh.filter((value) => value > 0)).toHaveLength(2);
    expect(fresh.filter((value) => value > 0).every((value) => value === 2 || value === 4)).toBe(true);
  });

  it('spawns onto an empty cell only and leaves a full board untouched', () => {
    const base = emptyGame2048Board();
    base[0] = 2;
    const spawned = spawnGame2048Tile(base, fixedRandom(0, 0.95));
    expect(spawned[0]).toBe(2);
    expect(spawned.filter((value) => value > 0)).toHaveLength(2);
    expect(spawned).toContain(4);

    const full = Array.from({ length: 16 }, () => 2);
    expect(spawnGame2048Tile(full, fixedRandom(0, 0))).toEqual(full);
  });

  it('detects game over only when full and no neighbors can merge', () => {
    const locked = [
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 2,
    ];
    expect(hasGame2048Moves(locked)).toBe(false);
    expect(isGame2048Over(locked)).toBe(true);
    expect(highestGame2048Tile(locked)).toBe(4);
    expect(hasReachedGame2048(locked)).toBe(false);

    const mergeable = [...locked];
    mergeable[1] = 2;
    expect(hasGame2048Moves(mergeable)).toBe(true);
    expect(isGame2048Over(mergeable)).toBe(false);

    const emptyCell = [...locked];
    emptyCell[15] = 0;
    expect(hasGame2048Moves(emptyCell)).toBe(true);
  });

  it('detects when 2048 has been reached', () => {
    const board = emptyGame2048Board();
    board[0] = 2048;
    expect(hasReachedGame2048(board)).toBe(true);
    expect(highestGame2048Tile(board)).toBe(2048);
  });
});
