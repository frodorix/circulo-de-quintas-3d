import { TestBed } from '@angular/core/testing';
import { chordScale } from '../theory/chord-scale';
import { parseNodeId } from '../theory/harmony';
import { locateNotes } from './fretboard';
import { FretboardStore } from './fretboard.store';

const C_MAJOR = { position: 0, mode: 'major' } as const;

describe('locateNotes', () => {
  const frets = (
    id: 'minor-1' | 'major-0',
    set: 'arpeggio' | 'scale',
    from: number,
    to: number,
  ) => {
    const found = locateNotes(chordScale(parseNodeId(id), C_MAJOR, set).notes, from, to);
    return Array.from({ length: 6 }, (_, string) =>
      found.filter((note) => note.string === string).map((note) => note.fret),
    );
  };

  it('coloca el arpegio de Em entre los trastes 7 y 10', () => {
    expect(frets('minor-1', 'arpeggio', 7, 10)).toEqual([[7], [8], [9], [9], [7, 10], [7]]);
  });

  it('coloca C mayor al aire', () => {
    expect(frets('major-0', 'scale', 0, 3)).toEqual([
      [0, 1, 3],
      [0, 1, 3],
      [0, 2],
      [0, 2, 3],
      [0, 2, 3],
      [0, 1, 3],
    ]);
  });
});

describe('FretboardStore', () => {
  const create = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(FretboardStore);
  };

  beforeEach(() => localStorage.clear());

  it('mantiene la zona dentro del mástil y la recuerda', () => {
    const store = create();
    expect([store.firstFret(), store.lastFret()]).toEqual([7, 11]);
    store.moveZone(-20);
    expect(store.firstFret()).toBe(0);
    store.moveZone(99);
    expect(store.lastFret()).toBe(15);
    store.toggleLeftHanded();
    store.setNoteSet('arpeggio');
    const restored = create();
    expect(restored.lastFret()).toBe(15);
    expect(restored.leftHanded()).toBe(true);
    expect(restored.noteSet()).toBe('arpeggio');
  });

  it('descarta ajustes guardados inválidos', () => {
    localStorage.setItem('circulo-de-quintas:guitarra', '{"zoneStart":40,"noteSet":"x"}');
    const store = create();
    expect(store.firstFret()).toBe(7);
    expect(store.noteSet()).toBe('scale');
  });
});
