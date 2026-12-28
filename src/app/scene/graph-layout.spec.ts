import { homePosition, nearestSpin, RINGS, STEP_ANGLE } from './graph-layout';

describe('graph-layout', () => {
  it('coloca la posición 0 arriba, en el anillo de su calidad', () => {
    const { x, y, z } = homePosition({ quality: 'minor', position: 0 });
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(RINGS.minor.radius);
    expect(z).toBe(RINGS.minor.z);
  });

  it('avanza en sentido horario: la posición 3 queda a la derecha', () => {
    const { x, y } = homePosition({ quality: 'major', position: 3 });
    expect(x).toBeCloseTo(RINGS.major.radius);
    expect(y).toBeCloseTo(0);
  });

  it('gira por el camino corto de Do a Fa y de Fa a Do', () => {
    expect(nearestSpin(0, 11)).toBeCloseTo(-STEP_ANGLE);
    expect(nearestSpin(11 * STEP_ANGLE, 0)).toBeCloseTo(12 * STEP_ANGLE);
  });
});
