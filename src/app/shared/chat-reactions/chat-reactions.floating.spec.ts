import { ChatReactionsComponent } from './chat-reactions.component';

describe('ChatReactionsComponent floating picker', () => {
  let trigger: HTMLButtonElement, box: HTMLDivElement, holder: HTMLDivElement;

  function make(top: number, natural: number) {
    holder = document.createElement('div');
    trigger = document.createElement('button');
    box = document.createElement('div');
    holder.append(trigger, box);
    document.body.appendChild(holder);
    spyOn(trigger, 'getBoundingClientRect').and.returnValue(
      { top, bottom: top + 30, left: 200, right: 230, width: 30, height: 30, x: 200, y: top, toJSON() {} } as DOMRect);
    Object.defineProperty(box, 'scrollHeight', { value: natural });
    Object.defineProperty(box, 'offsetWidth', { value: 300 });
    const c = Object.create(ChatReactionsComponent.prototype) as any;
    c.cdr = { markForCheck() {}, detectChanges() {} };
    c.expanded = true; c.toolbarMode = true; c.opensRight = false; c.following = false;
    c.onViewportChange = () => {};
    c.pickerTrigger = trigger; c.pickerBox = { nativeElement: box };
    return c;
  }

  afterEach(() => { box.remove(); holder.remove(); });

  it('moves the picker to the page body so the chat can never clip it', () => {
    const c = make(100, 300);
    c.placePicker();
    expect(box.parentElement).toBe(document.body);
    expect(box.style.position).toBe('fixed');
    expect(box.style.top).toBe('140px');
    c.stopFollowing();
  });

  it('opens above the button when the window has more room there', () => {
    const c = make(window.innerHeight - 60, 300);
    c.placePicker();
    expect(c.opensUp).toBeTrue();
    expect(parseInt(box.style.top, 10)).toBeLessThan(window.innerHeight - 60);
    c.stopFollowing();
  });

  it('stays inside the window horizontally', () => {
    const c = make(100, 200);
    c.placePicker();
    expect(parseInt(box.style.left, 10)).toBeGreaterThanOrEqual(8);
    c.stopFollowing();
  });
});
