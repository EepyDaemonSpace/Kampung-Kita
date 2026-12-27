/** What is recorded about a visit: the milestones, time counted only while the game is on screen. */
import { describe, expect, it } from 'vitest';
import { SessionTracker, type GameEvent } from '@/app/engagement';

const tracker = () => {
  let now = 0;
  let ids = 0;
  const sent: GameEvent[] = [];
  const t = new SessionTracker((e) => sent.push(e), () => now, () => `s${++ids}`);
  return { t, sent, names: () => sent.map((e) => e.event), pass: (seconds: number) => ((now += seconds * 1000), t.tick()) };
};

describe('a play session', () => {
  it('records each milestone once', () => {
    const { t, names, pass } = tracker();
    t.load();
    t.started();
    t.started();
    pass(59);
    pass(1);
    pass(240);
    pass(600);
    pass(600);
    expect(names()).toEqual(['game_loaded', 'game_started', 'session_1min', 'session_5min', 'session_15min']);
  });

  it('does not count time spent away, and reports the time played on leaving', () => {
    const { t, sent, names, pass } = tracker();
    t.load();
    pass(40);
    t.hide();
    pass(600);
    expect(names()).toEqual(['game_loaded', 'game_session_ended']);
    expect(sent[1]).toMatchObject({ seconds: 40, session: 's1' });
    t.show();
    pass(19);
    expect(names()).toHaveLength(2);
    pass(1);
    expect(names()[2]).toBe('session_1min');
  });

  it('starts a new session after half an hour away', () => {
    const { t, sent, pass } = tracker();
    t.load();
    t.started();
    t.hide();
    pass(31 * 60);
    t.show();
    expect(sent.slice(-2).map((e) => [e.event, e.session, e.seconds])).toEqual([['game_loaded', 's2', 0], ['game_started', 's2', 0]]);
  });
});
