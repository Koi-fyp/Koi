import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_providers.dart';
import 'package:koi_mobile/activities/activity_repository.dart';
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
    final sendButton = find.byKey(const Key('chat-send')).hitTestable();
    expect(sendButton, findsOneWidget);
    await tester.tap(sendButton);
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
      await tap(tester, 'Save activity');
      final saved = await repository.load(uid);
      expect(saved.activities.single.title, suggestedTitle);
      expect(saved.activities.single.completed, isFalse);
      final ciphertext = container.read(activityBoxProvider).get(uid);
      expect(ciphertext, isNotNull);
      expect(ciphertext.toString(), isNot(contains(suggestedTitle)));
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
    'dismissal persists across tabs and a different topic can show a card',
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
      expect(find.byKey(cardKey), findsNothing);
      await send(tester, 'I need help getting started on a task');
      expect(find.byKey(cardKey), findsOneWidget);

      await tap(tester, 'Edit');
      expect(
        find.widgetWithText(TextField, 'Choose one step to get started'),
        findsOneWidget,
      );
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

  testWidgets('exercise takes precedence even when risk is low', (
    tester,
  ) async {
    final api = _LocalChat();
    api.risk =
        'event: ui_action\ndata: {"name":"start_grounding","args":{}}\n\n'
        '${api.risk}';
    await openChat(tester, api);
    await send(tester, 'I need help organizing my desk but I feel lazy');
    expect(find.byKey(cardKey), findsNothing);
  });

  testWidgets(
    'failure and a successful reply with no safety result keep the card hidden',
    (tester) async {
      final api = _LocalChat()..risk = '';
      final container = await openChat(tester, api);
      await send(tester, text);
      expect(find.byKey(cardKey), findsNothing);
      expect(
        container.read(chatControllerProvider(uid)).activityActionTurn,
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
  testWidgets('Chat and Progress share completion and the daily receipt', (
    tester,
  ) async {
    final container = await openChat(tester, _LocalChat());
    final repository = container.read(activityRepositoryProvider);
    await repository.save(uid, 'Short walk', () => true);
    await repository.save(uid, 'Water the plant', () => true);
    await repository.save(uid, 'Review notes', () => true);

    await send(tester, 'I finished it');
    await animate(tester);
    final card = find.byKey(const Key('activity-completion'));
    expect(card, findsOneWidget);
    final confirm = find.widgetWithText(FilledButton, 'Confirm completion');
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
    final chooser = find.byType(DropdownButton<String>);
    await tester.ensureVisible(chooser);
    await tester.pump();
    await tester.tap(chooser);
    await animate(tester);
    await tap(tester, 'Short walk');
    expect((await repository.load(uid)).pieceCount, 0);
    await tap(tester, 'Confirm completion');
    expect(card, findsNothing);
    var history = await repository.load(uid);
    expect(
      history.activities
          .singleWhere((row) => row.title == 'Short walk')
          .completed,
      isTrue,
    );
    expect(history.pieceCount, 1);

    await send(tester, 'I finished Short walk');
    expect(card, findsNothing);
    await tester.tap(find.byKey(const Key('nav-tab-progress')));
    await animate(tester);
    expect(
      tester.widget<Text>(find.byKey(const Key('jigsaw-total'))).data,
      '1',
    );
    await tap(tester, 'Activities');
    await tap(tester, 'Completed');
    expect(find.text('Short walk'), findsOneWidget);
    await tap(tester, 'Reopen');
    await tap(tester, 'Pending');
    for (final title in ['Short walk', 'Water the plant']) {
      final row = find.widgetWithText(Card, title);
      await tester.tap(
        find.descendant(of: row, matching: find.text('Mark complete')),
      );
      await animate(tester);
      await tap(tester, 'Confirm completion');
    }
    history = await repository.load(uid);
    expect(
      history.activities.where((row) => row.completed).map((row) => row.title),
      unorderedEquals(['Short walk', 'Water the plant']),
    );
    expect(history.pieceCount, 1);
    await tester.pageBack();
    await animate(tester);
    await tap(tester, 'Jigsaw');
    expect(find.text('1 of 25 pieces unlocked'), findsOneWidget);
  });

  testWidgets('desk, one-minute follow-up, dismissal and new topic', (
    tester,
  ) async {
    final container = await openChat(tester, _LocalChat());
    final repository = container.read(activityRepositoryProvider);
    const desk = 'I need help organizing my desk but I feel lazy';
    await send(tester, desk);
    expect(find.text('Clear one corner of your desk'), findsOneWidget);
    await send(tester, 'I only have a minute');
    expect(find.text('Put away one item from your desk'), findsOneWidget);
    await tap(tester, 'Dismiss');
    await send(tester, desk);
    expect(find.byKey(cardKey), findsNothing);
    expect((await repository.load(uid)).activities, isEmpty);
    await send(tester, 'I need a short rest after a long day');
    expect(find.text('Take a seated break'), findsOneWidget);
    await send(tester, 'I just want to vent');
    expect(find.byKey(cardKey), findsNothing);
  });

  testWidgets('refusal and time constraints take precedence over stream offers', (
    tester,
  ) async {
    final api = _LocalChat();
    final container = await openChat(tester, api);
    await send(tester, 'I need help organizing my desk but I feel lazy');
    api.risk =
        'event: ui_action\ndata: {"name":"save_task","args":{"text":"Clean the entire office"}}\n\n${api.risk}';
    await send(tester, 'I only have a minute');
    expect(find.text('Put away one item from your desk'), findsOneWidget);
    expect(find.text('Clean the entire office'), findsNothing);
    await send(tester, 'I just want to vent');
    expect(find.byKey(cardKey), findsNothing);
    expect(
      find.byKey(const Key('structured-activity-suggestion')),
      findsNothing,
    );
    expect(
      (await container.read(activityRepositoryProvider).load(uid)).activities,
      isEmpty,
    );
  });

  testWidgets('an unsafe structured event stays hidden and cannot save', (
    tester,
  ) async {
    final api = _LocalChat()
      ..risk =
          'event: ui_action\ndata: {"name":"save_task","args":{"text":"Review notes"}}\n\n'
          'event: risk\ndata: {"status":"unavailable"}\n\n';
    final container = await openChat(tester, api);
    await send(tester, 'A fixture turn');
    expect(
      find.byKey(const Key('structured-activity-suggestion')),
      findsNothing,
    );
    expect(
      (await container.read(activityRepositoryProvider).load(uid)).activities,
      isEmpty,
    );
  });

  if (const bool.fromEnvironment('KOI_ACTIVITY_SUGGESTION_FIXTURE')) {
    testWidgets(
      'web structured save and My activities use the shared daily receipt',
      (tester) async {
        final container = await openChat(
          tester,
          createChatApiClient(),
          token: null,
        );
        final repository = container.read(activityRepositoryProvider);
        final card = find.byKey(const Key('structured-activity-suggestion'));
        await send(tester, 'Suggest go-to support');
        expect(card, findsOneWidget);
        await tap(tester, 'Dismiss');
        expect((await repository.load(uid)).activities, isEmpty);
        await send(tester, 'Suggest a small plan');
        expect(find.text('Sketch a five-minute study plan'), findsOneWidget);
        await tap(tester, 'Dismiss');
        await send(tester, 'Suggest a saved activity');
        expect(card, findsOneWidget);
        expect(find.text('Review one exam topic'), findsOneWidget);
        expect((await repository.load(uid)).activities, isEmpty);
        await tap(tester, 'Save activity');
        expect((await repository.load(uid)).pieceCount, 0);

        await tap(tester, 'My activities');
        final menu = find.widgetWithText(AlertDialog, 'My activities');
        await tester.tap(
          find.descendant(
            of: menu,
            matching: find.text('Plan a small activity'),
          ),
        );
        await animate(tester);
        await tester.enterText(
          find.widgetWithText(TextField, 'Activity title'),
          'Water the plant',
        );
        await tester.pump();
        await tap(tester, 'Save activity');
        await tester.tap(
          find.descendant(
            of: menu,
            matching: find.text('Review one exam topic'),
          ),
        );
        await animate(tester);
        expect((await repository.load(uid)).pieceCount, 0);
        await tap(tester, 'I completed it');
        expect(menu, findsNothing);
        final saved = await repository.load(uid);
        expect(
          saved.activities.singleWhere((a) => a.completed).kind,
          ActivityKind.task,
        );
        expect(saved.pieceCount, 1);

        await tester.tap(find.byKey(const Key('nav-tab-progress')));
        await animate(tester);
        await tap(tester, 'Activities');
        await tap(tester, 'Mark complete');
        await tap(tester, 'Confirm completion');
        expect(
          (await repository.load(uid)).activities.every((a) => a.completed),
          isTrue,
        );
        await tester.pageBack();
        await animate(tester);
        await tap(tester, 'Jigsaw');
        expect(find.text('1 of 25 pieces unlocked'), findsOneWidget);
      },
    );

    testWidgets(
      'Android fixture saves and confirms with Modal endpoints disabled',
      (tester) async {
        if (const bool.fromEnvironment('KOI_VERIFY_EMPTY_ENDPOINTS')) {
          expect(
            const String.fromEnvironment(
              'KOI_API_BASE',
              defaultValue: 'absent',
            ),
            '',
          );
          expect(
            const String.fromEnvironment(
              'KOI_CRISIS_BASE',
              defaultValue: 'absent',
            ),
            '',
          );
        }
        expect(parseApiBase(koiApiBase), isNull);
        expect(parseApiBase(koiCrisisBase), isNull);
        final client = createChatApiClient();
        expect(client, isA<ActivitySuggestionFixtureClient>());
        final container = await openChat(tester, client, token: null);
        await send(tester, 'Kal exam hai aur sirf 5 minutes hain');
        expect(find.byKey(cardKey), findsOneWidget);
        expect(find.text('Exam ka ek topic dekho'), findsOneWidget);
        expect(
          find.textContaining('Local activity suggestion fixture'),
          findsOneWidget,
        );
        await tap(tester, 'Save karo');
        final repository = container.read(activityRepositoryProvider);
        expect(
          (await repository.load(uid)).activities.single.title,
          'Exam ka ek topic dekho',
        );
        await send(tester, 'I finished Exam ka ek topic dekho');
        await animate(tester);
        expect(
          container.read(chatControllerProvider(uid)).activityActionTurn,
          isNotNull,
        );
        final completion = find.byKey(const Key('activity-completion'));
        expect(completion, findsOneWidget);
        expect(
          find.descendant(
            of: completion,
            matching: find.text('Exam ka ek topic dekho'),
          ),
          findsOneWidget,
        );
        expect((await repository.load(uid)).pieceCount, 0);
        await tap(tester, 'Confirm completion');
        expect((await repository.load(uid)).pieceCount, 1);
        expect(
          (await repository.load(uid)).activities.single.completed,
          isTrue,
        );
        await send(tester, 'I have an exam tomorrow and only five minutes');
        expect(find.byKey(cardKey), findsNothing);
      },
    );
  }
}
