import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/providers.dart';
import '../core/auth/auth_service.dart';
import '../safety/safety_controller.dart';
import '../safety/safety_providers.dart';
import '../theme/koi_colors.dart';
import 'activity_providers.dart';
import 'activity_repository.dart';

/// Invalidates a confirmation even if the original account or safety
/// screen state comes back before an asynchronous write finishes.
class _ActivityIntent {
  _ActivityIntent(WidgetRef ref, this.uid, this.onInterrupted)
    : auth = ref.read(authServiceProvider),
      safety = ref.read(safetyControllerProvider) {
    linked = auth.isLinked;
    crisisCount = safety.crisisCount;
    auth.addListener(_check);
    safety.addListener(_check);
    _check();
  }

  final String uid;
  final VoidCallback onInterrupted;
  final AuthService auth;
  final SafetyController safety;
  late final bool linked;
  late final int crisisCount;
  bool _interrupted = false;

  bool get allowed =>
      !_interrupted &&
      auth.user?.uid == uid &&
      auth.isLinked == linked &&
      safety.crisis == null &&
      safety.crisisCount == crisisCount;

  void _check() {
    if (allowed || _interrupted) return;
    _interrupted = true;
    onInterrupted();
  }

  void dispose() {
    auth.removeListener(_check);
    safety.removeListener(_check);
  }
}

Future<T?> _runActivityIntent<T>(
  BuildContext context,
  WidgetRef ref,
  String uid, {
  WidgetBuilder? dialog,
  T? initialValue,
  bool Function()? stillAllowed,
  required Future<void> Function(T?, bool Function()) commit,
}) async {
  final navigator = Navigator.of(context, rootNavigator: true);
  final container = ProviderScope.containerOf(context, listen: false);
  DialogRoute<T>? route;
  final intent = _ActivityIntent(ref, uid, () {
    // SafetyHost can be manipulating the same navigator synchronously.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final pending = route;
      if (pending != null && pending.isActive) {
        pending.navigator?.removeRoute(pending);
      }
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  });
  try {
    bool allowed() =>
        context.mounted && intent.allowed && (stillAllowed?.call() ?? true);
    if (!allowed()) return null;
    T? value = initialValue;
    if (dialog != null) {
      route = DialogRoute<T>(context: context, builder: dialog);
      value = await navigator.push(route);
      if (value == null) return null;
    }
    if (!allowed()) return null;
    await commit(value, allowed);
    container.invalidate(activityHistoryProvider);
    return intent.allowed ? value : null;
  } on ActivityInterrupted {
    return null;
  } catch (_) {
    if (context.mounted && intent.allowed) {
      ScaffoldMessenger.of(context)
        ..removeCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Could not save activity. Please try again.'),
          ),
        );
    }
    return null;
  } finally {
    intent.dispose();
  }
}

// Clear both the Chat composer and its manual activity action.
const _chatFeedbackMargin = EdgeInsets.fromLTRB(16, 0, 16, 136);

Future<bool> planSmallActivity(
  BuildContext context,
  WidgetRef ref,
  String uid, {
  String initialTitle = '',
  ActivityKind kind = ActivityKind.task,
  bool structured = false,
  bool review = true,
  bool Function()? stillAllowed,
}) async {
  final repository = ref.read(activityRepositoryProvider);
  final title = await _runActivityIntent<String>(
    context,
    ref,
    uid,
    dialog: review
        ? (_) => _PlanDialog(
            initialTitle: initialTitle,
            limit: structured
                ? ActivityRepository.structuredTextLimit
                : ActivityRepository.titleLimit,
          )
        : null,
    initialValue: initialTitle,
    stillAllowed: stillAllowed,
    commit: (title, allowed) =>
        repository.save(uid, title!, allowed, kind: kind),
  );
  if (title != null &&
      context.mounted &&
      ref.read(authServiceProvider).user?.uid == uid) {
    ScaffoldMessenger.of(context)
      ..removeCurrentSnackBar()
      ..showSnackBar(
        const SnackBar(
          behavior: SnackBarBehavior.floating,
          margin: _chatFeedbackMargin,
          content: Text('Activity saved. Find it in Progress → Activities.'),
        ),
      );
  }
  return title != null;
}

void _closeActivityDialog<T>(BuildContext context, [T? result]) {
  if (ModalRoute.of(context)?.isCurrent == true) {
    Navigator.pop(context, result);
  }
}

class _PlanDialog extends StatefulWidget {
  const _PlanDialog({required this.initialTitle, required this.limit});
  final String initialTitle;
  final int limit;

  @override
  State<_PlanDialog> createState() => _PlanDialogState();
}

class _PlanDialogState extends State<_PlanDialog> {
  late final _controller = TextEditingController(text: widget.initialTitle);
  late String _title = widget.initialTitle;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Plan a small activity'),
    scrollable: true,
    content: TextField(
      controller: _controller,
      decoration: const InputDecoration(labelText: 'Activity title'),
      maxLength: widget.limit,
      textCapitalization: TextCapitalization.sentences,
      onChanged: (value) => setState(() => _title = value.trim()),
    ),
    actions: [
      TextButton(
        onPressed: () => _closeActivityDialog(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: _title.isEmpty
            ? null
            : () => _closeActivityDialog(context, _title),
        child: const Text('Save activity'),
      ),
    ],
  );
}

/// The button in Chat is already a confirmation. Activities obtains that
/// same explicit consent in a dialog before running this write.
Future<bool> completeSavedActivity(
  BuildContext context,
  WidgetRef ref,
  String uid,
  SavedActivity activity, {
  bool confirmInDialog = true,
  bool Function()? stillAllowed,
}) async {
  final repository = ref.read(activityRepositoryProvider);
  var awarded = false;
  final confirmed = await _runActivityIntent<bool>(
    context,
    ref,
    uid,
    dialog: confirmInDialog
        ? (_) => _ActivityConfirmationDialog(
            heading: 'Mark activity complete?',
            title: activity.title,
            action: 'Confirm completion',
          )
        : null,
    initialValue: true,
    stillAllowed: stillAllowed,
    commit: (_, allowed) async {
      awarded = await repository.change(
        uid,
        activity,
        ActivityChange.complete,
        allowed,
      );
    },
  );
  if (confirmed == true &&
      awarded &&
      context.mounted &&
      ref.read(authServiceProvider).user?.uid == uid) {
    ScaffoldMessenger.of(context)
      ..removeCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          behavior: confirmInDialog ? null : SnackBarBehavior.floating,
          margin: confirmInDialog ? null : _chatFeedbackMargin,
          content: const Text('Activity completed. You earned a puzzle piece.'),
        ),
      );
  }
  return confirmed == true;
}

class _ActivityConfirmationDialog extends StatelessWidget {
  const _ActivityConfirmationDialog({
    required this.heading,
    required this.title,
    required this.action,
  });

  final String heading, title, action;

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(heading),
    content: Text(title),
    actions: [
      TextButton(
        onPressed: () => _closeActivityDialog(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () => _closeActivityDialog(context, true),
        child: Text(action),
      ),
    ],
  );
}

void showMyActivities(BuildContext context, WidgetRef ref, String uid) {
  final safety = ref.read(safetyControllerProvider);
  final crisisCount = safety.crisisCount;
  if (!ref.read(chatControllerProvider(uid)).activityMenuAllowed) return;
  showDialog<void>(
    context: context,
    builder: (_) => _MyActivitiesDialog(uid: uid, crisisCount: crisisCount),
  );
}

class _MyActivitiesDialog extends ConsumerStatefulWidget {
  const _MyActivitiesDialog({required this.uid, required this.crisisCount});
  final String uid;
  final int crisisCount;

  @override
  ConsumerState<_MyActivitiesDialog> createState() =>
      _MyActivitiesDialogState();
}

class _MyActivitiesDialogState extends ConsumerState<_MyActivitiesDialog> {
  String? _selected;
  bool _busy = false;

  bool get _permitted =>
      mounted &&
      ref.read(authServiceProvider).user?.uid == widget.uid &&
      ref.read(safetyControllerProvider).crisisCount == widget.crisisCount &&
      ref.read(chatControllerProvider(widget.uid)).activityMenuAllowed;

  Future<void> _act(SavedActivity? activity) async {
    if (_busy || !_permitted) return;
    setState(() => _busy = true);
    try {
      if (activity == null) {
        await planSmallActivity(
          context,
          ref,
          widget.uid,
          stillAllowed: () => _permitted,
        );
      } else {
        final completed = await completeSavedActivity(
          context,
          ref,
          widget.uid,
          activity,
          confirmInDialog: false,
          stillAllowed: () => _permitted,
        );
        if (completed && mounted && _permitted) _closeActivityDialog(context);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(activityOwnerProvider);
    ref.watch(safetyControllerProvider);
    ref.watch(
      chatControllerProvider(widget.uid).select((c) => c.activityMenuAllowed),
    );
    final permitted = _permitted;
    return AlertDialog(
      title: const Text('My activities'),
      scrollable: true,
      content: !permitted
          ? const Text('Activities paused. Close and reopen when ready.')
          : ref
                .watch(activityHistoryProvider)
                .when(
                  skipLoadingOnRefresh: false,
                  skipLoadingOnReload: false,
                  loading: () =>
                      const Center(child: CircularProgressIndicator()),
                  error: (_, _) => ActivityReadError(
                    onRetry: () => ref.invalidate(activityHistoryProvider),
                  ),
                  data: (history) {
                    final pending =
                        history?.activities
                            .where(
                              (activity) =>
                                  !activity.completed && !activity.archived,
                            )
                            .toList() ??
                        [];
                    final selected = pending
                        .where((activity) => activity.id == _selected)
                        .firstOrNull;
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextButton(
                          onPressed: _busy ? null : () => _act(null),
                          child: const Text('Plan a small activity'),
                        ),
                        if (selected != null) ...[
                          const Text('You saved this activity earlier.'),
                          Text(selected.title),
                          FilledButton(
                            onPressed: _busy ? null : () => _act(selected),
                            child: const Text('I completed it'),
                          ),
                          TextButton(
                            onPressed: _busy
                                ? null
                                : () => setState(() => _selected = null),
                            child: const Text('Back to pending'),
                          ),
                        ] else if (pending.isEmpty)
                          const Text('No pending activities.')
                        else
                          for (final activity in pending)
                            ListTile(
                              title: Text(activity.title),
                              onTap: _busy
                                  ? null
                                  : () =>
                                        setState(() => _selected = activity.id),
                            ),
                      ],
                    );
                  },
                ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => _closeActivityDialog(context),
          child: const Text('Close'),
        ),
      ],
    );
  }
}

enum _ActivityFilter { pending, completed, archived }

class ActivitiesScreen extends ConsumerStatefulWidget {
  const ActivitiesScreen({super.key, required this.uid});
  final String uid;

  @override
  ConsumerState<ActivitiesScreen> createState() => _ActivitiesScreenState();
}

class _ActivitiesScreenState extends ConsumerState<ActivitiesScreen> {
  _ActivityFilter _filter = _ActivityFilter.pending;
  bool _busy = false;

  Future<void> _change(SavedActivity activity, ActivityChange change) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      if (change == ActivityChange.complete) {
        await completeSavedActivity(context, ref, widget.uid, activity);
        return;
      }
      final repository = ref.read(activityRepositoryProvider);
      await _runActivityIntent<bool>(
        context,
        ref,
        widget.uid,
        dialog: change == ActivityChange.archive
            ? (_) => _ActivityConfirmationDialog(
                heading: 'Archive activity?',
                title: activity.title,
                action: 'Confirm archive',
              )
            : null,
        commit: (_, allowed) async {
          await repository.change(widget.uid, activity, change, allowed);
        },
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final (uid, _) = ref.watch(activityOwnerProvider);
    final crisis = ref.watch(
      safetyControllerProvider.select((s) => s.crisis != null),
    );
    return Scaffold(
      backgroundColor: KoiColors.background,
      appBar: AppBar(title: const Text('Activities')),
      body: uid != widget.uid
          ? const Center(
              child: Text('Open Activities from your current account.'),
            )
          : ref
                .watch(activityHistoryProvider)
                .when(
                  skipLoadingOnReload: false,
                  skipLoadingOnRefresh: false,
                  loading: () =>
                      const Center(child: CircularProgressIndicator()),
                  error: (_, _) => Center(
                    child: ActivityReadError(
                      onRetry: () => ref.invalidate(activityHistoryProvider),
                    ),
                  ),
                  data: (history) => _list(history!, _busy || crisis),
                ),
    );
  }

  Widget _list(ActivityHistory history, bool disabled) {
    final rows = history.activities.where(
      (row) => switch (_filter) {
        _ActivityFilter.pending => !row.archived && !row.completed,
        _ActivityFilter.completed => !row.archived && row.completed,
        _ActivityFilter.archived => row.archived,
      },
    );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Wrap(
          spacing: 8,
          children: [
            for (final (filter, label) in const [
              (_ActivityFilter.pending, 'Pending'),
              (_ActivityFilter.completed, 'Completed'),
              (_ActivityFilter.archived, 'Archived'),
            ])
              ChoiceChip(
                label: Text(label),
                selected: _filter == filter,
                onSelected: (_) => setState(() => _filter = filter),
              ),
          ],
        ),
        if (rows.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 24),
            child: Text(switch (_filter) {
              _ActivityFilter.pending =>
                'No pending activities. Plan a small activity in Chat.',
              _ActivityFilter.completed => 'No completed activities yet.',
              _ActivityFilter.archived => 'No archived activities.',
            }),
          ),
        for (final row in rows)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    row.title,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  Wrap(
                    spacing: 8,
                    children: [
                      if (row.archived)
                        _action(
                          row,
                          'Restore',
                          ActivityChange.restore,
                          disabled,
                        )
                      else ...[
                        if (row.completed)
                          _action(
                            row,
                            'Reopen',
                            ActivityChange.reopen,
                            disabled,
                          )
                        else
                          _action(
                            row,
                            'Mark complete',
                            ActivityChange.complete,
                            disabled,
                          ),
                        _action(
                          row,
                          'Archive',
                          ActivityChange.archive,
                          disabled,
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _action(
    SavedActivity row,
    String label,
    ActivityChange change,
    bool disabled,
  ) => TextButton(
    onPressed: disabled ? null : () => _change(row, change),
    child: Text(label),
  );
}

class ActivityReadError extends StatelessWidget {
  const ActivityReadError({super.key, required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      const Text('Saved activity progress is unavailable on this device.'),
      TextButton(onPressed: onRetry, child: const Text('Retry')),
    ],
  );
}
