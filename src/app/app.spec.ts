import { TestBed } from '@angular/core/testing';
import { DeferBlockBehavior } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    // La escena WebGL no se carga: jsdom no la soporta.
    TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('muestra los siete grados de C mayor al empezar', async () => {
    const { element } = await render();
    const names = [...element.querySelectorAll('.degree .name')].map((n) => n.textContent?.trim());
    expect(names).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
  });

  it('convierte el acorde elegido en la nueva tónica', async () => {
    const { fixture, element } = await render();
    element.querySelectorAll<HTMLButtonElement>('.degree')[4].click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('.make-tonic')!.click();
    await fixture.whenStable();
    expect(element.querySelector('.degree .name')?.textContent?.trim()).toBe('G');
    expect(element.querySelector('.make-tonic')).toBeNull();
  });
});

describe('Pestañas', () => {
  it('se recorren con el teclado y recuerdan la última', async () => {
    localStorage.clear();
    const create = async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [App],
        deferBlockBehavior: DeferBlockBehavior.Manual,
      });
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      return { fixture, element: fixture.nativeElement as HTMLElement };
    };
    const selected = (element: HTMLElement) =>
      element.querySelector('[role=tab][aria-selected=true]')?.textContent?.trim();

    const { fixture, element } = await create();
    expect(selected(element)).toBe('Acorde');
    element
      .querySelector('[role=tablist]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(selected(element)).toBe('Improvisar');
    expect(selected((await create()).element)).toBe('Improvisar');
  });
});

describe('Diapasón', () => {
  it('muestra el arpegio de Em sin mover la zona y marca lo que cambia con D', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });
    const fixture = TestBed.createComponent(App);
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const click = async (selector: string, text: string) => {
      [...element.querySelectorAll<HTMLButtonElement>(selector)]
        .find((button) => button.textContent?.includes(text))!
        .click();
      await fixture.whenStable();
    };
    await click('[role=tab]', 'Improvisar');
    await click('.degree', 'Em');
    await click('.sets button', 'Arpegio');
    expect(element.querySelectorAll('g.note')).toHaveLength(7);
    await click('[role=tab]', 'Acorde');
    await click('.leap', 'D');
    await click('[role=tab]', 'Improvisar');
    await click('.sets button', 'Escala');
    expect(element.querySelector('.summary')?.textContent).toContain('F pasa a F♯');
    expect(element.querySelector('.position span')?.textContent).toBe('Trastes 7 a 11');
  });
});

describe('Formas del acorde', () => {
  it('dibuja C abierto y propone la forma cercana al cambiar de acorde', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });
    const fixture = TestBed.createComponent(App);
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const press = async (button: HTMLButtonElement) => {
      button.click();
      await fixture.whenStable();
    };
    const summary = () => element.querySelector('.summary')?.textContent;
    expect(summary()).toContain('x 3 2 0 1 0');
    await press(element.querySelector<HTMLButtonElement>('.shapes [aria-label*="8-10-10-9-8-8"]')!);
    await press(element.querySelectorAll<HTMLButtonElement>('.degree')[3]);
    expect(summary()).toContain('x 8 10 10 10 8');
  });
});
