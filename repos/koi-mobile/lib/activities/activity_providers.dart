import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/providers.dart';
import '../core/key_value_store.dart';
import 'activity_repository.dart';

final activityBoxProvider = Provider<KeyValueStore>(
  (ref) => MemoryKeyValueStore(),
);

final activityRepositoryProvider = Provider<ActivityRepository>(
  (ref) => ActivityRepository(
    box: ref.watch(activityBoxProvider),
    cipher: ref.read(messageCipherProvider),
    cryptoContext: ref.read(cryptoContextGetterProvider),
  ),
);

final activityOwnerProvider = Provider(
  (ref) => ref.watch(
    authServiceProvider.select((auth) => (auth.user?.uid, auth.isLinked)),
  ),
);

final activityHistoryProvider = FutureProvider.autoDispose<ActivityHistory?>((
  ref,
) {
  final (uid, _) = ref.watch(activityOwnerProvider);
  return uid == null ? null : ref.read(activityRepositoryProvider).load(uid);
});
