enum SuggestionLanguage { english, urdu, romanUrdu }

typedef _Translation = (String title, String step);

enum _Activity {
  review(
    5,
    (
      'Review one exam topic',
      'Pick one topic and read its notes for five minutes.',
    ),
    (
      'امتحان کا ایک موضوع دہرائیں',
      'ایک موضوع چنیں اور پانچ منٹ اس کے نوٹس پڑھیں۔',
    ),
    ('Exam ka ek topic dekho', 'Ek topic chuno aur 5 minute uske notes dekho.'),
  ),
  recall(
    1,
    (
      'Recall one exam fact',
      'Pick one topic and write down one thing you remember.',
    ),
    ('امتحان کا ایک نکتہ یاد کریں', 'ایک موضوع چنیں اور اس کا ایک نکتہ لکھیں۔'),
    ('Exam ka ek point yaad karo', 'Ek topic chuno aur uska ek point likho.'),
  ),
  rest(
    2,
    ('Take a seated break', 'Sit back and rest your eyes for two minutes.'),
    ('بیٹھ کر تھوڑا آرام کریں', 'ٹیک لگا کر دو منٹ آنکھوں کو آرام دیں۔'),
    (
      'Baith kar thora aaram karo',
      'Tek laga kar do minute aankhon ko aaram do.',
    ),
  ),
  walk(
    5,
    (
      'Take a short walk',
      'Walk gently for five minutes somewhere comfortable.',
    ),
    ('تھوڑی دیر چہل قدمی کریں', 'کسی آرام دہ جگہ پر پانچ منٹ آہستہ چلیں۔'),
    (
      'Thori dair walk karo',
      'Kisi araam deh jagah par 5 minute aahista chalo.',
    ),
  ),
  text(
    2,
    ('Send a short check-in', 'Text someone you trust a simple hello.'),
    ('ایک مختصر پیغام بھیجیں', 'کسی قابلِ اعتماد شخص کو سلام کا پیغام بھیجیں۔'),
    (
      'Ek chhota message bhejo',
      'Kisi bharosemand shakhs ko salam ka message bhejo.',
    ),
  ),
  write(
    2,
    (
      'Write one line for yourself',
      'Write one sentence about what you wish someone understood.',
    ),
    (
      'اپنے لیے ایک سطر لکھیں',
      'ایک جملہ لکھیں کہ آپ کیا چاہتے ہیں کوئی سمجھے۔',
    ),
    (
      'Apne liye ek line likho',
      'Ek jumla likho ke tum kya chahte ho koi samjhe.',
    ),
  );

  const _Activity(this.minutes, this.english, this.urdu, this.romanUrdu);
  final int minutes;
  final _Translation english, urdu, romanUrdu;
}

class ActivitySuggestion {
  ActivitySuggestion._(_Activity activity, this.language)
    : minutes = activity.minutes,
      _words = switch (language) {
        SuggestionLanguage.english => activity.english,
        SuggestionLanguage.urdu => activity.urdu,
        SuggestionLanguage.romanUrdu => activity.romanUrdu,
      };

  final SuggestionLanguage language;
  final int minutes;
  final _Translation _words;
  String get title => _words.$1;
  String get step => _words.$2;

  (String, String, String, String) get labels => switch (language) {
    SuggestionLanguage.english => ('$minutes min', 'Save', 'Edit', 'Dismiss'),
    SuggestionLanguage.urdu => (
      '$minutes منٹ',
      'محفوظ کریں',
      'ترمیم',
      'ہٹا دیں',
    ),
    SuggestionLanguage.romanUrdu => (
      '$minutes minute',
      'Save karo',
      'Badlo',
      'Hata do',
    ),
  };
}

final _ask = _pattern(
  r'(?:suggest (?:me )?(?:an? (?:(?:small|quick|simple) )?(?:activity|step|action)|something|what)|(?:any|another|one more) (?:activity|suggestion)|give me (?:an? )?(?:activity|suggestion)|what (?:can|should) i do|(?:kya|kia) kar(?:un|oon)|(?:koi|aik|ek) (?:activity|suggestion|chhota kaam) (?:batao|suggest)|کوئی (?:سرگرمی|کام) بتائیں|کیا کروں)',
);
final _decline = _pattern(
  r'(?:(?:only|just) (?:want|need) to (?:talk|vent)|(?:only|just) (?:talk|vent|listen)|venting|no (?:advice|suggestions|activities|tasks)|(?:don.t|do not) (?:want|need) (?:any )?(?:advice|suggestions|activities|tasks|to do anything)|(?:bas|sirf) (?:baat|vent|dil halka)|(?:mashwara|suggestion|activity|kuch karna) (?:nahi|nahin) (?:chahiye|hai|chahta|chahti|karna)|بس بات|صرف بات|دل ہلکا کرنا|مشورہ نہیں|کچھ نہیں کرنا)',
);
final _noContact = _pattern(
  r'(?:don.t want to (?:talk to anyone|contact anyone|text|message)|no (?:contact|texting|messages)|(?:kisi se baat|message|rabta) (?:nahi|nahin)|کسی سے بات نہیں|پیغام نہیں)',
);
final _noWalk = _pattern(
  r'(?:can.t walk|(?:don.t want to|no) (?:walk|exercise|go outside)|(?:walk|chalna|bahar jana) (?:nahi|nahin)|چلنا نہیں|باہر نہیں)',
);
final _noStudy = _pattern(
  r'(?:don.t want to (?:study|revise)|no studying|(?:parhna|padhna) (?:nahi|nahin)|پڑھنا نہیں)',
);
final _noRest = _pattern(
  r'(?:don.t want to rest|no breaks|aram nahi|آرام نہیں)',
);
final _noWrite = _pattern(
  r'(?:don.t want to write|no writing|likhna (?:nahi|nahin)|لکھنا نہیں)',
);
final _noTime = _pattern(r'(?:no time|zero minutes|waqt nahi|وقت نہیں)');
final _tired = _pattern(
  r'(?:low energy|(?:really |so |too )tired|exhausted|no energy|don.t have (?:any )?energy|barely any energy|thak (?:gaya|gayi|gai)|thakan|energy (?:nahi|kam)|تھک|تھکا|تھکی|توانائی کم|توانائی نہیں)',
);
final _fullEnergy = _pattern(
  r'(?:i have energy|(?:feel|feeling) energetic|energy (?:hai|theek)|توانائی ہے)',
);
final _exam = _pattern(r'(?:exams?|quiz|test|imtihan|imtehan|امتحان|پرچہ)');
final _studyNeed = _pattern(
  r'(?:tomorrow|today|upcoming|worried|stressed|anxious|revise|study|notes|behind|kal|aaj|tayyari|tyari|parhai|پریشان|کل|آج|تیاری|نوٹس)',
);
final _connection = _pattern(
  r'(?:lonely|isolated|miss my|akela|akeli|tanha|تنہا|اکیلا|اکیلی|یاد آتی)',
);
final _contactNeed = _pattern(
  r'(?:reach out|(?:want|wish|like) to (?:talk|call|text|connect)|(?:don.t|do not) want to call|no calls|call (?:nahi|nahin)|baat karna|message kar|بات کرنا|فون نہیں|رابطہ کرنا)',
);
final _stuck = _pattern(
  r'(?:stuck|restless|stiff|sitting all day|bechain|saara din beth|بے چین|سارا دن بیٹھ)',
);
final _movement = _pattern(
  r'(?:move|stretch|walk|go outside|chalna|bahar|چہل قدمی|باہر|چلنا)',
);
final _restNeed = _pattern(
  r'(?:break|rest|sleep|long day|worked all day|aram|aaram|neend|وقفہ|آرام|نیند)',
);
final _roman = _pattern(
  r'(?:kal|aaj|hai|hain|hoon|hun|mujhe|mera|meri|sirf|bas|nahi|nahin|kya|karna|kaise|thak|waqt|chahiye|batao)',
);
final _urdu = RegExp(r'[\u0600-\u06ff]');
final _minutes = _pattern(
  r'(\d+|one|two|three|four|five|ten|fifteen|ek|do|teen|char|paanch|panch|das|ایک|دو|تین|چار|پانچ|دس)\s*(?:-\s*)?(?:minutes?|mins?|minute|mint|منٹ)',
);
final _timeLimit = _pattern(
  r'(?:only|just|have|under|at most|no more than|less than|up to|within|available|spare|sirf|bas|tak|صرف|بس|تک|کے اندر|دستیاب)',
);

RegExp _pattern(String pattern) => RegExp(
  r'(?<![\p{L}\p{N}])(?:' + pattern + r')(?![\p{L}\p{N}])',
  unicode: true,
);

String _normalize(String text) => text
    .toLowerCase()
    .replaceAll(RegExp(r'[\u064b-\u065f\u0670]'), '')
    .replaceAllMapped(RegExp(r'[۰-۹٠-٩]'), (m) {
      final code = m[0]!.codeUnitAt(0);
      return (code - (code >= 0x6f0 ? 0x6f0 : 0x660)).toString();
    })
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

bool asksForActivity(String text) => _ask.hasMatch(_normalize(text));

int? _budget(String text) {
  if (_noTime.hasMatch(text)) return 0;
  if (!_timeLimit.hasMatch(text)) return null;
  final amount = _minutes.firstMatch(text)?[1];
  if (amount == null) return null;
  final minutes =
      int.tryParse(amount) ??
      switch (amount) {
        'one' || 'ek' || 'ایک' => 1,
        'two' || 'do' || 'دو' => 2,
        'three' || 'teen' || 'تین' => 3,
        'four' || 'char' || 'چار' => 4,
        'five' || 'paanch' || 'panch' || 'پانچ' => 5,
        'ten' || 'das' || 'دس' => 10,
        _ => 15,
      };
  return text.contains('less than') || text.contains('under')
      ? minutes - 1
      : minutes;
}

/// Takes up to three user turns, newest first. A prior topic may supply
/// context when the latest turn supplies a request or a constraint.
ActivitySuggestion? selectActivitySuggestion(
  Iterable<String> newestFirst, {
  int? checkInEnergy,
}) {
  final turns = newestFirst.take(3).map(_normalize).toList();
  if (turns.isEmpty) return null;
  final latest = turns.first;
  final asked = _ask.hasMatch(latest);
  if (_decline.hasMatch(latest) ||
      (!asked && turns.skip(1).any(_decline.hasMatch))) {
    return null;
  }

  final budget = turns.map(_budget).whereType<int>().firstOrNull;
  final lowEnergy =
      !_fullEnergy.hasMatch(latest) &&
      (turns.any(_tired.hasMatch) || (checkInEnergy ?? 3) <= 2);
  final followsUp =
      asked ||
      _budget(latest) != null ||
      _tired.hasMatch(latest) ||
      _noContact.hasMatch(latest) ||
      _contactNeed.hasMatch(latest) ||
      _noWalk.hasMatch(latest);
  // An explicit new topic takes precedence over a previous one.
  final hasTopic = [
    _exam,
    _connection,
    _stuck,
    _restNeed,
    _movement,
  ].any((p) => p.hasMatch(latest));
  final context = !hasTopic && followsUp ? turns.join(' ') : latest;
  bool refuses(RegExp pattern) => turns.any(pattern.hasMatch);

  final options = <_Activity>[
    if (_exam.hasMatch(context) &&
        (asked || _studyNeed.hasMatch(context) || budget != null) &&
        !refuses(_noStudy)) ...[
      if (!lowEnergy) _Activity.review,
      _Activity.recall,
    ] else if (_connection.hasMatch(context) &&
        (asked || _contactNeed.hasMatch(context))) ...[
      if (!refuses(_noContact)) _Activity.text,
      if (!refuses(_noWrite)) _Activity.write,
    ] else if (_stuck.hasMatch(context) &&
        (asked || _movement.hasMatch(context))) ...[
      if (!lowEnergy && !refuses(_noWalk)) _Activity.walk,
      if (!refuses(_noRest)) _Activity.rest,
    ] else if (lowEnergy &&
        (asked || _restNeed.hasMatch(context)) &&
        !refuses(_noRest))
      _Activity.rest,
  ];
  final fit = options
      .where((activity) => budget == null || activity.minutes <= budget)
      .firstOrNull;
  if (fit == null) return null;
  final languageText = _urdu.hasMatch(latest) || _roman.hasMatch(latest)
      ? latest
      : context;
  final language = _urdu.hasMatch(languageText)
      ? SuggestionLanguage.urdu
      : _roman.hasMatch(languageText)
      ? SuggestionLanguage.romanUrdu
      : SuggestionLanguage.english;
  return ActivitySuggestion._(fit, language);
}
