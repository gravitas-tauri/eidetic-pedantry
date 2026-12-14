import type { Grade, SchedulingState } from '../model'

/**
 * Calculates when an individual card should next be reviewed. It does not
 * select cards, read the clock, or save data. No application review flow is
 * wired to this interface yet.
 *
 * A future caller would create a state when creating a card, then use dueDate
 * to find cards whose due date is at or before the current time. After the
 * learner answers, it would call review with that card's current state, grade
 * and actual review time, and persist the returned state on the card. The
 * review record should also preserve the grade, time and before/after states;
 * storage and append-only history are separate responsibilities.
 *
 * State summarizes the scheduling information accumulated across previous
 * reviews: the latest grade alone is not enough. Each implementation defines
 * its own state data and interprets it on the next review. It is not a
 * substitute for the full review history.
 *
 * After time away, due dates do not automatically move: any number of cards
 * may be overdue. The caller decides which due cards to show and in what
 * order; this interface imposes no backlog or daily-limit policy. When an
 * overdue card is reviewed, pass the actual time, not its old due date, so
 * the implementation can account for the elapsed time.
 *
 * All timestamps are UTC ISO 8601 strings with millisecond precision, as
 * produced by Date.toISOString(). The caller supplies time explicitly.
 */
export interface Scheduler {
  /** Create a new card's state; the card is due at the supplied time. */
  initialState(now: string): SchedulingState

  /**
   * Return the card's next state after a review, without changing the input.
   * The grade is the learner's assessment: again (forgot), hard (recalled
   * with difficulty), good (recalled), or easy (recalled easily). `now` is
   * the actual review time. Invalid input or incompatible state is rejected;
   * the FSRS adapter also rejects a time earlier than the previous review.
   */
  review(state: SchedulingState, grade: Grade, now: string): SchedulingState

  /** Read the next due timestamp from a compatible state without changing it. */
  dueDate(state: SchedulingState): string
}