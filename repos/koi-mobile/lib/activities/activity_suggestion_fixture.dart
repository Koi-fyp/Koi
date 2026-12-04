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

  static const _samples = {
    'Kal exam hai aur sirf 5 minutes hain',
    'I finished Exam ka ek topic dekho',
    'I finished it',
  };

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
        !_samples.contains(body['message']) ||
        body['policy_event'] != null ||
        history.any(
          (turn) =>
              turn['role'] == historyRoleUser &&
              !_samples.contains(turn['content']),
        )) {
      throw const ChatApiException(ChatApiException.notConfigured);
    }
    final parser = SseChatParser(handlers: handlers)
      ..add(
        'event: risk\ndata: {"status":"ok","risk_category":"LOW"}\n\n'
        'event: done\ndata: {"full_text":"Local activity suggestion fixture (debug)."}\n\n',
      )
      ..close();
    return parser.result;
  }
}
