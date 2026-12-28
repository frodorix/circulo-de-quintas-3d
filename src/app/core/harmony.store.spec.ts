import { TestBed } from '@angular/core/testing';
import { ChordPlayer } from './audio/chord-player';
import { HarmonyStore } from './harmony.store';

const STORAGE_KEY = 'circulo-de-quintas';

describe('HarmonyStore', () => {
  const play = vi.fn();

  const createStore = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ChordPlayer, useValue: { play } }] });
    return TestBed.inject(HarmonyStore);
  };

  beforeEach(() => {
    localStorage.clear();
    play.mockClear();
  });

  it('empieza en C mayor, en silencio y con la tónica elegida', () => {
    const store = createStore();
    expect(store.keyName()).toBe('C mayor');
    expect(store.selectedId()).toBe('major-0');
    expect(store.selectedDegree()?.numeral).toBe('I');
    expect(store.selectedNotes()).toEqual(['C', 'E', 'G']);
    expect(store.nextDegrees().map((d) => d.numeral)).toEqual(['IV', 'V', 'vi']);
    expect(store.labels().size).toBe(36);
    expect(play).not.toHaveBeenCalled();
  });

  it('selecciona y suena solo con el sonido activo', () => {
    const store = createStore();
    store.select('minor-0');
    expect(play).toHaveBeenCalledExactlyOnceWith([9, 0, 4]);
    store.toggleSound();
    store.select('major-1');
    expect(store.selectedId()).toBe('major-1');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('no da grado ni destinos a un acorde ajeno a la tonalidad', () => {
    const store = createStore();
    store.select('major-6');
    expect(store.selectedDegree()).toBeUndefined();
    expect(store.nextDegrees()).toEqual([]);
  });

  it('explica un acorde ajeno y pasa a la tonalidad a la que lleva', () => {
    const store = createStore();
    store.select('major-2');
    const [role] = store.selectedRoles();
    expect(role).toMatchObject({ kind: 'secondary', numeral: 'V/V', target: 'major-1' });
    expect(store.nextLeaps().map((leap) => leap.target)).toEqual(['major-1']);
    if (role.kind === 'secondary') store.modulate(role.newKey);
    expect(store.keyName()).toBe('G mayor');
    expect(store.selectedId()).toBe('major-1');
  });

  it('cambia de tónica e ignora los disminuidos', () => {
    const store = createStore();
    store.setTonic('minor-7');
    expect(store.keyName()).toBe('B♭ menor');
    expect(store.selectedId()).toBe('minor-7');
    expect(play).toHaveBeenCalledTimes(1);
    store.setTonic('diminished-2');
    expect(store.key()).toEqual({ position: 7, mode: 'minor' });
    expect(store.selectedId()).toBe('minor-7');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('pasa a la relativa al cambiar de modo', () => {
    const store = createStore();
    store.setKeyPosition(1);
    store.setMode('minor');
    expect(store.keyName()).toBe('E menor');
    expect(store.selectedId()).toBe('minor-1');
    expect(store.keyOptions().map((o) => o.position)).toEqual([...Array(12).keys()]);
    expect(store.keyOptions()[0].label).toBe('A menor');
  });

  it('entrega a la escena un estado coherente', () => {
    const store = createStore();
    store.setKeyPosition(7);
    store.setNaming('solfege');
    const state = store.sceneState();
    expect(state.key).toEqual({ position: 7, mode: 'major' });
    expect(state.degrees).toHaveLength(7);
    expect(state.degreeEdges).toHaveLength(16);
    expect(state.selectedId).toBe('major-7');
    expect(state.names.get('major-6')).toEqual({ root: 'Sol♭', suffix: '' });
  });

  it('cambia el color de un acorde y lo conserva al recorrer la progresión', () => {
    const store = createStore();
    store.select('major-1');
    store.setColor('7');
    expect(store.labels().get('major-1')).toBe('G7');
    expect(store.selectedNotes()).toEqual(['G', 'B', 'D', 'F']);
    expect(play).toHaveBeenLastCalledWith([7, 11, 2, 5]);
    expect(store.strongTarget()).toBe('major-0');
    expect(store.sceneState().satellites.get('major-1')).toEqual(['F']);
    store.select('major-0');
    expect(store.strongTarget()).toBeNull();
    expect(store.labels().get('major-1')).toBe('G7');
    store.setKeyPosition(1);
    expect(store.labels().get('major-1')).toBe('G');
  });

  it('resuelve los sus en su tríada e ignora colores que no se ofrecen', () => {
    const store = createStore();
    store.select('major-1');
    store.setColor('sus4');
    expect(store.resolvesInPlace()).toBe(true);
    expect(store.selectedNotes()).toEqual(['G', 'C', 'D']);
    store.setColor('maj7');
    expect(store.selectedColor()).toBe('sus4');
  });

  it('pone séptima a todo el círculo y lo recuerda', () => {
    const store = createStore();
    store.toggleSevenths();
    const names = () => store.degrees().map(({ nodeId }) => store.labels().get(nodeId));
    expect(names()).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7♭5']);
    expect(store.sceneState().satellites.size).toBe(36);
    store.select('diminished-0');
    expect(store.strongTarget()).toBe('major-0');
    expect(createStore().sevenths()).toBe(true);
  });

  it('recuerda tonalidad, notación y sonido', () => {
    const store = createStore();
    store.setTonic('minor-3');
    store.setNaming('solfege');
    store.toggleSound();
    const restored = createStore();
    expect(restored.keyName()).toBe('Fa♯ menor');
    expect(restored.selectedId()).toBe('minor-3');
    expect(restored.sound()).toBe(false);
  });

  it.each([
    '{roto',
    'null',
    '5',
    '{"key":{"position":12,"mode":"major"},"naming":"x","sound":"no"}',
    '{"key":{"position":1.5,"mode":"major"}}',
    '{"key":{"position":1,"mode":"dorian"}}',
  ])('descarta datos guardados inválidos: %s', (raw) => {
    localStorage.setItem(STORAGE_KEY, raw);
    const store = createStore();
    expect(store.key()).toEqual({ position: 0, mode: 'major' });
    expect(store.naming()).toBe('letters');
    expect(store.sound()).toBe(true);
  });
});
