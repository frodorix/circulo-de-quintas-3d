import { TestBed } from '@angular/core/testing';
import { ChordPlayer } from '../audio/chord-player';
import { HarmonyStore } from '../harmony.store';
import { UiStore } from '../ui.store';
import { TEMPLATES } from './progression';
import { ProgressionPlayer } from './progression-player';
import { ProgressionStore } from './progression.store';

const template = (name: string) => TEMPLATES.major.find((option) => option.name === name)!;

describe('progresión en marcha', () => {
  const audio = {
    now: () => performance.now() / 1000,
    latency: () => 0,
    unlock: () => Promise.resolve(),
    play: vi.fn(),
    strum: vi.fn(),
    strumAt: vi.fn(),
    clickAt: vi.fn(),
    silence: vi.fn(),
  };

  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ChordPlayer, useValue: audio }] });
    return {
      harmony: TestBed.inject(HarmonyStore),
      store: TestBed.inject(ProgressionStore),
      player: TestBed.inject(ProgressionPlayer),
      ui: TestBed.inject(UiStore),
    };
  };
  const start = async (player: ProgressionPlayer) => {
    await player.play();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.clearAllMocks();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('sigue los acordes sin tocarlos dos veces', async () => {
    const { harmony, store, player } = create();
    store.loadTemplate(template('I iii IV V'));
    store.toggleCountIn();
    store.setTempo(120);
    await start(player);
    vi.advanceTimersByTime(300);
    expect(harmony.selectedId()).toBe('major-0');
    vi.advanceTimersByTime(2000);
    expect(harmony.selectedId()).toBe('minor-1');
    expect(store.next()?.label).toBe('F');
    vi.advanceTimersByTime(6000);
    expect(harmony.selectedId()).toBe('major-0');
    expect(audio.play).not.toHaveBeenCalled();
    expect(audio.strumAt).toHaveBeenCalled();
    player.pause();
    harmony.select('major-1');
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('cuenta antes de entrar y anuncia el último tiempo', async () => {
    const { store, player } = create();
    store.loadTemplate(template('I IV V'));
    store.setTempo(60);
    await start(player);
    vi.advanceTimersByTime(200);
    expect(player.counting()).toBe(4);
    vi.advanceTimersByTime(3000);
    expect(player.counting()).toBe(1);
    expect(audio.clickAt).toHaveBeenCalledTimes(4);
    vi.advanceTimersByTime(3000);
    expect(player.counting()).toBeNull();
    expect(player.lastBeat()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(player.lastBeat()).toBe(true);
  });

  it('avanza en silencio si el sonido está apagado', async () => {
    const { harmony, store, player } = create();
    harmony.toggleSound();
    store.loadTemplate(template('I IV V'));
    store.toggleCountIn();
    store.toggleMetronome();
    store.setTempo(120);
    await start(player);
    vi.advanceTimersByTime(2300);
    expect(harmony.selectedId()).toBe('major-11');
    expect(audio.strumAt).not.toHaveBeenCalled();
    expect(audio.clickAt).not.toHaveBeenCalled();
  });

  it('transporta en marcha y se detiene al vaciar o al ocultar la página', async () => {
    const { harmony, store, player } = create();
    store.loadTemplate(template('I IV V'));
    store.toggleCountIn();
    await start(player);
    vi.advanceTimersByTime(300);
    harmony.setKeyPosition(3);
    TestBed.tick();
    expect(player.playing()).toBe(true);
    expect(harmony.selectedId()).toBe('major-3');
    expect(store.views().map(({ label }) => label)).toEqual(['A', 'D', 'E', 'E']);
    expect(audio.play).not.toHaveBeenCalled();

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(player.playing()).toBe(false);
    hidden.mockRestore();

    await start(player);
    store.clear();
    TestBed.tick();
    expect(player.playing()).toBe(false);
  });

  it('se arma tocando acordes solo con la pestaña abierta', () => {
    const { store, harmony, ui } = create();
    store.pick('major-1');
    expect(store.steps()).toHaveLength(0);
    ui.openTab('progression');
    store.pick('major-0');
    store.pick('minor-1');
    harmony.select('major-1');
    harmony.setColor('7');
    store.pick('major-1');
    expect(store.views().map(({ label }) => label)).toEqual(['C', 'Em', 'G7']);
    store.move(2, -1);
    store.setBeats(1, 2);
    store.remove(0);
    expect(store.views().map(({ label, beats }) => `${label} ${beats}`)).toEqual(['G7 2', 'Em 4']);
    store.undo();
    expect(store.steps()).toHaveLength(3);
  });

  it('muestra los colores del blues aunque la tonalidad no los ofrezca', () => {
    const { store, harmony } = create();
    store.loadTemplate(template('Blues'));
    expect(store.views()[0].label).toBe('C7');
    expect(harmony.selectedColor()).toBe('7');
    expect(harmony.colorOptions()).toContain('7');
    store.activate(4);
    expect(harmony.selectedNotes()).toEqual(['F', 'A', 'C', 'E♭']);
  });

  it('se guarda y se comparte por enlace', () => {
    const { store, harmony } = create();
    harmony.setKeyPosition(2);
    store.loadTemplate(template('ii V I'));
    store.setTempo(96);
    const link = store.link();
    expect(
      create()
        .store.views()
        .map(({ label }) => label),
    ).toEqual([...['Em7', 'A7', 'Dmaj7', 'Dmaj7']]);

    localStorage.clear();
    const other = create();
    expect(other.store.steps()).toHaveLength(0);
    expect(other.store.openLink(new URL(link).hash)).toBe(true);
    expect(other.harmony.keyName()).toBe('D mayor');
    expect(other.store.tempo()).toBe(96);
    expect(other.ui.tab()).toBe('progression');
    expect(other.store.views()[1].label).toBe('A7');
    expect(other.store.openLink('#p=basura')).toBe(false);
    expect(other.store.steps()).toHaveLength(4);
  });
});
