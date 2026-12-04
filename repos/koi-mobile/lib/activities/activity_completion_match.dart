import 'activity_repository.dart';

// Only explicit completion reports are candidates. Questions, plans and
// conversational mentions never become completion actions.
final _englishReport = RegExp(
  r"^(?:i (?:just |already )?(?:finished|completed)|i(?:'m| am) done with|i(?:'ve| have) (?:just |already )?(?:finished|completed|done))(?: (.+))?$",
);
final _romanReport = RegExp(
  r'^(?:maine|main ne|mein ne|men ne) (?:(.+?) )?(?:mukammal|complete|finish|khatam|kar) (?:kar |ker )?(?:liya|lia|li|diya|dia|kiya|kia)(?: hai)?$',
);
final _urduReport = RegExp(
  r'^میں نے (?:(.+?) )?(?:مکمل کر لیا|مکمل کر لی|مکمل کر دیا|مکمل کر دی|مکمل کیا|ختم کر لیا|ختم کر لی|ختم کر دیا|کر لیا|کر لی|کر دیا|کر دی)(?: ہے)?$',
);
const _genericReferences = {
  '',
  'it',
  'that',
  'this',
  'the activity',
  'my activity',
  'my saved activity',
  'the saved activity',
  'that activity',
  'this activity',
  'apni activity',
  'activity',
  'yeh activity',
  'سرگرمی',
  'اپنی سرگرمی',
  'یہ سرگرمی',
};

String _normalize(String text) => text
    .toLowerCase()
    .replaceAll('’', "'")
    .replaceAll(RegExp(r'[\u064b-\u065f\u0670]'), '')
    .replaceAll(RegExp(r'[.!۔]+$'), '')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

/// The named target, or an empty string for a generic completion report.
/// A null result leaves the conversation on its usual path.
String? activityCompletionReference(String message) {
  final normalized = _normalize(message.trim());
  final report =
      _englishReport.firstMatch(normalized) ??
      _romanReport.firstMatch(normalized) ??
      _urduReport.firstMatch(normalized);
  if (report == null || normalized.contains(RegExp(r'[?؟]'))) return null;
  final target = report[1] ?? '';
  return _genericReferences.contains(target) ? '' : target;
}

String _titleKey(String title) =>
    _normalize(title.trim())
        .replaceAll(RegExp(r'[\p{P}\p{S}]+', unicode: true), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim()
        .replaceFirst(RegExp(r'^(?:the|my|a|an) '), '');

List<SavedActivity> pendingCompletionMatches(
  String reference,
  Iterable<SavedActivity> activities,
) {
  final target = _titleKey(reference);
  return [
    for (final activity in activities)
      if (!activity.completed &&
          !activity.archived &&
          (reference.isEmpty ||
              (target.isNotEmpty &&
                  ' ${_titleKey(activity.title)} '.contains(' $target '))))
        activity,
  ];
}
