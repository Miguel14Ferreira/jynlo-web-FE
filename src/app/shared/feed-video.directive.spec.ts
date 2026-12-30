import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FeedVideoDirective, feedSoundOn } from './feed-video.directive';

@Component({
  standalone: true,
  imports: [FeedVideoDirective],
  template: `<div><video jynloFeedVideo controls src="data:video/mp4,"></video></div><div><video jynloFeedVideo src="data:video/mp4,"></video></div>`
})
class HostComponent {}

describe('FeedVideoDirective', () => {
  it('loops muted without the browser controls, with sound, full-screen and progress overlays', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const videos = fixture.nativeElement.querySelectorAll('video') as NodeListOf<HTMLVideoElement>;
    const v = videos[0];
    expect(v.loop).toBeTrue();
    expect(v.muted).toBeTrue();
    expect(v.hasAttribute('controls')).toBeFalse();
    const wrapper = v.parentElement as HTMLElement;
    expect(wrapper.classList).toContain('jynlo-feed-video');
    expect(wrapper.querySelector('.jynlo-feed-video__sound')).not.toBeNull();
    expect(wrapper.querySelector('.jynlo-feed-video__full')).not.toBeNull();
    expect(wrapper.querySelector('.jynlo-feed-video__bar')).not.toBeNull();
  });

  it('leaves no buttons behind when the video is removed', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    fixture.destroy();
    expect(host.querySelectorAll('.jynlo-feed-video').length).toBe(0);
  });

  it('a tap turns the sound on for every feed video, another tap turns it off', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.jynlo-feed-video__sound') as NodeListOf<HTMLButtonElement>;
    expect(feedSoundOn()).toBeFalse();
    buttons[0].click();
    expect(feedSoundOn()).toBeTrue();
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    buttons[1].click();
    expect(feedSoundOn()).toBeFalse();
  });
});
