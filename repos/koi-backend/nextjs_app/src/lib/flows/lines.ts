/**
 * REVIEWED LINES: every fixed sentence KOI says inside a scripted flow lives here and nowhere else.
 * Review rules: plain language; no diagnosis, no promise of outcomes, no clinical claims; KOI is not a therapist;
 * crisis support is always reachable; no rewards or pieces are mentioned (flows are not reward sources).
 * Change a line only here, so the whole script can be reviewed in one file.
 */
export const HELPLINE = { name: 'Humraaz helpline', number: '1166', tel: 'tel:1166' } as const;
export const CARE_DIRECTORY_HREF = '/patient?view=experts#experts';
export const CARE_SIGN_IN_HREF = '/account';

export const LINES = {
  engine: {
    continue: 'Continue',
    offer: (title: string) => `Would you like to try "${title}" together? It is optional and you can stop at any time.`,
    resumed: (title: string) => `Welcome back to "${title}". We will continue where you left off.`,
    paused: (title: string) => `"${title}" is saved on this device. You can continue it later from the exercises row.`,
    cancelled: 'Okay, we have stopped this exercise. Nothing else was changed.',
    crisisStopped: 'I have paused this exercise so we can focus on your safety first. Exercises stay closed until the safety check is finished.',
    chooseOption: 'Please choose one of the options.',
    emptyText: 'Please write a few words first, or choose Cancel to stop.',
    tooLong: (max: number) => `Please keep this under ${max} characters.`,
    scaleRange: (min: number, max: number) => `Please choose a whole number from ${min} to ${max}.`,
    blockedByCrisis: 'Exercises are closed until the safety check in this conversation is finished.',
    busy: 'Another exercise is open. Finish, pause or cancel it first.',
    memoryOnly: 'This exercise cannot be saved on this device right now, so it will be lost if you reload the page.',
  },

  // B14: the in-chat therapist referral flow was removed; only the crisis-dialog links remain.
  referral: {
    directoryLink: 'Open the care directory',
    signInLink: 'Care sign-in (separate account)',
    helplineLink: `Call ${HELPLINE.number}`,
    crisisModal: 'You can also talk to a psychologist. Care sign-in is a separate account from this KOI chat.',
  },

  cbt: {
    title: 'Thought record',
    offer: 'Would you like to look at that thought more closely with a short thought record? It takes a few minutes.',
    situation: 'What was the situation? Where were you and what was happening?',
    thought: 'What thought went through your mind?',
    emotion: 'What emotion did you feel? For example sad, anxious, angry or ashamed.',
    intensity: 'How strong was that emotion, from 0 to 100?',
    evidenceFor: 'What makes the thought feel true? Write the facts that support it.',
    evidenceAgainst: 'What does not fit the thought? Write any facts that go against it.',
    balanced: 'Looking at both sides, what is a more balanced way to see it?',
    rerate: (emotion: string) => `Now, how strong is the feeling of "${emotion}", from 0 to 100?`,
    complete: (before: number, after: number) => `You rated it ${before} before and ${after} now. A thought record does not have to change the feeling to be useful; it gives you another way to look at it.`,
  },

  outreach: {
    title: 'Checking in',
    day2: 'It has been a couple of days. How are you doing today?',
    day5: 'It has been a few days since we last talked. I am here whenever you want to chat or do a short check-in.',
    day10: 'It has been a while. No pressure at all; if you would like to talk, I am here.',
    optTalk: 'I would like to talk',
    optCheckIn: 'Do a check-in',
    optLater: 'Not now',
    talk: 'I am glad you are here. Type whatever is on your mind below.',
    checkIn: 'You can do a short check-in on the Progress page.',
    checkInLink: 'Open Progress',
    later: 'Okay. I will be here.',
  },
} as const;
