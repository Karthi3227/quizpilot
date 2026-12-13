import { describe, expect, it, vi } from 'vitest';
import { SessionController } from '../../src/session/sessionController';
import {
  getSessionDurationMs,
  INITIAL_SNAPSHOT,
  type SessionSnapshot,
  type SessionStore,
} from '../../src/session/sessionTypes';

const silentLogger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

function memoryStore(initial?: unknown) {
  let data: unknown = initial;
  const store = {
    saved: [] as SessionSnapshot[],
    get data() {
      return data;
    },
    load: vi.fn(async () => data),
    save: vi.fn(async (s: SessionSnapshot) => {
      data = s;
      store.saved.push(s);
    }),
  } satisfies SessionStore & Record<string, unknown>;
  return store;
}

function setup(initial?: unknown) {
  let time = 1_000;
  const clock = {
    now: () => time,
    advance: (ms: number) => void (time += ms),
  };
  const store = memoryStore(initial);
  let n = 0;
  const controller = new SessionController({
    store,
    now: clock.now,
    createId: () => `session-${++n}`,
    logger: silentLogger,
  });
  return { controller, store, clock };
}

async function activeSession() {
  const ctx = setup();
  await ctx.controller.init();
  await ctx.controller.start(7);
  await ctx.controller.activate();
  return ctx;
}

describe('SessionController — initial state', () => {
  it('starts IDLE with no session data', async () => {
    const { controller } = setup();
    expect(await controller.init()).toEqual(INITIAL_SNAPSHOT);
    expect(controller.snapshot.state).toBe('IDLE');
    expect(getSessionDurationMs(controller.snapshot, 99_999)).toBe(0);
  });
});

describe('SessionController — lifecycle', () => {
  it('start moves IDLE → STARTING and records the tab', async () => {
    const { controller } = setup();
    await controller.init();
    const result = await controller.start(7);
    expect(result.ok).toBe(true);
    expect(controller.snapshot).toMatchObject({
      state: 'STARTING',
      sessionId: 'session-1',
      tabId: 7,
      startedAt: null,
    });
  });

  it('activate moves STARTING → ACTIVE and sets the start time', async () => {
    const { controller, clock } = await activeSession();
    expect(controller.snapshot).toMatchObject({
      state: 'ACTIVE',
      startedAt: clock.now(),
      pageStatus: 'CONNECTED',
    });
  });

  it('tracks duration and excludes paused time', async () => {
    const { controller, clock } = await activeSession();
    clock.advance(10_000);
    expect(getSessionDurationMs(controller.snapshot, clock.now())).toBe(10_000);

    await controller.pause();
    expect(controller.snapshot.state).toBe('PAUSED');
    clock.advance(60_000); // paused time must not count
    expect(getSessionDurationMs(controller.snapshot, clock.now())).toBe(10_000);

    await controller.resume();
    expect(controller.snapshot).toMatchObject({
      state: 'ACTIVE',
      totalPausedMs: 60_000,
      pausedAt: null,
    });
    clock.advance(5_000);
    expect(getSessionDurationMs(controller.snapshot, clock.now())).toBe(15_000);
  });

  it('stop freezes the duration and clears the tab', async () => {
    const { controller, clock } = await activeSession();
    clock.advance(4_000);
    await controller.stop();
    expect(controller.snapshot).toMatchObject({
      state: 'STOPPED',
      tabId: null,
      pageStatus: 'NOT_CONNECTED',
    });
    clock.advance(100_000);
    expect(getSessionDurationMs(controller.snapshot, clock.now())).toBe(4_000);
  });

  it('stop while PAUSED counts the open pause as paused time', async () => {
    const { controller, clock } = await activeSession();
    clock.advance(3_000);
    await controller.pause();
    clock.advance(7_000);
    await controller.stop();
    expect(controller.snapshot.totalPausedMs).toBe(7_000);
    expect(getSessionDurationMs(controller.snapshot, clock.now())).toBe(3_000);
  });

  it('stop is allowed while STARTING', async () => {
    const { controller } = setup();
    await controller.init();
    await controller.start(7);
    expect((await controller.stop()).ok).toBe(true);
    expect(controller.snapshot.state).toBe('STOPPED');
  });

  it('fail moves to ERROR with a message', async () => {
    const { controller } = setup();
    await controller.init();
    await controller.start(7);
    await controller.fail('page blocked', 'UNSUPPORTED');
    expect(controller.snapshot).toMatchObject({
      state: 'ERROR',
      error: 'page blocked',
      pageStatus: 'UNSUPPORTED',
    });
  });

  it('a new session can start after STOPPED or ERROR, with fresh data', async () => {
    const { controller } = await activeSession();
    await controller.stop();
    expect((await controller.start(8)).ok).toBe(true);
    expect(controller.snapshot).toMatchObject({
      sessionId: 'session-2',
      tabId: 8,
      totalPausedMs: 0,
    });

    await controller.fail('x');
    expect((await controller.start(9)).ok).toBe(true);
    expect(controller.snapshot).toMatchObject({ state: 'STARTING', error: null, endedAt: null });
  });

  it('setPageStatus changes connectivity without changing state', async () => {
    const { controller } = await activeSession();
    await controller.setPageStatus('DISCONNECTED');
    expect(controller.snapshot).toMatchObject({ state: 'ACTIVE', pageStatus: 'DISCONNECTED' });
  });
});

describe('SessionController — invalid transitions', () => {
  it.each(['pause', 'resume', 'stop', 'activate'] as const)(
    'rejects %s while IDLE',
    async (action) => {
      const { controller } = setup();
      await controller.init();
      const result = await controller[action]();
      expect(result).toEqual({
        ok: false,
        error: { code: 'INVALID_TRANSITION', message: expect.stringContaining('IDLE') },
      });
      expect(controller.snapshot.state).toBe('IDLE');
    },
  );

  it('rejects resume while ACTIVE and pause while PAUSED', async () => {
    const { controller } = await activeSession();
    expect((await controller.resume()).ok).toBe(false);
    await controller.pause();
    expect((await controller.pause()).ok).toBe(false);
    expect(controller.snapshot.state).toBe('PAUSED');
  });

  it('rejects stop and pause after STOPPED', async () => {
    const { controller } = await activeSession();
    await controller.stop();
    expect((await controller.stop()).ok).toBe(false);
    expect((await controller.pause()).ok).toBe(false);
  });

  it('rejects setPageStatus outside ACTIVE/PAUSED', async () => {
    const { controller } = setup();
    await controller.init();
    expect((await controller.setPageStatus('CONNECTED')).ok).toBe(false);
  });

  it.each([-1, 1.5, Number.NaN])('rejects start with invalid tab id %s', async (tabId) => {
    const { controller } = setup();
    await controller.init();
    const result = await controller.start(tabId);
    expect(result.ok === false && result.error.code).toBe('INVALID_ARGUMENT');
    expect(controller.snapshot.state).toBe('IDLE');
  });
});

describe('SessionController — duplicate start', () => {
  it('rejects a second start while STARTING, ACTIVE or PAUSED', async () => {
    const { controller } = setup();
    await controller.init();
    await controller.start(7);
    const whileStarting = await controller.start(7);
    expect(whileStarting.ok === false && whileStarting.error.code).toBe('ALREADY_RUNNING');

    await controller.activate();
    expect((await controller.start(7)).ok).toBe(false);
    await controller.pause();
    expect((await controller.start(7)).ok).toBe(false);
    expect(controller.snapshot.sessionId).toBe('session-1');
  });

  it('only one of two concurrent starts succeeds', async () => {
    const { controller } = setup();
    await controller.init();
    const [a, b] = await Promise.all([controller.start(7), controller.start(7)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
  });
});

describe('SessionController — persistence and restoration', () => {
  it('persists every transition, ending with the latest snapshot', async () => {
    const { controller, store } = await activeSession();
    await controller.stop();
    expect(store.saved.map((s) => s.state)).toEqual(['STARTING', 'ACTIVE', 'STOPPED']);
    expect(store.data).toEqual(controller.snapshot);
  });

  it('restores an ACTIVE session after a restart, keeping the original start time', async () => {
    const first = await activeSession();
    first.clock.advance(30_000);
    const saved = first.store.data;

    const second = setup(saved);
    second.clock.advance(31_000);
    const restored = await second.controller.init();
    expect(restored).toMatchObject({ state: 'ACTIVE', sessionId: 'session-1', tabId: 7 });
    expect(getSessionDurationMs(restored, second.clock.now())).toBe(31_000);
  });

  it('restores a PAUSED session as PAUSED', async () => {
    const first = await activeSession();
    await first.controller.pause();
    const second = setup(first.store.data);
    expect((await second.controller.init()).state).toBe('PAUSED');
  });

  it('turns an interrupted STARTING session into ERROR', async () => {
    const first = setup();
    await first.controller.init();
    await first.controller.start(7);
    const second = setup(first.store.data);
    const restored = await second.controller.init();
    expect(restored.state).toBe('ERROR');
    expect(restored.error).toMatch(/interrupted/);
    expect(second.store.data).toMatchObject({ state: 'ERROR' });
  });

  it.each([
    ['a string', 'garbage'],
    ['an unknown state', { ...INITIAL_SNAPSHOT, state: 'HACKED' }],
    ['a wrong field type', { ...INITIAL_SNAPSHOT, tabId: '7' }],
    ['negative paused time', { ...INITIAL_SNAPSHOT, totalPausedMs: -5 }],
  ])('discards stored data that is %s', async (_label, data) => {
    const { controller, store } = setup(data);
    expect(await controller.init()).toMatchObject({ state: 'IDLE' });
    expect(store.data).toMatchObject({ state: 'IDLE' });
  });

  it('starts fresh when storage cannot be read', async () => {
    const { controller, store } = setup();
    store.load.mockRejectedValueOnce(new Error('storage unavailable'));
    expect((await controller.init()).state).toBe('IDLE');
  });

  it('keeps working in memory when a save fails', async () => {
    const { controller, store } = setup();
    await controller.init();
    store.save.mockRejectedValueOnce(new Error('quota'));
    expect((await controller.start(7)).ok).toBe(true);
    expect(controller.snapshot.state).toBe('STARTING');
  });

  it('init only loads once', async () => {
    const { controller, store } = setup();
    await Promise.all([controller.init(), controller.init()]);
    expect(store.load).toHaveBeenCalledTimes(1);
  });
});

describe('SessionController — listeners', () => {
  it('notifies subscribers and stops after unsubscribe or dispose', async () => {
    const { controller } = setup();
    await controller.init();
    const a = vi.fn();
    const b = vi.fn();
    const unsubscribeA = controller.subscribe(a);
    controller.subscribe(b);

    await controller.start(7);
    expect(a).toHaveBeenCalledWith(expect.objectContaining({ state: 'STARTING' }));
    unsubscribeA();
    await controller.activate();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);

    controller.dispose();
    await controller.stop();
    expect(b).toHaveBeenCalledTimes(2);
  });

  it('a throwing listener does not break the transition', async () => {
    const { controller } = setup();
    await controller.init();
    controller.subscribe(() => {
      throw new Error('boom');
    });
    expect((await controller.start(7)).ok).toBe(true);
  });
});
