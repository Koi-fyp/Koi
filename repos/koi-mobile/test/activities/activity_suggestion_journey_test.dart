import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_providers.dart';
import 'package:koi_mobile/activities/activity_suggestion_fixture.dart';
import 'package:koi_mobile/app/providers.dart';
import 'package:koi_mobile/chat/chat_api.dart';
import 'package:koi_mobile/core/auth/auth_service.dart';
import 'package:koi_mobile/safety/safety_contract.dart';
import 'package:koi_mobile/safety/safety_providers.dart';
import 'package:koi_mobile/shell/app_shell.dart';

import '../support/chat_fakes.dart';
import '../support/fake_auth.dart';
import '../support/real_fonts.dart';

class _LocalChat extends ChatApiClient {
  _LocalChat() : super(baseUrl: '');

  Completer<String>? pending;
  String risk = 'event: risk\ndata: {"status":"ok","risk_category":"LOW"}\n\n';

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
    final frames = await pending?.future ?? risk;
    final parser = SseChatParser(handlers: handlers)
      ..add(
        '$frames'
        'event: done\ndata: {"full_text":"Fixture reply"}\n\n',
      )
      ..close();
    return parser.result;
  }
}

void main() {
  useRealFonts();
  const uid = 'suggestion-test';
  const text = 'I have an exam tomorrow and only five minutes to study';
  const suggestedTitle = 'Review one exam topic';
  const cardKey = Key('activity-suggestion');

  Future<void> animate(WidgetTester tester) async {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 650));
    await tester.pump();
  }

  Future<ProviderContainer> openChat(
    WidgetTester tester,
    ChatApiClient api, {
    String? token = 'fixture-token',
  }) async {
    tester.view.devicePixelRatio = 3;
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          ...overridesFor(
            FakeAuthService(
              fakeUser: const KoiUser(uid: uid, isAnonymous: true),
              fakeToken: token,
            ),
            onboardingStore(complete: true),
          ),
          ...chatOverrides(api: api),
        ],
        child: const MaterialApp(home: AppShell()),
      ),
    );
    await animate(tester);
    return ProviderScope.containerOf(tester.element(find.byType(AppShell)));
  }

  Future<void> send(WidgetTester tester, String message) async {
    await tester.enterText(find.byKey(const Key('chat-input')), message);
    await tester.pump();
    await tester.tap(find.byKey(const Key('chat-send')));
    await animate(tester);
  }

  Future<void> tap(WidgetTester tester, String label) async {
    await tester.tap(find.text(label).hitTestable().first);
    await animate(tester);
  }

  testWidgets(
    'save a suggested activity, keep manual creation and earn one piece',
    (tester) async {
      final container = await openChat(tester, _LocalChat());
      final repository = container.read(activityRepositoryProvider);
      await send(tester, text);
      expect(find.byKey(cardKey), findsOneWidget);
      expect(find.text(suggestedTitle), findsOneWidget);
      expect((await repository.load(uid)).activities, isEmpty);
      await tap(tester, 'Save');
      final saved = await repository.load(uid);
      expect(saved.activities.single.title, suggestedTitle);
      expect(saved.activities.single.completed, isFalse);
      expect(saved.pieceCount, 0);

      await tap(tester, 'Plan a small activity');
      await tester.enterText(
        find.widgetWithText(TextField, 'Activity title'),
        'Water the plant',
      );
      await tester.pump();
      await tap(tester, 'Save activity');
      await tester.tap(find.byKey(const Key('nav-tab-progress')));
      await animate(tester);
      expect(
        tester.widget<Text>(find.byKey(const Key('jigsaw-total'))).data,
        '0',
      );
      await tap(tester, 'Activities');
      expect(find.text(suggestedTitle), findsOneWidget);
      expect(find.text('Water the plant'), findsOneWidget);
      for (var n = 0; n < 2; n++) {
        await tap(tester, 'Mark complete');
        expect((await repository.load(uid)).pieceCount, n);
        await tap(tester, 'Confirm completion');
      }
      final completed = await repository.load(uid);
      expect(completed.activities.every((row) => row.completed), isTrue);
      expect(completed.pieceCount, 1);
      await tester.pageBack();
      await animate(tester);
      await tap(tester, 'Jigsaw');
      expect(find.text('1 of 25 pieces unlocked'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'dismissal persists across the session and an explicit request can show a card',
    (tester) async {
      final container = await openChat(tester, _LocalChat());
      await send(tester, text);
      await tap(tester, 'Dismiss');
      expect(find.byKey(cardKey), findsNothing);
      await tester.tap(find.byKey(const Key('nav-tab-progress')));
      await animate(tester);
      await tester.tap(find.byKey(const Key('nav-tab-chat')));
      await animate(tester);
      await send(tester, text);
      expect(find.byKey(cardKey), findsNothing);
      await send(tester, 'Can you suggest an activity?');
      expect(find.byKey(cardKey), findsOneWidget);

      await tap(tester, 'Edit');
      expect(find.widgetWithText(TextField, suggestedTitle), findsOneWidget);
      final repository = container.read(activityRepositoryProvider);
      expect((await repository.load(uid)).activities, isEmpty);
      await tester.enterText(
        find.widgetWithText(TextField, 'Activity title'),
        'Review algebra',
      );
      await tester.pump();
      await tap(tester, 'Save activity');
      final history = await repository.load(uid);
      expect(history.activities.single.title, 'Review algebra');
      expect(history.pieceCount, 0);
    },
  );

  testWidgets(
    'pending, unavailable and interrupted safety decisions suppress suggestions',
    (tester) async {
      final api = _LocalChat()..pending = Completer<String>();
      final container = await openChat(tester, api);
      await send(tester, text);
      expect(find.byKey(cardKey), findsNothing);
      api.pending!.complete('event: risk\ndata: {"status":"unavailable"}\n\n');
      await animate(tester);
      expect(find.byKey(cardKey), findsNothing);
      api.pending = null;
      await send(tester, 'I just want to vent about my exam tomorrow');
      expect(find.byKey(cardKey), findsNothing);
      await send(tester, 'Can you suggest an activity for my exam tomorrow?');
      expect(find.byKey(cardKey), findsOneWidget);
      await tap(tester, 'Edit');

      final safety = container.read(safetyControllerProvider);
      safety.handleHandoff(const Handoff(to: 'crisis', reason: 'fixture'));
      await animate(tester);
      safety.chooseCrisisPath(CrisisPath.misunderstanding);
      await animate(tester);
      expect(find.byKey(cardKey), findsNothing);
      expect(find.byType(AlertDialog), findsNothing);
      expect(
        (await container.read(activityRepositoryProvider).load(uid)).activities,
        isEmpty,
      );
    },
  );

  testWidgets(
    'failure and a successful reply with no safety result keep the card hidden',
    (tester) async {
      final api = _LocalChat()..risk = '';
      final container = await openChat(tester, api);
      await send(tester, text);
      expect(find.byKey(cardKey), findsNothing);
      expect(
        container.read(chatControllerProvider(uid)).activitySuggestionTurn,
        isNull,
      );
      api.pending = Completer<String>();
      await send(tester, text);
      api.pending!.completeError(
        const ChatApiException(ChatApiException.notConfigured),
      );
      await animate(tester);
      expect(find.byKey(cardKey), findsNothing);
      expect(find.text('Plan a small activity'), findsOneWidget);
    },
  );
  if (const bool.fromEnvironment('KOI_ACTIVITY_SUGGESTION_FIXTURE')) {
    testWidgets('Android debug fixture can suggest without an auth token', (
      tester,
    ) async {
      final client = createChatApiClient();
      expect(client, isA<ActivitySuggestionFixtureClient>());
      await openChat(tester, client, token: null);
      await send(tester, 'Kal exam hai aur sirf 5 minutes hain');
      expect(find.byKey(cardKey), findsOneWidget);
      expect(find.text('Exam ka ek topic dekho'), findsOneWidget);
      expect(
        find.textContaining('Local activity suggestion fixture'),
        findsOneWidget,
      );
      await send(tester, 'I have an exam tomorrow and only five minutes');
      expect(find.byKey(cardKey), findsNothing);
    });
  }
}
