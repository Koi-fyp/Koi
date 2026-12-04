import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_repository.dart';
import 'package:koi_mobile/activities/structured_activity_suggestion.dart';
import 'package:koi_mobile/safety/safety_contract.dart';

void main() {
  test('parses web action names and text aliases', () {
    for (final (action, kind, key) in [
      ('save_task', ActivityKind.task, 'text'),
      ('save_task', ActivityKind.task, 'task'),
      ('start_plan', ActivityKind.plan, 'title'),
      ('save_go_to', ActivityKind.goTo, 'go_to'),
      ('save_task', ActivityKind.task, 'activity'),
    ]) {
      final parsed = StructuredActivitySuggestion.fromAction(
        UiAction(action, {key: '  Review notes  '}),
      );
      expect(parsed?.kind, kind);
      expect(parsed?.text, 'Review notes');
    }
    expect(
      StructuredActivitySuggestion.fromAction(const UiAction('start_plan'))
          ?.text,
      '',
    );
  });

  test('rejects unrelated actions and invalid or oversized fields', () {
    for (final action in [
      const UiAction('start_grounding', {
        'steps': ['Look around'],
      }),
      const UiAction('save_task', {'text': 123}),
      const UiAction('save_task', {'text': '   '}),
      UiAction('save_task', {'text': 'a' * 2001}),
    ]) {
      expect(StructuredActivitySuggestion.fromAction(action), isNull);
    }
  });

  test('old ledgers read as tasks and saved kinds survive later changes', () {
    final old = SavedActivity.fromJson({
      'id': 'old',
      'title': 'Review notes',
      'revision': 0,
      'completed': false,
      'everCompleted': false,
      'archived': false,
    });
    expect(old.kind, ActivityKind.task);
    const plan = SavedActivity(
      id: 'new',
      title: 'Study plan',
      kind: ActivityKind.plan,
    );
    expect(
      SavedActivity.fromJson(plan.apply(ActivityChange.complete).toJson()).kind,
      ActivityKind.plan,
    );
  });
}
