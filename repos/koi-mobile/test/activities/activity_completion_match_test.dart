import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_completion_match.dart';
import 'package:koi_mobile/activities/activity_repository.dart';

void main() {
  const walk = SavedActivity(id: '1', title: 'Short walk');
  const notes = SavedActivity(id: '2', title: 'Review notes');
  const duplicate = SavedActivity(id: '3', title: 'Short walk');
  const completed = SavedActivity(
    id: '4',
    title: 'Short walk',
    completed: true,
  );
  const archived = SavedActivity(id: '5', title: 'Short walk', archived: true);

  test('explicit reports can name an activity in all three language forms', () {
    expect(
      activityCompletionReference('I finished my Short walk.'),
      'my short walk',
    );
    expect(
      activityCompletionReference('Maine short walk complete kar liya'),
      'short walk',
    );
    expect(
      activityCompletionReference('میں نے چہل قدمی مکمل کر لی۔'),
      'چہل قدمی',
    );
    expect(
      activityCompletionReference('میں نے ایک کام مکمل کر لیا۔'),
      'ایک کام',
    );
    expect(activityCompletionReference('I finished it!'), '');
  });

  test('questions, plans and negation are not reports', () {
    for (final message in [
      'Have I finished my short walk?',
      'I will finish my short walk',
      "I didn't finish my short walk.",
      'I did',
      'She finished my short walk.',
      'What if I finished my short walk?',
      'I finished my short walk?',
    ]) {
      expect(activityCompletionReference(message), isNull, reason: message);
    }
  });

  test(
    'only pending matches are offered, preserving ambiguity for the chooser',
    () {
      const rows = [walk, notes, duplicate, completed, archived];
      expect(pendingCompletionMatches('my short walk', rows), [
        walk,
        duplicate,
      ]);
      expect(pendingCompletionMatches('', rows), [walk, notes, duplicate]);
      expect(pendingCompletionMatches('walk', rows), [walk, duplicate]);
      expect(pendingCompletionMatches('different task', rows), isEmpty);
      expect(pendingCompletionMatches('alk', rows), isEmpty);
    },
  );
}
