/**
 * Local chat activity suggestions (B14). Pure functions only: no storage, no network, no clock reads.
 * Port of the mobile selector semantics (repos/koi-mobile/lib/activities/activity_suggestions.dart @ c6b9f3b),
 * extended with the reviewed catalogue and cue lists that live beside it (catalogue.json, cues.json).
 */
import catalogueJson from './catalogue.json';
import cuesJson from './cues.json';

export type SuggestionLanguage = 'en' | 'ur' | 'roman_ur';
interface Words { title: string; step: string }
export interface CatalogueItem {
  id: string; topic: string; subtopic?: string | null; duration_min: number;
  energy: 'low_ok' | 'needs_some_energy'; needs_movement: boolean; needs_other_person: boolean;
  en: Words; ur: Words; roman_ur: Words; needs_native_review: boolean;
}
export interface ActivitySuggestion {
  id: string;
  /** Context key used for 30-minute dismissal (the topic, e.g. "desk"). */
  topic: string;
  language: SuggestionLanguage;
  title: string; step: string; minutes: number;
  labels: { duration: string; save: string; edit: string; dismiss: string };
}
export interface SuggestionSignals { checkInEnergy?: number | null; checkInMood?: number | null; checkInConnection?: number | null; uiLanguage?: 'en' | 'ur' }

export const CATALOGUE: readonly CatalogueItem[] = catalogueJson as CatalogueItem[];
const BY_ID = new Map(CATALOGUE.map(item => [item.id, item]));
type CueLists = Record<'en' | 'ur' | 'roman_ur', string[]>;
const CUES = cuesJson as unknown as {
  topic_cues: Record<string, CueLists>; low_energy_cues: CueLists; time_limit_cues: Record<'1_min' | '2_min', CueLists>;
  refusal_cues: CueLists; refusal_cues_movement: CueLists; refusal_cues_contact: CueLists;
};

/** Whole-token pattern: letters/digits may not touch either side (so "12 minutes" never matches "2 min"). */
const pattern = (source: string) => new RegExp('(?<![\\p{L}\\p{M}\\p{N}])(?:' + source + ')(?![\\p{L}\\p{M}\\p{N}])', 'u');
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

/** Lower case, no Arabic diacritics, ASCII digits, punctuation as spaces (apostrophe and hyphen kept), single spaces. */
export function normalizeText(text: string): string {
  return text.toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)))
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type CueMatcher = { test(text: string): boolean; language(text: string): SuggestionLanguage | null };
function cueMatcher(lists: CueLists | undefined): CueMatcher {
  const byLanguage = (['ur', 'roman_ur', 'en'] as const).map(language =>
    [language, (lists?.[language] ?? []).length ? pattern((lists![language]).map(cue => escape(normalizeText(cue))).join('|')) : null] as const);
  return {
    test: text => byLanguage.some(([, re]) => !!re && re.test(text)),
    language: text => byLanguage.find(([, re]) => !!re && re.test(text))?.[0] ?? null,
  };
}
const TOPIC_CUE = Object.fromEntries(Object.entries(CUES.topic_cues).map(([topic, lists]) => [topic, cueMatcher(lists)])) as Record<string, CueMatcher>;
/** Multi-word cues ("need a break", "sitting all day") state the need itself; a bare word ("exam") only names the topic (mobile parity). */
const multiWord = (lists: CueLists): CueLists => ({ en: lists.en.filter(c => /\s/.test(c.trim())), ur: lists.ur.filter(c => /\s/.test(c.trim())), roman_ur: lists.roman_ur.filter(c => /\s/.test(c.trim())) });
const NEED_CUE = Object.fromEntries(Object.entries(CUES.topic_cues).map(([topic, lists]) => [topic, cueMatcher(multiWord(lists))])) as Record<string, CueMatcher>;
const LOW_ENERGY_CUE = cueMatcher(CUES.low_energy_cues);
const ONE_MIN_CUE = cueMatcher(CUES.time_limit_cues['1_min']);
const TWO_MIN_CUE = cueMatcher(CUES.time_limit_cues['2_min']);
const REFUSAL_CUE = cueMatcher(CUES.refusal_cues);
const REFUSAL_MOVEMENT_CUE = cueMatcher(CUES.refusal_cues_movement);
const REFUSAL_CONTACT_CUE = cueMatcher(CUES.refusal_cues_contact);

// Patterns copied from activity_suggestions.dart (c6b9f3b).
const ASK = pattern("suggest (?:me )?(?:an? (?:(?:small|quick|simple) )?(?:activity|step|action)|something|what)|(?:any|another|one more) (?:activity|suggestion)|give me (?:an? )?(?:activity|suggestion)|what (?:can|should) i do|(?:kya|kia) kar(?:un|oon)|(?:koi|aik|ek) (?:activity|suggestion|chhota kaam) (?:batao|suggest)|کوئی (?:سرگرمی|کام) بتائیں|کیا کروں");
const DECLINE = pattern("(?:only|just) (?:want|need) to (?:talk|vent)|(?:only|just) (?:talk|vent|listen)|venting|no (?:advice|suggestions|activities|tasks)|(?:don.t|do not) (?:want|need) (?:any )?(?:advice|suggestions|activities|tasks|to do anything)|(?:bas|sirf) (?:baat|vent|dil halka)|(?:mashwara|suggestion|activity|kuch karna) (?:nahi|nahin) (?:chahiye|hai|chahta|chahti|karna)|بس بات|صرف بات|دل ہلکا کرنا|مشورہ نہیں|کچھ نہیں کرنا");
const NO_CONTACT = pattern("don.t want to (?:talk to anyone|contact anyone|text|message)|no (?:contact|texting|messages)|(?:kisi se baat|message|rabta) (?:nahi|nahin)|کسی سے بات نہیں|پیغام نہیں");
const NO_WALK = pattern("can.t walk|(?:don.t want to|no) (?:walk|exercise|go outside)|(?:walk|chalna|bahar jana) (?:nahi|nahin)|چلنا نہیں|باہر نہیں");
const NO_STUDY = pattern("don.t want to (?:study|revise)|no studying|(?:parhna|padhna) (?:nahi|nahin)|پڑھنا نہیں");
const NO_REST = pattern("don.t want to rest|no breaks|aram nahi|آرام نہیں");
const NO_WRITE = pattern("don.t want to write|no writing|likhna (?:nahi|nahin)|لکھنا نہیں");
const NO_TIME = pattern("no time|zero minutes|waqt nahi|وقت نہیں");
const TIRED = pattern("low energy|(?:really |so |too )tired|exhausted|no energy|don.t have (?:any )?energy|barely any energy|thak (?:gaya|gayi|gai)|thakan|energy (?:nahi|kam)|تھک|تھکا|تھکی|توانائی کم|توانائی نہیں");
const FULL_ENERGY = pattern("i have energy|(?:feel|feeling) energetic|energy (?:hai|theek)|توانائی ہے");
const DESK = pattern("desk|میز|ڈیسک");
const TASK = pattern("get(?:ting)? started|start (?:my |a |the )?(?:task|work|assignment)|procrastinat(?:e|ing|ion)|kaam shuru|کام شروع");
const HELP = pattern("help|how (?:do|can|should) i|madad|kaise|مدد|کیسے");
const TIDY = pattern("organiz(?:e|ing)|organis(?:e|ing)|tidy(?:ing)?|clean(?:ing)?|clear(?:ing)?|saaf|صاف|ترتیب");
const STUDY = pattern("study(?:ing)?|revise|revision|parhai|padhai|پڑھائی");
const LOW_MOOD = pattern("feeling down|low mood|sad|udaas|اداس");
const WANTS_REST = pattern("need|want|chahiye|چاہیے");
const NO_DESK = pattern("don.t want to (?:clean|tidy|organize)|no cleaning|saaf nahi|صاف نہیں");
const NO_TASK = pattern("don.t want to (?:start|work)|kaam nahi karna|کام نہیں کرنا");
const BRIEF = pattern("a minute|a min|aik minute|ایک منٹ");
const EXAM = pattern("exams?|quiz|test|imtihan|imtehan|امتحان|پرچہ");
const STUDY_NEED = pattern("tomorrow|today|upcoming|worried|stressed|anxious|revise|study|notes|behind|kal|aaj|tayyari|tyari|parhai|پریشان|کل|آج|تیاری|نوٹس");
const CONNECTION = pattern("lonely|isolated|miss my|akela|akeli|tanha|تنہا|اکیلا|اکیلی|یاد آتی");
const CONTACT_NEED = pattern("reach out|(?:want|wish|like) to (?:talk|call|text|connect)|(?:don.t|do not) want to call|no calls|call (?:nahi|nahin)|baat karna|message kar|بات کرنا|فون نہیں|رابطہ کرنا");
const STUCK = pattern("stuck|restless|stiff|sitting all day|bechain|saara din beth|بے چین|سارا دن بیٹھ");
const MOVEMENT = pattern("move|stretch|walk|go outside|chalna|bahar|چہل قدمی|باہر|چلنا");
const REST_NEED = pattern("break|rest|sleep|long day|worked all day|aram|aaram|neend|وقفہ|آرام|نیند");
const ROMAN = pattern("kal|aaj|hai|hain|hoon|hun|mujhe|mera|meri|sirf|bas|nahi|nahin|kya|karna|kaise|thak|waqt|chahiye|batao");
const URDU = /[؀-ۿ]/;
const MINUTES = pattern("(\\d+|one|two|three|four|five|ten|fifteen|ek|do|teen|char|paanch|panch|das|ایک|دو|تین|چار|پانچ|دس)\\s*(?:-\\s*)?(?:minutes?|mins?|minute|mint|منٹ)");
const TIME_LIMIT = pattern("only|just|have|under|at most|no more than|less than|up to|within|available|spare|sirf|bas|tak|صرف|بس|تک|کے اندر|دستیاب");
// Web extension (not in mobile): a room word together with a mess word marks the "space" topic.
const ROOM = pattern("room|bedroom|kamra|کمرہ|کمرے");
const MESS = pattern("messy|a mess|untidy|cluttered|ganda|gandaa|bikhra|bikhri|بکھرا|بکھری|گندا");
// B14: a request for professional care never becomes an activity card (the in-chat referral card was removed too).
const CARE_REQUEST = pattern("therapist|psychologist|psychiatrist|counsell?or|counselling|counseling|professional help|ماہر نفسیات|معالج|tharapist|psychologist se");

const WORD_MINUTES: Record<string, number> = { one: 1, ek: 1, 'ایک': 1, two: 2, do: 2, 'دو': 2, three: 3, teen: 3, 'تین': 3, four: 4, char: 4, 'چار': 4, five: 5, paanch: 5, panch: 5, 'پانچ': 5, ten: 10, das: 10, 'دس': 10 };
/** Minutes the user said they have: null = no limit stated; 0 = no time. */
export function timeBudget(text: string): number | null {
  if (NO_TIME.test(text)) return 0;
  if (TIME_LIMIT.test(text)) {
    const amount = MINUTES.exec(text)?.[1];
    if (amount !== undefined) {
      const minutes = /^\d+$/.test(amount) ? Number(amount) : WORD_MINUTES[amount] ?? 15;
      return / less than | under /.test(` ${text} `) ? minutes - 1 : minutes;
    }
    if (BRIEF.test(text)) return 1;
  }
  if (ONE_MIN_CUE.test(text)) return 1;
  if (TWO_MIN_CUE.test(text)) return 2;
  return null;
}

const tired = (text: string) => TIRED.test(text) || LOW_ENERGY_CUE.test(text);
const noWalk = (text: string) => NO_WALK.test(text) || REFUSAL_MOVEMENT_CUE.test(text);
const noContact = (text: string) => NO_CONTACT.test(text) || REFUSAL_CONTACT_CUE.test(text);
const PREFERENCES: Array<(text: string) => boolean> = [noContact, noWalk, t => NO_STUDY.test(t), t => NO_REST.test(t), t => NO_WRITE.test(t), t => NO_DESK.test(t), t => NO_TASK.test(t)];
export const asksForActivity = (text: string) => ASK.test(normalizeText(text));
const declineIn = (text: string) => DECLINE.test(text) || REFUSAL_CUE.test(text);

export type Topic = 'desk' | 'study' | 'task' | 'reach_out' | 'movement' | 'rest' | 'space' | 'express';
/** First topic of one normalized turn; desk is checked first (mobile order), then the catalogue-only topics. */
export function topicOf(text: string): Topic | null {
  if (DESK.test(text)) return 'desk';
  if (EXAM.test(text) || STUDY.test(text) || TOPIC_CUE.study?.test(text)) return 'study';
  if (TASK.test(text)) return 'task';
  if (CONNECTION.test(text) || CONTACT_NEED.test(text) || TOPIC_CUE.reach_out?.test(text)) return 'reach_out';
  if (STUCK.test(text) || MOVEMENT.test(text) || TOPIC_CUE.movement?.test(text)) return 'movement';
  if (REST_NEED.test(text) || TOPIC_CUE.rest?.test(text)) return 'rest';
  if (TOPIC_CUE.space?.test(text) || (ROOM.test(text) && MESS.test(text))) return 'space';
  if (TOPIC_CUE.express?.test(text)) return 'express';
  return null;
}
const followUp = (text: string) => ASK.test(text) || timeBudget(text) !== null || tired(text) || FULL_ENERGY.test(text) || PREFERENCES.some(p => p(text));

/** Up to three recent user turns (newest first) against the nearest relevant topic, as in mobile ActivityContext. */
export class ActivityContext {
  readonly turns: string[];
  constructor(newestFirst: Iterable<string>) { this.turns = Array.from(newestFirst).slice(0, 3).map(normalizeText); }
  get latest() { return this.turns[0] ?? ''; }
  get asked() { return ASK.test(this.latest); }
  private get contextLength() {
    if (!followUp(this.latest) || topicOf(this.latest) !== null) return 1;
    for (let index = 1; index < this.turns.length; index++) {
      const turn = this.turns[index];
      if (topicOf(turn) !== null || declineIn(turn)) return index + 1;
      if (!followUp(turn)) break;
    }
    return 1;
  }
  get relevant() { return this.turns.slice(0, this.contextLength); }
  get topic(): Topic | null { for (const turn of this.relevant) { const topic = topicOf(turn); if (topic) return topic; } return null; }
  get budget(): number | null { for (const turn of this.relevant) { const budget = timeBudget(turn); if (budget !== null) return budget; } return null; }
  private matches(test: (text: string) => boolean) { return this.relevant.some(test); }
  get declines() { return declineIn(this.latest) || (!this.asked && this.matches(declineIn)); }

  select(signals: SuggestionSignals = {}): ActivitySuggestion | null {
    if (this.declines || CARE_REQUEST.test(this.latest)) return null;
    const topic = this.topic, context = this.relevant.join(' '), budget = this.budget;
    const wantsHelp = this.asked || HELP.test(context);
    // A reviewed multi-word cues.json topic cue states the need itself (e.g. "need a break", "sitting all day").
    const cue = !!topic && topic !== 'desk' && !!NEED_CUE[topic]?.test(context);
    const explicitEnergy = this.relevant.find(turn => FULL_ENERGY.test(turn) || tired(turn));
    const lowEnergy = explicitEnergy === undefined ? (signals.checkInEnergy ?? 3) <= 2 : !FULL_ENERGY.test(explicitEnergy);
    const has = (test: (text: string) => boolean) => this.matches(test);
    const noRest = has(t => NO_REST.test(t)), noWrite = has(t => NO_WRITE.test(t));
    const extras = (catalogueTopic: string, skip: string[] = []) => CATALOGUE.filter(item => item.topic === catalogueTopic && !item.subtopic && !skip.includes(item.id)).map(item => item.id);
    let options: string[] = [];
    if (topic === 'desk') {
      if ((wantsHelp || TIDY.test(context)) && !has(t => NO_DESK.test(t))) options = ['space_desk_corner', 'space_desk_one_item'];
    } else if (topic === 'task') {
      if (!has(t => NO_TASK.test(t))) options = ['task_first_step'];
    } else if (topic === 'study') {
      if ((wantsHelp || STUDY_NEED.test(context) || budget !== null || cue) && !has(t => NO_STUDY.test(t))) {
        const exam = has(t => EXAM.test(t));
        const core = exam ? ['study_review_exam_topic', ...(noWrite ? ['study_recall_one_thing'] : ['study_recall_exam_fact'])] : ['study_review_notes', 'study_recall_one_thing'];
        options = [...core, ...extras('study', ['study_review_exam_topic', 'study_recall_exam_fact', 'study_review_notes', 'study_recall_one_thing'])];
      }
    } else if (topic === 'reach_out') {
      if (wantsHelp || CONTACT_NEED.test(context) || cue || ((signals.checkInConnection ?? 3) <= 2 && CONNECTION.test(context))) {
        options = ['reach_short_checkin', ...(noWrite ? [] : ['express_one_line']), ...extras('reach_out', ['reach_short_checkin'])];
      }
    } else if (topic === 'movement') {
      if (wantsHelp || MOVEMENT.test(context) || cue) options = ['move_short_walk', ...(noRest ? [] : ['rest_seated_break', 'rest_eyes_minute']), ...extras('movement', ['move_short_walk'])];
    } else if (topic === 'rest') {
      if (!noRest && (wantsHelp || lowEnergy || WANTS_REST.test(context) || cue)) options = ['rest_seated_break', 'rest_eyes_minute', ...extras('rest', ['rest_seated_break', 'rest_eyes_minute'])];
    } else if (topic === 'space') {
      if (!has(t => NO_DESK.test(t))) options = extras('space');
    } else if (topic === 'express') {
      if (!noWrite) options = ['express_one_line', ...extras('express', ['express_one_line'])];
    } else if (!noRest && wantsHelp && (lowEnergy || ((signals.checkInMood ?? 3) <= 2 && LOW_MOOD.test(context)))) {
      options = ['rest_seated_break', 'rest_eyes_minute'];
    }
    const movementRefused = has(noWalk), contactRefused = has(noContact);
    const fit = options.map(id => BY_ID.get(id)).find((item): item is CatalogueItem => !!item
      && !(lowEnergy && item.energy === 'needs_some_energy')
      && !(movementRefused && item.needs_movement)
      && !(contactRefused && item.needs_other_person)
      && (budget === null || item.duration_min <= budget));
    if (!fit) return null;
    return buildSuggestion(fit, topic ?? fit.topic, this.language(context, signals.uiLanguage));
  }

  /** Urdu script, then Roman Urdu markers or a matched Roman cue, else English; the UI language only when nothing tells. */
  private language(context: string, ui: 'en' | 'ur' = 'en'): SuggestionLanguage {
    const marks = (text: string) => URDU.test(text) || ROMAN.test(text) || cueLanguage(text) === 'roman_ur';
    const text = marks(this.latest) ? this.latest : context;
    if (URDU.test(text)) return 'ur';
    if (ROMAN.test(text) || cueLanguage(text) === 'roman_ur') return 'roman_ur';
    return /[a-z]/.test(text) ? 'en' : ui;
  }
}
function cueLanguage(text: string): SuggestionLanguage | null {
  for (const matcher of Object.values(TOPIC_CUE)) { const language = matcher.language(text); if (language) return language; }
  return null;
}

const LABELS: Record<SuggestionLanguage, (minutes: number) => ActivitySuggestion['labels']> = {
  en: minutes => ({ duration: `${minutes} min`, save: 'Save activity', edit: 'Edit', dismiss: 'Dismiss' }),
  ur: minutes => ({ duration: `${minutes} منٹ`, save: 'محفوظ کریں', edit: 'ترمیم', dismiss: 'ہٹا دیں' }),
  roman_ur: minutes => ({ duration: `${minutes} minute`, save: 'Save karo', edit: 'Badlo', dismiss: 'Hata do' }),
};
function buildSuggestion(item: CatalogueItem, topic: string, language: SuggestionLanguage): ActivitySuggestion {
  return { id: item.id, topic, language, title: item[language].title, step: item[language].step, minutes: item.duration_min, labels: LABELS[language](item.duration_min) };
}

export function selectActivitySuggestion(newestFirst: Iterable<string>, signals: SuggestionSignals = {}): ActivitySuggestion | null {
  return new ActivityContext(newestFirst).select(signals);
}

export const CONTEXT_WINDOW_MS = 30 * 60 * 1000;
/** Newest-first text of the last three completed user turns sent within 30 minutes of the latest one. */
export function recentUserTurns(messages: ReadonlyArray<{ sender: string; content: string; status: string; timestamp: Date | string | number }>): string[] {
  const users = messages.filter(m => m.sender === 'user' && m.status === 'completed' && !!m.content).reverse();
  if (!users.length) return [];
  const latest = new Date(users[0].timestamp).getTime();
  return users.filter(m => latest - new Date(m.timestamp).getTime() <= CONTEXT_WINDOW_MS).slice(0, 3).map(m => m.content);
}
