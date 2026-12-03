import { newestFirst, timeOf } from '@/lib/platform/sort';
it('orders newest first by Date.parse with a descending id tiebreak; bad dates last', () => {
  const rows = [
    { id: 'a', at: '2026-10-21T00:00:00Z' }, { id: 'b', at: '2026-10-21T00:00:00.000Z' }, { id: 'c', at: '2026-12-01T10:00:00.123Z' },
    { id: 'd', at: 'not a date' }, { id: 'e', at: '2026-10-21T05:00:00+05:00' }, { id: 'f', at: undefined as unknown as string },
  ];
  expect(newestFirst(rows, r => r.at).map(r => r.id)).toEqual(['c', 'e', 'b', 'a', 'f', 'd']);
  expect(timeOf('2026-10-21T00:00:00Z')).toBe(timeOf('2026-10-21T00:00:00.000Z'));   // string compare would differ
});
