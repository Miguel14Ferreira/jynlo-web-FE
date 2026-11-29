import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { PersonalLiveRoomComponent } from './personal-live-room.component';
import { PersonalLiveChatMessage, PersonalLiveService } from '../../services/personal-live.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';

describe('PersonalLiveRoomComponent', () => {
  let fixture: ComponentFixture<PersonalLiveRoomComponent>;
  let component: PersonalLiveRoomComponent;
  let service: jasmine.SpyObj<PersonalLiveService>;
  let liveUpdates: Subject<void>;
  let socket: jasmine.SpyObj<DirectChatRealtimeService>;
  beforeEach(async () => {
    liveUpdates=new Subject<void>();
    socket=jasmine.createSpyObj<DirectChatRealtimeService>('DirectChatRealtimeService',['connect']);
    Object.defineProperty(socket,'personalLiveInvalidated$',{value:liveUpdates.asObservable()});
    service=jasmine.createSpyObj<PersonalLiveService>('PersonalLiveService',
      ['join','messages','controls','sendMessage','setSlowMode','end','extras','react','setScore']);
    service.messages.and.returnValue(of([]));
    service.extras.and.returnValue(of({viewers:3,score:null,reactions:[{id:7,emoji:'🔥',at:'2026-11-29T10:00:00Z'}]}));
    service.react.and.returnValue(of({id:8,emoji:'⚽',at:'2026-11-29T10:00:01Z'}));
    service.controls.and.returnValue(of({
      chatEnabled:true,mutedByHost:false,guestUsername:null,isGuest:false,
      mutedUsernames:[],requestStatus:null,pendingRequests:[]
    }));
    await TestBed.configureTestingModule({
      imports:[PersonalLiveRoomComponent],
      providers:[{provide:PersonalLiveService,useValue:service},
        {provide:DirectChatRealtimeService,useValue:socket}]
    }).compileComponents();
    fixture=TestBed.createComponent(PersonalLiveRoomComponent);
    component=fixture.componentInstance;
    component.event={id:42,title:'Direto de teste',username:'organizador',
      avatarUrl:null,status:'LIVE',startedAt:new Date().toISOString(),canManage:false};
    spyOn(component,'connect').and.stub();
    fixture.detectChanges();
    component.room={disconnect:()=>Promise.resolve()} as any;
    fixture.detectChanges();
  });
  afterEach(() => fixture.destroy());

  it('refreshes chat and moderation immediately from authenticated WebSocket signals', () => {
    expect(socket.connect).toHaveBeenCalled();
    service.messages.calls.reset();
    service.controls.calls.reset();
    liveUpdates.next();
    expect(service.messages).toHaveBeenCalledTimes(1);
    expect(service.controls).toHaveBeenCalledTimes(1);
  });

  it('allows spectators to hide chat, grow the video, then restore chat', () => {
    const root=fixture.nativeElement as HTMLElement;
    const buttons=()=>Array.from(root.querySelectorAll<HTMLButtonElement>('.live-toolbar button'));
    const hide=buttons().find(button=>button.getAttribute('aria-label')?.includes('Mostrar ou esconder chat'))!;
    hide.click();fixture.detectChanges();
    expect(root.querySelector('.live-layout-no-chat')).toBeTruthy();
    expect(root.querySelector('#personal-live-chat')).toBeNull();
    const show=buttons().find(button=>button.getAttribute('aria-label')?.includes('Mostrar ou esconder chat'))!;
    show.click();fixture.detectChanges();
    expect(root.querySelector('#personal-live-chat')).toBeTruthy();
    const theater=buttons().find(button=>button.getAttribute('aria-label')?.includes('Ocupar tela'))!;
    theater.click();fixture.detectChanges();
    expect(root.querySelector('.live-layout-theater')).toBeTruthy();
    expect(root.querySelector('#personal-live-chat')).toBeTruthy();
  });

  it('keeps legacy slow-mode moderation out of the visible live UI', () => {
    component.event={...component.event,canManage:true};
    component.controls={
      chatEnabled:true,mutedByHost:false,guestUsername:null,isGuest:false,
      mutedUsernames:[],requestStatus:null,pendingRequests:[],slowModeSeconds:0
    };
    service.setSlowMode.and.returnValue(of({...component.controls,slowModeSeconds:10}));
    service.controls.and.returnValue(of({...component.controls,slowModeSeconds:10}));
    service.end.and.returnValue(of({...component.event,status:'ENDED'}));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#live-slow-mode')).toBeNull();
    component.changeSlowMode(10);
    expect(service.setSlowMode).toHaveBeenCalledOnceWith(42,10);
    expect(component.controls.slowModeSeconds).toBe(10);
  });

  it('inserts a selected emoji in the chat without submitting the message', () => {
    component.draft='Bora ';
    fixture.detectChanges();
    const root=fixture.nativeElement as HTMLElement;
    (root.querySelector('.live-emoji-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    const picker=root.querySelector('.live-emoji-picker');
    expect(picker).toBeTruthy();
    (picker!.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.draft).toContain('⚽');
    expect(component.emojiPickerOpen).toBeFalse();
    expect(service.sendMessage).not.toHaveBeenCalled();
  });

  it('shows a sent message immediately while the HTTP response is pending', () => {
    const response=new Subject<PersonalLiveChatMessage>();
    service.sendMessage.and.returnValue(response);
    component.draft='Olá malta';
    component.sendMessage();fixture.detectChanges();
    expect(component.draft).toBe('');
    expect(component.messages.length).toBe(1);
    expect(component.messages[0].message).toBe('Olá malta');
    expect(component.messages[0].username).toBe('Tu');
    response.next({id:17,username:'espetador',message:'Olá malta',
      createdAt:new Date().toISOString()});
    response.complete();fixture.detectChanges();
    expect(component.messages.length).toBe(1);
    expect(component.messages[0].id).toBe(17);
    expect(component.messages[0].username).toBe('espetador');
  });
  it('shows AO VIVO, viewers and floating reactions over the video',()=>{
    const fixture=TestBed.createComponent(PersonalLiveRoomComponent);
    fixture.componentInstance.event={id:5,username:'host',avatarUrl:null,title:'Jogo',status:'LIVE',startedAt:'',canManage:false};
    fixture.componentInstance.refreshExtras();
    fixture.detectChanges();
    const el:HTMLElement=fixture.nativeElement;
    expect(el.querySelector('.live-pill')?.textContent).toContain('AO VIVO');
    expect(el.querySelector('.live-viewers')?.textContent).toContain('3');
    expect(el.querySelectorAll('.live-float').length).toBe(1);
    fixture.componentInstance.react('⚽');
    expect(service.react).toHaveBeenCalledWith(5,'⚽');
    expect(fixture.componentInstance.floating.length).toBe(2);
  });
});
