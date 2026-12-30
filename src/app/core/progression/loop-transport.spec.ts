import { Beat, LOOKAHEAD, LoopTransport } from './loop-transport';

/** Reloj de mentira: el transporte no debe notar la diferencia. */
function setup(initial: number[], tempo = 120) {
  const state = { now: 10, beats: initial, tempo };
  const scheduled: { beat: Beat; time: number }[] = [];
  const reached: { beat: Beat; now: number }[] = [];
  const transport = new LoopTransport({
    now: () => state.now,
    latency: () => 0,
    beats: () => state.beats,
    tempo: () => state.tempo,
    schedule: (beat, time) => scheduled.push({ beat, time }),
    reach: (beat) => reached.push({ beat, now: state.now }),
  });
  /** Avanza con llamadas irregulares, como un navegador ocupado. */
  const run = (seconds: number) => {
    const end = state.now + seconds;
    let tick = 0;
    while (state.now < end) {
      state.now = Math.min(end, state.now + [0.025, 0.06, 0.011, 0.09][tick++ % 4]);
      transport.pump();
    }
  };
  const order = () => scheduled.map(({ beat }) => `${beat.step ?? 'c'}.${beat.beat}`);
  return { state, transport, scheduled, reached, run, order };
}

describe('LoopTransport', () => {
  it('cuenta cuatro, recorre los pasos y vuelve a empezar', () => {
    const { transport, run, order } = setup([2, 1]);
    transport.start(0, true);
    run(4.7);
    expect(order().slice(0, 10)).toEqual([
      ...['c.0', 'c.1', 'c.2', 'c.3'],
      ...['0.0', '0.1', '1.0', '0.0', '0.1', '1.0'],
    ]);
  });

  it('programa a distancias exactas aunque lo llamen de forma irregular', () => {
    const { transport, run, scheduled } = setup([4, 4], 97);
    transport.start(0, false);
    run(30);
    expect(scheduled.length).toBeGreaterThan(45);
    scheduled.forEach(({ time }, index) => {
      expect(time).toBeCloseTo(scheduled[0].time + (index * 60) / 97, 6);
    });
  });

  it('programa con antelación y avisa cuando ya suena', () => {
    const { state, transport, run, scheduled, reached } = setup([4]);
    transport.start(0, false);
    expect(scheduled[0].time).toBeGreaterThan(state.now);
    expect(reached).toHaveLength(0);
    run(5);
    reached.forEach(({ now }, index) => {
      expect(now).toBeGreaterThanOrEqual(scheduled[index].time);
      expect(now - scheduled[index].time).toBeLessThan(LOOKAHEAD);
    });
  });

  it('empieza y salta donde se le pide', () => {
    const { transport, run, order, scheduled } = setup([1, 1, 1]);
    transport.start(2, true);
    run(2.2);
    expect(order()[4]).toBe('2.0');
    transport.jump(1);
    expect(scheduled[scheduled.length - 1].beat).toEqual({ step: 1, beat: 0 });
  });

  it('acepta cambios de tempo, de duración y de largo en marcha', () => {
    const { state, transport, run, order, scheduled } = setup([4, 4, 4]);
    transport.start(2, false);
    run(0.6);
    state.beats = [1];
    state.tempo = 60;
    run(4);
    expect(order().slice(-3)).toEqual(['0.0', '0.0', '0.0']);
    const [a, b] = scheduled.slice(-2);
    expect(b.time - a.time).toBeCloseTo(1, 6);
  });

  it('tras un bloqueo sigue desde ahora, sin amontonar tiempos', () => {
    const { state, transport, run, scheduled } = setup([4]);
    transport.start(0, false);
    run(1);
    const before = scheduled.length;
    state.now += 20;
    transport.pump();
    expect(scheduled.length - before).toBeLessThanOrEqual(1);
  });

  it('se detiene, y también si la progresión se vacía', () => {
    const { state, transport, run, scheduled } = setup([4]);
    transport.start(0, false);
    run(1);
    transport.stop();
    const stopped = scheduled.length;
    run(2);
    expect(scheduled).toHaveLength(stopped);
    transport.start(0, false);
    state.beats = [];
    run(2);
    expect(scheduled.length).toBeLessThanOrEqual(stopped + 2);
  });
});
