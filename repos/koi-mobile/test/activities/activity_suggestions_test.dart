import 'package:flutter_test/flutter_test.dart';
import 'package:koi_mobile/activities/activity_suggestions.dart';

void main() {
  test('matches English, Urdu script and code-switched Roman Urdu', () {
    for (final (message, language, title) in [
      (
        'I have an exam tomorrow and only five minutes to study',
        SuggestionLanguage.english,
        'Review one exam topic',
      ),
      (
        'کل امتحان ہے، میرے پاس صرف ۵ منٹ ہیں',
        SuggestionLanguage.urdu,
        'امتحان کا ایک موضوع دہرائیں',
      ),
      (
        'Kal exam hai aur sirf 5 minutes hain',
        SuggestionLanguage.romanUrdu,
        'Exam ka ek topic dekho',
      ),
    ]) {
      final result = selectActivitySuggestion([message]);
      expect(result?.title, title);
      expect(result?.language, language);
      expect(result?.minutes, 5);
      expect(result?.step, isNotEmpty);
    }
  });

  test('recognizes explicit requests and makes a contextual suggestion', () {
    const request = 'Can you suggest an activity?';
    expect(asksForActivity(request), isTrue);
    expect(
      selectActivitySuggestion([request, 'I have an exam tomorrow'])?.title,
      'Review one exam topic',
    );
  });

  test('uses a recent topic with the latest constraint', () {
    final fit = selectActivitySuggestion([
      'I only have two minutes',
      'My exam is tomorrow and I am behind on my notes',
    ]);
    expect(fit?.title, 'Recall one exam fact');
    expect(fit?.minutes, 1);
    expect(
      selectActivitySuggestion([
        'I feel lonely and want to reach out',
        'I have an exam tomorrow',
      ])?.title,
      'Send a short check-in',
    );
  });

  test('honors explicit constraints and agrees with reported energy', () {
    expect(
      selectActivitySuggestion([
        "I feel lonely but I don't want to call anyone",
      ])?.title,
      'Send a short check-in',
    );
    expect(
      selectActivitySuggestion([
        "I don't want to contact anyone, but can you suggest something?",
        'I feel lonely and want to connect',
      ])?.title,
      'Write one line for yourself',
    );
    expect(
      selectActivitySuggestion([
        'I feel restless and want to walk but no exercise',
      ])?.title,
      'Take a seated break',
    );
    expect(
      selectActivitySuggestion([
        'I am stuck and want to move',
      ], checkInEnergy: 1)?.title,
      'Take a seated break',
    );
    expect(
      selectActivitySuggestion([
        'I am stuck and want to move',
      ], checkInEnergy: 4)?.title,
      'Take a short walk',
    );
    expect(
      selectActivitySuggestion(['I have an exam tomorrow but no time']),
      isNull,
    );
    expect(
      selectActivitySuggestion([
        "I have an exam tomorrow but I don't want to study",
      ]),
      isNull,
    );
  });

  test(
    'local ratings help only with relevant context and stated energy wins',
    () {
      expect(
        selectActivitySuggestion(
          ['Hello'],
          checkInMood: 1,
          checkInConnection: 1,
          checkInEnergy: 1,
        ),
        isNull,
      );
      expect(
        selectActivitySuggestion([
          'I feel lonely',
        ], checkInConnection: 1)?.title,
        'Send a short check-in',
      );
      expect(
        selectActivitySuggestion([
          'I feel sad, what should I do?',
        ], checkInMood: 1)?.title,
        'Take a seated break',
      );
      expect(
        selectActivitySuggestion([
          'I feel energetic and want a walk',
        ], checkInEnergy: 1)?.title,
        'Take a short walk',
      );
      expect(
        selectActivitySuggestion(['I need help studying'])?.title,
        'Review one study topic',
      );
    },
  );

  test('an unrelated turn cuts off older topics and constraints', () {
    expect(
      selectActivitySuggestion([
        'I only have a minute',
        'The weather has been nice',
        'I need help organizing my desk',
      ]),
      isNull,
    );
    expect(
      selectActivitySuggestion([
        'I need help organizing my desk',
        'I have an exam tomorrow and no time',
      ])?.title,
      'Clear one corner of your desk',
    );
  });

  test('ambiguous context and refusals stay quiet', () {
    for (final message in [
      'exam',
      'I only have five minutes',
      'I am sad',
      'I only want to vent about my exam tomorrow',
      'Kal exam hai lekin bas baat karni hai',
      'کل امتحان ہے لیکن صرف بات کرنا چاہتا ہوں',
    ]) {
      expect(selectActivitySuggestion([message]), isNull, reason: message);
    }
    expect(selectActivitySuggestion(['okay', 'Kal exam hai']), isNull);
    expect(
      selectActivitySuggestion([
        'I only have five minutes',
        'I just want to talk about my exam tomorrow',
      ]),
      isNull,
    );
  });
}
