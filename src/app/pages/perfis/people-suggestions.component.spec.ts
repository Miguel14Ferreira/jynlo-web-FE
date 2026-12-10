import { suggestionReasonText, PeopleSuggestion } from './people-suggestions.component';

const base: PeopleSuggestion = { username: 'ana', fullName: null, nickname: null, profilePicUrl: null,
  reason: 'PLAYED_TOGETHER', detail: '22/11', count: 1, requestSent: false };

describe('suggestionReasonText', () => {
  it('explains each reason in one short line', () => {
    expect(suggestionReasonText(base)).toBe('Jogaram juntos a 22/11');
    expect(suggestionReasonText({ ...base, count: 3 })).toBe('Jogaram juntos 3 vezes');
    expect(suggestionReasonText({ ...base, reason: 'COMMUNITY', detail: 'CNG' })).toBe('Também está na comunidade CNG');
    expect(suggestionReasonText({ ...base, reason: 'MUTUAL_FRIEND', detail: 'rui', count: 3 })).toBe('Contacto de @rui e mais 2');
    expect(suggestionReasonText({ ...base, reason: 'FOLLOWED_BY', detail: 'rui' })).toBe('Seguido por @rui');
    expect(suggestionReasonText({ ...base, reason: 'NEARBY_SPORT', detail: 'Padel' })).toBe('Joga padel perto de ti');
    expect(suggestionReasonText({ ...base, reason: 'NEW_ON_JYNLO', detail: null })).toBe('Novo na Jynlo');
  });
});
