import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_providers.dart';
import 'package:koi_mobile/core/auth/auth_service.dart';
import 'package:koi_mobile/safety/safety_contract.dart';
import 'package:koi_mobile/safety/safety_providers.dart';
import 'package:koi_mobile/shell/app_shell.dart';

import '../support/chat_fakes.dart';
import '../support/fake_auth.dart';
import '../support/real_fonts.dart';

void main() {
  useRealFonts();

  const owner = KoiUser(uid: 'owner', isAnonymous: true);
  const other = KoiUser(uid: 'other', isAnonymous: true);
  const title = 'Take a short walk';
  late FakeAuthService auth;

  Future<void> animate(WidgetTester tester) async {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump();
  }

  Future<void> tap(WidgetTester tester, String label) async {
    await tester.tap(find.text(label).hitTestable());
    await animate(tester);
  }

  Future<ProviderContainer> openPending(WidgetTester tester) async {
    tester.view.devicePixelRatio = 3;
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.reset);
    auth = FakeAuthService(fakeUser: owner);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          ...overridesFor(auth, onboardingStore(complete: true)),
          ...chatOverrides(online: FakeOnlineStatus(online: false)),
        ],
        child: const MaterialApp(home: AppShell()),
      ),
    );
    await animate(tester);
    final container = ProviderScope.containerOf(
      tester.element(find.byType(AppShell)),
    );
    await tap(tester, 'Plan a small activity');
    await tester.enterText(
      find.widgetWithText(TextField, 'Activity title'),
      title,
    );
    await tester.pump();
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Save activity'),
          )
          .onPressed,
      isNotNull,
    );
    await tap(tester, 'Save activity');
    expect(find.byType(AlertDialog), findsNothing);
    await tester.tap(find.byKey(const Key('nav-tab-progress')));
    await animate(tester);
    expect(
      tester.widget<Text>(find.byKey(const Key('jigsaw-total'))).data,
      '0',
    );
    await tap(tester, 'Activities');
    expect(find.text(title), findsOneWidget);
    expect(find.text('Pending'), findsOneWidget);
    return container;
  }

  testWidgets('offline Chat → Pending → confirmed completion → Jigsaw', (
    tester,
  ) async {
    await openPending(tester);

    await tap(tester, 'Mark complete');
    await tap(tester, 'Cancel');
    expect(find.text(title), findsOneWidget);
    await tap(tester, 'Mark complete');
    await tap(tester, 'Confirm completion');
    expect(
      find.text('Activity completed. You earned a puzzle piece.'),
      findsOneWidget,
    );

    await tap(tester, 'Completed');
    expect(find.text(title), findsOneWidget);
    await tap(tester, 'Archive');
    await tap(tester, 'Confirm archive');
    await tap(tester, 'Archived');
    expect(find.text(title), findsOneWidget);
    await tap(tester, 'Restore');
    await tap(tester, 'Completed');
    await tap(tester, 'Reopen');
    await tap(tester, 'Pending');
    await tap(tester, 'Mark complete');
    await tap(tester, 'Confirm completion');

    await tester.pageBack();
    await animate(tester);
    expect(
      tester.widget<Text>(find.byKey(const Key('jigsaw-total'))).data,
      '1',
    );
    await tap(tester, 'Jigsaw');
    expect(find.text('1 of 25 pieces unlocked'), findsOneWidget);
    expect(find.text('4%'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('crisis and account switches dismiss pending confirmations', (
    tester,
  ) async {
    final container = await openPending(tester);
    final safety = container.read(safetyControllerProvider);
    final repository = container.read(activityRepositoryProvider);

    await tap(tester, 'Mark complete');
    expect(find.text('Confirm completion'), findsOneWidget);
    safety.handleHandoff(const Handoff(to: 'crisis', reason: 'test'));
    await animate(tester);
    safety.chooseCrisisPath(CrisisPath.misunderstanding);
    await animate(tester);
    expect(find.text('Confirm completion'), findsNothing);
    expect((await repository.load(owner.uid)).pieceCount, 0);

    await tap(tester, 'Mark complete');
    auth.set(user: other);
    auth.set(user: owner);
    await animate(tester);
    expect(find.text('Confirm completion'), findsNothing);
    final history = await repository.load(owner.uid);
    expect(history.pieceCount, 0);
    expect(history.activities.single.completed, isFalse);
  });
}
