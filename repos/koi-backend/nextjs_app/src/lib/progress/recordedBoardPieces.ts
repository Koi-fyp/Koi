/**
 * B15: the Progress page board, derived only from the recorded piece count (local read model).
 * One filled slot per recorded piece, in order; never sample data, never a mood or emotion inference.
 */
export interface BoardPiece { id: number; filled: boolean; color: string; achievement: string; description: string; emotion: string }
const PIECE_COLORS = ['#FFD100', '#2DD36F', '#2D63EB', '#FF6B6B', '#845EC2'];
export function recordedBoardPieces(recordedPieces: number): BoardPiece[] {
  const count = Number.isSafeInteger(recordedPieces) && recordedPieces > 0 ? Math.min(recordedPieces, 25) : 0;
  return Array.from({ length: 25 }, (_, id) => id < count
    ? { id, filled: true, color: PIECE_COLORS[id % PIECE_COLORS.length], achievement: `Piece ${id + 1}`, description: 'Recorded on this device', emotion: 'recorded' }
    : { id, filled: false, color: '#f0f0f0', achievement: 'Not yet recorded', description: 'Complete an eligible activity to record a piece', emotion: 'empty' });
}
