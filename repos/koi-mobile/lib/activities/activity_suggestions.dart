enum SuggestionLanguage { english, urdu, romanUrdu }

typedef _Translation = (String title, String step);

enum _Activity {
  desk(
    2,
    (
      'Clear one corner of your desk',
      'Choose one corner and put away what is on it.',
    ),
    (
      'میز کا ایک کونا صاف کریں',
      'میز کا ایک کونا چنیں اور اس پر رکھی چیزیں ہٹا دیں۔',
    ),
    (
      'Desk ka ek kona saaf karo',
      'Ek kona chuno aur us par rakhi cheezein hata do.',
    ),
  ),
  deskItem(
    1,
    (
      'Put away one item from your desk',
      'Pick up one item and put it where it belongs.',
    ),
    ('میز سے ایک چیز ہٹائیں', 'میز سے ایک چیز اٹھا کر اس کی جگہ پر رکھ دیں۔'),
    ('Desk se ek cheez hatao', 'Ek cheez uthao aur uski jagah par rakh do.'),
  ),
  firstStep(
    1,
    (
      'Choose one step to get started',
      'Name the first thing you can do and spend one minute on it.',
    ),
    (
      'شروع کرنے کے لیے ایک قدم چنیں',
      'پہلا چھوٹا کام چنیں اور اس پر ایک منٹ لگائیں۔',
    ),
    (
      'Shuru karne ke liye ek qadam chuno',
      'Pehla chhota kaam chuno aur us par ek minute lagao.',
    ),
  ),
  studyNotes(
    5,
    (
      'Review one study topic',
      'Pick one topic and read its notes for five minutes.',
    ),
    (
      'پڑھائی کا ایک موضوع دہرائیں',
      'ایک موضوع چنیں اور پانچ منٹ اس کے نوٹس پڑھیں۔',
    ),
    (
      'Parhai ka ek topic dekho',
      'Ek topic chuno aur 5 minute uske notes dekho.',
    ),
  ),
  studyRecall(
    1,
    (
      'Recall one thing you studied',
      'Think of one topic and say one thing you remember about it.',
    ),
    (
      'پڑھی ہوئی ایک بات یاد کریں',
      'ایک موضوع سوچیں اور اس کی ایک بات دہرائیں۔',
    ),
    ('Parhai ki ek baat yaad karo', 'Ek topic socho aur uski ek baat dohrao.'),
  ),
  quickRest(
    1,
    (
      'Rest your eyes for a minute',
      'Sit comfortably and look away from the screen for one minute.',
    ),
    (
      'آنکھوں کو ایک منٹ آرام دیں',
      'آرام سے بیٹھیں اور ایک منٹ اسکرین سے نظریں ہٹا لیں۔',
    ),
    (
      'Aankhon ko ek minute aaram do',
      'Araam se baitho aur ek minute screen se nazar hata lo.',
    ),
  ),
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
  ActivitySuggestion._(_Activity activity, this.language, this.topic)
    : minutes = activity.minutes,
      _words = switch (language) {
        SuggestionLanguage.english => activity.english,
        SuggestionLanguage.urdu => activity.urdu,
        SuggestionLanguage.romanUrdu => activity.romanUrdu,
      };

  final SuggestionLanguage language;
  final String topic;
  final int minutes;
  final _Translation _words;
  String get title => _words.$1;
  String get step => _words.$2;

  (String, String, String, String) get labels => switch (language) {
    SuggestionLanguage.english => (
      '$minutes min',
      'Save activity',
      'Edit',
      'Dismiss',
    ),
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
final _desk = _pattern(r'(?:desk|میز|ڈیسک)');
final _task = _pattern(
  r'(?:get(?:ting)? started|start (?:my |a |the )?(?:task|work|assignment)|procrastinat(?:e|ing|ion)|kaam shuru|کام شروع)',
);
final _help = _pattern(
  r'(?:help|how (?:do|can|should) i|madad|kaise|مدد|کیسے)',
);
final _tidy = _pattern(
  r'(?:organiz(?:e|ing)|organis(?:e|ing)|tidy(?:ing)?|clean(?:ing)?|clear(?:ing)?|saaf|صاف|ترتیب)',
);
final _study = _pattern(
  r'(?:study(?:ing)?|revise|revision|parhai|padhai|پڑھائی)',
);
final _lowMood = _pattern(r'(?:feeling down|low mood|sad|udaas|اداس)');
final _wantsRest = _pattern(r'(?:need|want|chahiye|چاہیے)');
final _noDesk = _pattern(
  r"(?:don.t want to (?:clean|tidy|organize)|no cleaning|saaf nahi|صاف نہیں)",
);
final _noTask = _pattern(
  r"(?:don.t want to (?:start|work)|kaam nahi karna|کام نہیں کرنا)",
);
final _brief = _pattern(r'(?:a minute|a min|aik minute|ایک منٹ)');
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
  if (amount == null) return _brief.hasMatch(text) ? 1 : null;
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

/// Resolves up to three recent user turns against the nearest relevant topic.
class ActivityContext {
  ActivityContext(Iterable<String> newestFirst)
    : _turns = newestFirst.take(3).map(_normalize).toList();

  final List<String> _turns;
  String get latest => _turns.firstOrNull ?? '';
  bool get asked => _ask.hasMatch(latest);

  static String? _topic(String text) {
    if (_desk.hasMatch(text)) return 'desk';
    if (_exam.hasMatch(text) || _study.hasMatch(text)) return 'study';
    if (_task.hasMatch(text)) return 'task';
    if (_connection.hasMatch(text) || _contactNeed.hasMatch(text)) {
      return 'connection';
    }
    if (_stuck.hasMatch(text) || _movement.hasMatch(text)) return 'movement';
    if (_restNeed.hasMatch(text)) return 'rest';
    return null;
  }

  static final _preferences = [
    _noContact,
    _noWalk,
    _noStudy,
    _noRest,
    _noWrite,
    _noDesk,
    _noTask,
  ];

  static bool _followUp(String text) =>
      _ask.hasMatch(text) ||
      _budget(text) != null ||
      _tired.hasMatch(text) ||
      _fullEnergy.hasMatch(text) ||
      _preferences.any((p) => p.hasMatch(text));

  int get _contextLength {
    if (!_followUp(latest) || _topic(latest) != null) return 1;
    for (var index = 1; index < _turns.length; index++) {
      final turn = _turns[index];
      if (_topic(turn) != null || _decline.hasMatch(turn)) return index + 1;
      if (!_followUp(turn)) break;
    }
    return 1;
  }

  Iterable<String> get _relevant => _turns.take(_contextLength);
  String? get topic => _relevant.map(_topic).whereType<String>().firstOrNull;
  int? get budget => _relevant.map(_budget).whereType<int>().firstOrNull;
  bool _matches(RegExp pattern) => _relevant.any(pattern.hasMatch);
  bool get declines =>
      _decline.hasMatch(latest) || (!asked && _matches(_decline));

  /// Stream actions have no duration or preference metadata.
  bool get hasConstraints =>
      budget != null || _matches(_tired) || _preferences.any(_matches);

  bool allowsStructuredStep(String text, ActivitySuggestion? local) {
    if (declines || text.isEmpty) return false;
    final normalized = _normalize(text);
    if (local != null && normalized == _normalize(local.title)) return true;
    return !hasConstraints && (topic == null || _topic(normalized) == topic);
  }

  ActivitySuggestion? select({
    int? checkInEnergy,
    int? checkInMood,
    int? checkInConnection,
  }) {
    if (declines) return null;
    final topic = this.topic;
    final context = _relevant.join(' ');
    final wantsHelp = asked || _help.hasMatch(context);
    final budget = this.budget;
    final explicitEnergy = _relevant
        .where((turn) => _fullEnergy.hasMatch(turn) || _tired.hasMatch(turn))
        .firstOrNull;
    final lowEnergy = explicitEnergy == null
        ? (checkInEnergy ?? 3) <= 2
        : !_fullEnergy.hasMatch(explicitEnergy);

    final options = <_Activity>[
      if (topic == 'desk' &&
          (wantsHelp || _tidy.hasMatch(context)) &&
          !_matches(_noDesk)) ...[
        if (!lowEnergy) _Activity.desk,
        _Activity.deskItem,
      ] else if (topic == 'task' && !_matches(_noTask))
        _Activity.firstStep
      else if (topic == 'study' &&
          (wantsHelp || _studyNeed.hasMatch(context) || budget != null) &&
          !_matches(_noStudy)) ...[
        if (!lowEnergy)
          _matches(_exam) ? _Activity.review : _Activity.studyNotes,
        if (_matches(_exam) && !_matches(_noWrite)) _Activity.recall,
        if (!_matches(_exam) || _matches(_noWrite)) _Activity.studyRecall,
      ] else if (topic == 'connection' &&
          (wantsHelp ||
              _contactNeed.hasMatch(context) ||
              ((checkInConnection ?? 3) <= 2 &&
                  _connection.hasMatch(context)))) ...[
        if (!_matches(_noContact)) _Activity.text,
        if (!_matches(_noWrite)) _Activity.write,
      ] else if (topic == 'movement' &&
          (wantsHelp || _movement.hasMatch(context))) ...[
        if (!lowEnergy && !_matches(_noWalk)) _Activity.walk,
        if (!_matches(_noRest)) ...[_Activity.rest, _Activity.quickRest],
      ] else if (!_matches(_noRest) &&
          (topic == 'rest' &&
                  (wantsHelp || lowEnergy || _wantsRest.hasMatch(context)) ||
              topic == null &&
                  wantsHelp &&
                  (lowEnergy ||
                      ((checkInMood ?? 3) <= 2 &&
                          _lowMood.hasMatch(context))))) ...[
        _Activity.rest,
        _Activity.quickRest,
      ],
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
    return ActivitySuggestion._(fit, language, topic ?? fit.name);
  }
}

ActivitySuggestion? selectActivitySuggestion(
  Iterable<String> newestFirst, {
  int? checkInEnergy,
  int? checkInMood,
  int? checkInConnection,
}) => ActivityContext(newestFirst).select(
  checkInEnergy: checkInEnergy,
  checkInMood: checkInMood,
  checkInConnection: checkInConnection,
);
