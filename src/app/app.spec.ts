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
