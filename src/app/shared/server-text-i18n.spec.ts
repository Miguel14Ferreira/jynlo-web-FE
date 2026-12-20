import { genericNotificationText, localizeServerText } from './server-text-i18n';

describe('server notification texts in English and Spanish', () => {
  it('translates known texts and keeps the names', () => {
    expect(localizeServerText('@Davidfut pediu para te seguir.', 'en')).toBe('@Davidfut asked to follow you.');
    expect(localizeServerText('popsspaghetti gostou da tua publicação.', 'es')).toBe('A @popsspaghetti le ha gustado tu publicación.');
    expect(localizeServerText('Como correu o teu jogo?', 'en')).toBe('How did your game go?');
    expect(localizeServerText('Chamada perdida de monicagomes.', 'en')).toBe('Missed call from monicagomes.');
    expect(localizeServerText('O horário da tua sessão de Futsal já passou. Se quiseres, regista o resultado e quem faltou. Se o jogo não aconteceu, assinala «Não aconteceu» na sessão.', 'es'))
      .toContain('La hora de tu partido de Futsal ya ha pasado.');
  });

  it('leaves Portuguese, unknown texts and people\'s own words alone', () => {
    expect(localizeServerText('@Davidfut pediu para te seguir.', 'pt')).toBeNull();
    expect(localizeServerText('Olá, jogas amanhã?', 'en')).toBeNull();
    expect(genericNotificationText('CHAT_MESSAGE', 'message', 'en')).toBeNull();
    expect(genericNotificationText('SESSION_REMINDER', 'subject', 'en')).toBeTruthy();
    expect(genericNotificationText('SESSION_REMINDER', 'subject', 'pt')).toBeNull();
  });
});
