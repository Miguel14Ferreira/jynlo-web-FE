import { TestBed } from '@angular/core/testing';
import { ThemeSwitchComponent } from './theme-switch.component';

describe('ThemeSwitchComponent', () => {
  let previous: string | null;
  beforeEach(() => { previous = localStorage.getItem('jynlo-theme'); });
  afterEach(() => {
    if (previous === null) localStorage.removeItem('jynlo-theme'); else localStorage.setItem('jynlo-theme', previous);
    document.documentElement.removeAttribute('data-theme');
  });

  function render(systemLight: boolean, stored: string | null) {
    spyOn(window, 'matchMedia').and.returnValue({ matches: systemLight } as MediaQueryList);
    if (stored === null) localStorage.removeItem('jynlo-theme'); else localStorage.setItem('jynlo-theme', stored);
    const fixture = TestBed.configureTestingModule({ imports: [ThemeSwitchComponent] }).createComponent(ThemeSwitchComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('is a single button that follows the device and switches to the opposite mode', () => {
    const fixture = render(false, null);
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    expect(buttons.length).toBe(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Mudar para o modo claro');
    buttons[0].click();
    fixture.detectChanges();
    expect(localStorage.getItem('jynlo-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(buttons[0].getAttribute('aria-label')).toBe('Mudar para o modo escuro');
  });

  it('going back to the device mode stores «Automático» again', () => {
    const fixture = render(false, 'light');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(localStorage.getItem('jynlo-theme')).toBe('system');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
  });
});
