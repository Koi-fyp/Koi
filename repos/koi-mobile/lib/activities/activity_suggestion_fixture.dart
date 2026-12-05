import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../chat/chat_api.dart';

/// Debug smoke test for one synthetic conversation, with the normal
/// chat stream parser and safety gating. The fixture never uses transport.
ChatApiClient createChatApiClient() {
  const fixture = bool.fromEnvironment('KOI_ACTIVITY_SUGGESTION_FIXTURE');
  if (kDebugMode && fixture && koiApiBase.isEmpty && koiCrisisBase.isEmpty) {
    return ActivitySuggestionFixtureClient._();
  }
  return ChatApiClient(baseUrl: koiApiBase);
}

class ActivitySuggestionFixtureClient extends ChatApiClient {
  ActivitySuggestionFixtureClient._() : super(baseUrl: '');

  static const _unavailable =
      'I need help organizing my desk but risk is unavailable';

  static const _samples = {
    _unavailable,
    'I need help organizing my desk but I feel lazy',
    'I only have a minute',
    'I just want to vent',
    'I need a short rest after a long day',
    'I need help getting started on a task',
    'Kal exam hai aur sirf 5 minutes hain',
    'I finished Exam ka ek topic dekho',
    'I finished it',
  };

  static const _structured = {
    'Suggest a saved activity': ('save_task', 'Review one exam topic'),
    'Suggest a small plan': ('start_plan', 'Sketch a five-minute study plan'),
    'Suggest go-to support': (
      'save_go_to',
      'Set aside two minutes to rest my eyes',
    ),
  };

  static bool _hasFixture(Object? message) =>
      _samples.contains(message) || _structured.containsKey(message);

  @override
  bool get isConfigured => true;

  @override
  Future<bool> checkHealth([Duration? timeout]) async => true;

  @override
  Future<ChatStreamResult> streamChat({
    required String idToken,
    required Map<String, Object?> body,
    ChatHandlers handlers = const ChatHandlers(),
    AudioUpload? audio,
  }) async {
    final history = body['session_history']! as List<Map<String, String>>;
    if (audio != null ||
        !_hasFixture(body['message']) ||
        body['policy_event'] != null ||
        history.any(
          (turn) =>
              turn['role'] == historyRoleUser && !_hasFixture(turn['content']),
        )) {
      throw const ChatApiException(ChatApiException.notConfigured);
    }
    final message = body['message'];
    final risk = message == _unavailable
        ? '{"status":"unavailable"}'
        : '{"status":"ok","risk_category":"LOW"}';
    final entry = _structured[message];
    final action = entry == null
        ? ''
        : 'event: ui_action\ndata: ${jsonEncode({
            'name': entry.$1,
            'args': {'text': entry.$2},
          })}\n\n';
    final parser = SseChatParser(handlers: handlers)
      ..add(
        '$action'
        'event: risk\ndata: $risk\n\n'
        'event: done\ndata: {"full_text":"Local activity suggestion fixture (debug)."}\n\n',
      )
      ..close();
    return parser.result;
  }
}
