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

  referral: {
    title: 'Talk to a therapist',
    offer: 'Some of your recent check-ins were low. Talking to a trained professional can help. Would you like to see how to reach one?',
    intro: 'KOI is a companion, not a therapist. A psychologist can offer support that KOI cannot. What would help most right now?',
    optDirectory: 'Find a psychologist',
    optHelpline: 'Call a helpline now',
    optLater: 'Not now',
    directory: 'The care directory lists psychologists you can apply to. Care sign-in is a separate account from this KOI chat: your KOI conversations are not shared with a psychologist unless you choose to share something yourself.',
    directoryLink: 'Open the care directory',
    signInLink: 'Care sign-in (separate account)',
    helpline: `If you feel unsafe or need to talk to someone now, you can call the ${HELPLINE.name} on ${HELPLINE.number}.`,
    helplineLink: `Call ${HELPLINE.number}`,
    later: 'That is okay. You can find "Talk to a therapist" in the exercises row whenever you want it.',
    done: 'Thank you for looking at this with me. Reaching out is a strong step.',
    crisisModal: 'You can also talk to a psychologist. Care sign-in is a separate account from this KOI chat.',
  },

  ladder: {
    title: 'Social ladder',
    offer: 'It sounds like some social situations feel hard. Would you like to build a step-by-step ladder, from easiest to hardest?',
    intro: 'A social ladder is a list of 10 small social steps, from the easiest to the hardest. You try them one at a time, at your own pace. Shall we build yours?',
    optBuild: 'Build my ladder',
    optLater: 'Not now',
    askStep: (n: number) => n === 1
      ? 'Step 1: what is a social step that feels only a little uncomfortable? For example, saying hello to a shopkeeper.'
      : n === 10 ? 'Step 10: what is the hardest step on your ladder?' : `Step ${n}: what comes next, a little harder than step ${n - 1}?`,
    built: (steps: string[]) => `Here is your ladder:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\nWe will start with step 1 whenever you are ready.`,
    current: (n: number, total: number, step: string) => `Step ${n} of ${total}: "${step}". What would you like to do?`,
    optTry: 'I will try this step',
    optSplit: 'This step is too big, split it',
    before: 'Before you try it: how distressed do you feel thinking about it, from 0 (none) to 100 (the most)?',
    go: 'Take your time. Come back here when you have tried the step, even if it did not go to plan. You can use "Save and stop" below and continue later.',
    optDone: 'I tried it',
    after: 'How distressed did you feel while doing it, from 0 to 100?',
    afterNote: (before: number, after: number) => after < before
      ? `Your distress went from ${before} to ${after}. Noticing that change is worth doing.`
      : `Your distress went from ${before} to ${after}. That is common at first; repeating a step often makes it easier.`,
    optNext: 'Move to the next step',
    optRepeat: 'Repeat this step another time',
    splitFirst: 'Let us make it smaller. What is an easier first part of this step?',
    splitSecond: 'And what is the second part?',
    splitDone: 'Done. The step is now two smaller steps on your ladder.',
    complete: 'You have worked through every step on your ladder. That took courage. You can build a new ladder whenever you like.',
    later: 'That is okay. You can build a ladder from the exercises row any time.',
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
