import 'dart:convert';

import '../chat/conversation_service.dart';
import '../core/key_value_store.dart';

const jigsawSize = 25;
const jigsawMilestones = [5, 10, 15, 20, 25];

enum ActivityKind { task, plan, goTo }

enum ActivityChange { complete, reopen, archive, restore }

class SavedActivity {
  const SavedActivity({
    required this.id,
    required this.title,
    this.kind = ActivityKind.task,
    this.revision = 0,
    this.completed = false,
    this.everCompleted = false,
    this.archived = false,
  });

  factory SavedActivity.fromJson(Map<String, dynamic> json) => SavedActivity(
    id: json['id'] as String,
    title: json['title'] as String,
    kind: ActivityKind.values.byName(json['kind'] as String? ?? 'task'),
    revision: json['revision'] as int,
    completed: json['completed'] as bool,
    everCompleted: json['everCompleted'] as bool,
    archived: json['archived'] as bool,
  );

  final String id;
  final String title;
  final ActivityKind kind;
  final int revision;
  final bool completed;
  final bool everCompleted;
  final bool archived;

  Map<String, Object> toJson() => {
    'id': id,
    'title': title,
    'kind': kind.name,
    'revision': revision,
    'completed': completed,
    'everCompleted': everCompleted,
    'archived': archived,
  };

  SavedActivity apply(ActivityChange change) => SavedActivity(
    id: id,
    title: title,
    kind: kind,
    revision: revision + 1,
    completed: switch (change) {
      ActivityChange.complete => true,
      ActivityChange.reopen => false,
      _ => completed,
    },
    everCompleted: everCompleted || change == ActivityChange.complete,
    archived: switch (change) {
      ActivityChange.archive => true,
      ActivityChange.restore => false,
      _ => archived,
    },
  );
}

class ActivityHistory {
  ActivityHistory({
    Iterable<SavedActivity> activities = const [],
    Map<String, String> receipts = const {},
  }) : activities = List.unmodifiable(activities),
       receipts = Map.unmodifiable(receipts);

  factory ActivityHistory.decode(String value) {
    final json = jsonDecode(value) as Map<String, dynamic>;
    if (json['version'] != 1) {
      throw const FormatException('Activity history version');
    }
    return ActivityHistory(
      activities: (json['activities'] as List).map(
        (row) => SavedActivity.fromJson(row as Map<String, dynamic>),
      ),
      receipts: (json['receipts'] as Map).cast<String, String>(),
    );
  }

  final List<SavedActivity> activities;

  // Each entry is a committed task receipt, keyed by activity ID with its
  // Karachi calendar day. The baseline has no other piece issuers.
  final Map<String, String> receipts;

  int get pieceCount => receipts.length;

  String encode() => jsonEncode({
    'version': 1,
    'activities': activities.map((row) => row.toJson()).toList(),
    'receipts': receipts,
  });
}

// Asia/Karachi uses UTC+05:00 for current activity completions.
String karachiActivityDay(DateTime instant) => instant
    .toUtc()
    .add(const Duration(hours: 5))
    .toIso8601String()
    .split('T')
    .first;

class ActivityInterrupted implements Exception {
  const ActivityInterrupted();
}

class ActivityRepository {
  ActivityRepository({
    required this.box,
    required this.cipher,
    required this.cryptoContext,
  });

  static const boxName = 'koi_activities';
  static const titleLimit = 120;
  static const structuredTextLimit = 2000;
  final KeyValueStore box;
  final MessageCipher cipher;
  final CryptoContextGetter cryptoContext;

  Future<void> _tail = Future.value();

  // Reads wait for Hive's write acknowledgement too. Hive can expose an
  // in-flight value in memory before its write settles.
  Future<T> _serialize<T>(Future<T> Function() operation) {
    final result = _tail.then((_) => operation());
    _tail = result.then<void>((_) {}, onError: (Object _, StackTrace _) {});
    return result;
  }

  Future<ActivityHistory> load(String uid) => _serialize(() async {
    final payload = box.get(uid);
    if (payload == null) return ActivityHistory();
    final key = await cryptoContext(uid);
    return ActivityHistory.decode(await cipher.decrypt(payload, key.secret));
  });

  Future<void> save(
    String uid,
    String input,
    bool Function() allowed, {
    ActivityKind kind = ActivityKind.task,
  }) async {
    final title = input.trim();
    if (title.isEmpty || title.length > structuredTextLimit) {
      throw ArgumentError('Invalid activity title length');
    }
    await _write(
      uid,
      allowed,
      (history) => ActivityHistory(
        activities: [
          SavedActivity(id: uuidV4(), title: title, kind: kind),
          ...history.activities,
        ],
        receipts: history.receipts,
      ),
    );
  }

  Future<bool> change(
    String uid,
    SavedActivity expected,
    ActivityChange action,
    bool Function() allowed, {
    DateTime Function() now = DateTime.now,
  }) async {
    var awarded = false;
    await _write(uid, allowed, (history) {
      final index = history.activities.indexWhere(
        (row) => row.id == expected.id,
      );
      if (index < 0) return null;
      final current = history.activities[index];
      if (current.revision != expected.revision) return null;
      final canChange = switch (action) {
        ActivityChange.complete => !current.archived && !current.completed,
        ActivityChange.reopen => !current.archived && current.completed,
        ActivityChange.archive => !current.archived,
        ActivityChange.restore => current.archived,
      };
      if (!canChange) return null;
      final receipts = {...history.receipts};
      if (action == ActivityChange.complete &&
          !current.everCompleted &&
          receipts.length < jigsawSize &&
          !receipts.containsKey(current.id)) {
        final day = karachiActivityDay(now());
        if (!receipts.containsValue(day)) {
          receipts[current.id] = day;
          awarded = true;
        }
      }
      final rows = [...history.activities];
      rows[index] = current.apply(action);
      return ActivityHistory(activities: rows, receipts: receipts);
    });
    return awarded;
  }

  Future<void> _write(
    String uid,
    bool Function() allowed,
    ActivityHistory? Function(ActivityHistory) update,
  ) => _serialize(() async {
    if (!allowed()) throw const ActivityInterrupted();
    final key = await cryptoContext(uid);
    if (!allowed()) throw const ActivityInterrupted();
    final payload = box.get(uid);
    final previous = payload == null
        ? ActivityHistory()
        : ActivityHistory.decode(await cipher.decrypt(payload, key.secret));
    if (!allowed()) throw const ActivityInterrupted();
    final next = update(previous);
    if (next == null) return;
    final encrypted = await cipher.encrypt(
      next.encode(),
      key.secret,
      key.saltB64,
    );
    // This is the commit point. There is no await between the guard and
    // starting the single Hive write.
    if (!allowed()) throw const ActivityInterrupted();
    await box.put(uid, encrypted);
  });

  // Called only for same-UID linking and serialized with normal operations.
  Future<bool> reencrypt(
    String uid,
    Future<String?> Function(String) plaintextToMove,
    Future<String> Function(String) encrypt,
  ) => _serialize(() async {
    final payload = box.get(uid);
    if (payload == null) return false;
    final plain = await plaintextToMove(payload);
    if (plain == null) return false;
    await box.put(uid, await encrypt(plain));
    return true;
  });
}
