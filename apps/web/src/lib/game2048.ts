/**
 * Pure 2048 rules used by the generated-app `game2048` runtime block.
 *
 * The board is a flat row-major array (length size * size, 0 = empty).
 * Every function returns a new array and never mutates its input, so React
 * state updates and tests stay predictable.
 */

export const GAME_2048_SIZE = 4;

export type Game2048Direction = 'up' | 'down' | 'left' | 'right';

export type Game2048Board = number[];

export interface Game2048MoveResult {
  board: Game2048Board;
  moved: boolean;
  gained: number;
}

export interface Game2048LineResult {
  line: number[];
  gained: number;
}

/** Create an empty board (all zeroes). */
export function emptyGame2048Board(size: number = GAME_2048_SIZE): Game2048Board {
  return Array.from({ length: Math.max(1, size) * Math.max(1, size) }, () => 0);
}

/** Slide and merge one line to the left; each tile can merge at most once per move. */
export function slideGame2048Line(line: readonly number[]): Game2048LineResult {
  const compact = line.filter((value) => value > 0);
  const merged: number[] = [];
  let gained = 0;
  for (let index = 0; index < compact.length; index += 1) {
    const current = compact[index];
    const next = compact[index + 1];
    if (next !== undefined && next === current) {
      const value = current * 2;
      merged.push(value);
      gained += value;
      index += 1;
    } else {
      merged.push(current);
    }
  }
  while (merged.length < line.length) merged.push(0);
  return { line: merged, gained };
}

function indicesForLine(size: number, lineIndex: number, direction: Game2048Direction): number[] {
  const indices: number[] = [];
  for (let offset = 0; offset < size; offset += 1) {
    if (direction === 'left' || direction === 'right') {
      indices.push(lineIndex * size + offset);
    } else {
      indices.push(offset * size + lineIndex);
    }
  }
  if (direction === 'right' || direction === 'down') indices.reverse();
  return indices;
}

/** Apply one move in a direction, merging equal neighbors, without spawning a tile. */
export function applyGame2048Move(
  board: readonly number[],
  direction: Game2048Direction,
  size: number = GAME_2048_SIZE,
): Game2048MoveResult {
  const safeSize = Math.max(1, size);
  const cells = Array.from({ length: safeSize * safeSize }, (_, index) => {
    const value = board[index];
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  });
  const next = [...cells];
  let moved = false;
  let gained = 0;

  for (let lineIndex = 0; lineIndex < safeSize; lineIndex += 1) {
    const indices = indicesForLine(safeSize, lineIndex, direction);
    const line = indices.map((index) => cells[index]);
    const result = slideGame2048Line(line);
    // `indices` is already ordered in the movement direction for right/down,
    // so the slid line maps straight back onto those coordinates.
    indices.forEach((cellIndex, offset) => {
      const value = result.line[offset] ?? 0;
      next[cellIndex] = value;
      if (value !== line[offset]) moved = true;
    });
    gained += result.gained;
  }

  return { board: next, moved, gained };
}

/** Spawn a 2 (90%) or 4 (10%) tile into a random empty cell. */
export function spawnGame2048Tile(
  board: readonly number[],
  random: () => number = Math.random,
): Game2048Board {
  const cells = [...board];
  const emptyIndices: number[] = [];
  cells.forEach((value, index) => {
    if (!value) emptyIndices.push(index);
  });
  if (emptyIndices.length === 0) return cells;
  const pickIndex = Math.min(emptyIndices.length - 1, Math.floor(random() * emptyIndices.length));
  const target = emptyIndices[Math.max(0, pickIndex)];
  cells[target] = random() < 0.9 ? 2 : 4;
  return cells;
}

/** Create a fresh board with two starting tiles. */
export function createGame2048Board(
  random: () => number = Math.random,
  size: number = GAME_2048_SIZE,
): Game2048Board {
  const empty = emptyGame2048Board(size);
  return spawnGame2048Tile(spawnGame2048Tile(empty, random), random);
}

/** True while an empty cell exists or two orthogonal neighbors can still merge. */
export function hasGame2048Moves(board: readonly number[], size: number = GAME_2048_SIZE): boolean {
  const safeSize = Math.max(1, size);
  for (let row = 0; row < safeSize; row += 1) {
    for (let column = 0; column < safeSize; column += 1) {
      const index = row * safeSize + column;
      const value = board[index] ?? 0;
      if (!value) return true;
      if (column + 1 < safeSize && board[index + 1] === value) return true;
      if (row + 1 < safeSize && board[index + safeSize] === value) return true;
    }
  }
  return false;
}

export function highestGame2048Tile(board: readonly number[]): number {
  return board.reduce((max, value) => (value > max ? value : max), 0);
}

export function isGame2048Over(board: readonly number[], size: number = GAME_2048_SIZE): boolean {
  return !hasGame2048Moves(board, size);
}

export function hasReachedGame2048(board: readonly number[]): boolean {
  return highestGame2048Tile(board) >= 2048;
}
