import copy from '@/lib/chat/capabilityCopy.json';
/** Batch 10: Urdu for the trusted-event notices (B04-B06) and the three disclosures, from the reviewed reply design
 *  (capabilityCopy.json, generated). The name KOI stays in Latin letters. Native review pending (NATIVE_REVIEW.md). */
export const urCapability: Record<string, string> = Object.fromEntries([
  ...Object.values(copy.events).map(e => [e.en, e.ur] as const),
  ...copy.disclosures.map(d => [d.en, d.ur] as const),
  ['About KOI', 'KOI کے بارے میں'], ['Got it', 'ٹھیک ہے'], ['Camera on', 'کیمرا آن'], ['Mic recording', 'مائک ریکارڈ کر رہا ہے'],
]);
