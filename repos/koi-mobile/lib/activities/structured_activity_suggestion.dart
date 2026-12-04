import '../safety/safety_contract.dart';
import 'activity_repository.dart';

class StructuredActivitySuggestion {
  const StructuredActivitySuggestion(this.kind, this.text);

  final ActivityKind kind;
  final String text;

  String get heading => switch (kind) {
    ActivityKind.task => 'Your task',
    ActivityKind.plan => 'Make a small plan',
    ActivityKind.goTo => 'Your go-to support',
  };

  /// Matches the private, saveable actions in the web StructuredActivity.
  static StructuredActivitySuggestion? fromAction(UiAction action) {
    final kind = switch (action.name) {
      'save_task' => ActivityKind.task,
      'start_plan' => ActivityKind.plan,
      'save_go_to' => ActivityKind.goTo,
      _ => null,
    };
    if (kind == null) return null;
    final args = action.args;
    final raw =
        args['text'] ??
        args['task'] ??
        args['go_to'] ??
        args['title'] ??
        (kind == ActivityKind.task ? args['activity'] : null) ??
        '';
    if (raw is! String ||
        raw.length > ActivityRepository.structuredTextLimit ||
        (raw.isNotEmpty && raw.trim().isEmpty)) {
      return null;
    }
    return StructuredActivitySuggestion(kind, raw.trim());
  }
}
