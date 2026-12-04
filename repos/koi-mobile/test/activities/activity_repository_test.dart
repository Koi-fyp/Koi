import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';
import 'package:koi_mobile/activities/activity_repository.dart';
import 'package:koi_mobile/core/crypto_context.dart';
import 'package:koi_mobile/core/key_value_store.dart';

import '../support/mob1_fakes.dart';

bool allowed() => true;

class _FailingBox extends MemoryKeyValueStore {
  bool fail = false;

  @override
  Future<void> put(String key, String value) async {
    if (fail) throw StateError('Storage unavailable');
    await super.put(key, value);
  }
}

void main() {
  const uid = 'owner';
  late _FailingBox box;
  late ActivityRepository repository;
  late bool hasKey;
  late Completer<void>? keyGate;

  ActivityRepository open(KeyValueStore store) => ActivityRepository(
    box: store,
    cipher: SecretCipher(),
    cryptoContext: (uid) async {
      await keyGate?.future;
      if (!hasKey) throw StateError('Key unavailable');
      return CryptoContext(secret: uid, saltB64: 'salt');
    },
  );

  setUp(() {
    box = _FailingBox();
    hasKey = true;
    keyGate = null;
    repository = open(box);
  });

  Future<SavedActivity> save(String title) async {
    await repository.save(uid, title, allowed);
    return (await repository.load(uid)).activities.first;
  }

  Future<bool> change(
    SavedActivity activity,
    ActivityChange action, [
    DateTime? when,
  ]) => repository.change(
    uid,
    activity,
    action,
    allowed,
    now: () => when ?? DateTime.utc(2026, 12, 4),
  );

  Future<SavedActivity> reload(SavedActivity activity) async =>
      (await repository.load(uid)).activities
          .singleWhere((row) => row.id == activity.id);

  test('Karachi midnight, concurrent completions and permanently capped first completion', () async {
    final before = DateTime.utc(2026, 12, 4, 18, 59, 59, 999);
    final after = DateTime.utc(2026, 12, 4, 19);
    expect(karachiActivityDay(before), '2026-12-04');
    expect(karachiActivityDay(after), '2026-12-05');

    final first = await save('Walk');
    final second = await save('Stretch');
    final third = await save('Water plants');
    expect((await repository.load(uid)).pieceCount, 0);
    expect(
      await Future.wait([
        change(first, ActivityChange.complete, before),
        change(first, ActivityChange.complete, before),
        change(second, ActivityChange.complete, before),
      ]),
      [true, false, false],
    );
    expect((await reload(second)).completed, isTrue);
    expect(await change(await reload(second), ActivityChange.reopen), isFalse);
    expect(
      await change(await reload(second), ActivityChange.complete, after),
      isFalse,
    );
    expect(await change(third, ActivityChange.complete, after), isTrue);

    await change(await reload(first), ActivityChange.reopen);
    expect(
      await change(
        await reload(first),
        ActivityChange.complete,
        after.add(const Duration(days: 1)),
      ),
      isFalse,
    );
    await change(await reload(first), ActivityChange.archive);
    expect((await reload(first)).archived, isTrue);
    await change(await reload(first), ActivityChange.restore);
    expect((await reload(first)).completed, isTrue);
    expect((await repository.load(uid)).receipts, {
      first.id: '2026-12-04',
      third.id: '2026-12-05',
    });
  });

  test('board caps at 25 and further activities still complete', () async {
    for (var index = 0; index < 26; index++) {
      final row = await save('Activity $index');
      final date = DateTime.utc(2026, 12, 1 + index);
      expect(await change(row, ActivityChange.complete, date), index < 25);
      expect((await reload(row)).completed, isTrue);
    }
    expect((await repository.load(uid)).pieceCount, 25);
  });

  test(
    'Hive restart retains ciphertext history and receipts, with UID isolation',
    () async {
      final directory = await Directory.systemTemp.createTemp(
        'koi-activity-test-',
      );
      addTearDown(() async {
        await Hive.close();
        await directory.delete(recursive: true);
      });
      Hive.init(directory.path);
      final hive = await HiveKeyValueStore.open(ActivityRepository.boxName);
      repository = open(hive);
      final row = await save('Private walk');
      await change(row, ActivityChange.complete);
      expect(hive.get(uid), isNot(contains(row.title)));
      await Hive.close();
      repository = open(
        await HiveKeyValueStore.open(ActivityRepository.boxName),
      );
      expect((await repository.load(uid)).pieceCount, 1);
      expect((await reload(row)).title, row.title);
      expect((await reload(row)).completed, isTrue);
      expect((await repository.load('other')).activities, isEmpty);
      expect((await repository.load('other')).pieceCount, 0);
    },
  );

  test(
    'storage failure and missing key preserve the old row for retry',
    () async {
      final row = await save('Walk');
      final previous = box.get(uid);
      box.fail = true;
      await expectLater(change(row, ActivityChange.complete), throwsStateError);
      expect(box.get(uid), previous);
      box.fail = false;
      hasKey = false;
      await expectLater(repository.load(uid), throwsStateError);
      await expectLater(change(row, ActivityChange.complete), throwsStateError);
      expect(box.get(uid), previous);
      hasKey = true;
      expect(await change(row, ActivityChange.complete), isTrue);
    },
  );

  test(
    'interrupted write cannot commit after an asynchronous key lookup',
    () async {
      final row = await save('Walk');
      final previous = box.get(uid);
      keyGate = Completer<void>();
      var active = true;
      final completing = repository.change(
        uid,
        row,
        ActivityChange.complete,
        () => active,
      );
      await Future<void>.delayed(Duration.zero);
      active = false;
      keyGate!.complete();
      await expectLater(completing, throwsA(isA<ActivityInterrupted>()));
      expect(box.get(uid), previous);
      expect((await repository.load(uid)).pieceCount, 0);
    },
  );
}
