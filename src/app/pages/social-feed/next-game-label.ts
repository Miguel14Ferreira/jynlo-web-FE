/**
 * "Amanhã às 21:00", "Hoje às 19:30", "Daqui a 2 h", "Quinta às 20:00".
 * How far away the next game is, in the words people use.
 */
const WORDS = {
  pt: { in: 'Daqui a ', at: 'às ', today: 'Hoje', tomorrow: 'Amanhã',
    weekdays: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] },
  en: { in: 'In ', at: 'at ', today: 'Today', tomorrow: 'Tomorrow',
    weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] },
  es: { in: 'Dentro de ', at: 'a las ', today: 'Hoy', tomorrow: 'Mañana',
    weekdays: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] }
};

export function nextGameWhen(gameDate: string, now = Date.now(), lang: 'pt' | 'en' | 'es' = 'pt'): { day: string; time: string } {
  const start = new Date(gameDate);
  if (Number.isNaN(start.getTime())) return { day: '', time: '' };
  const w = WORDS[lang] ?? WORDS.pt;
  const hh = String(start.getHours()).padStart(2, '0') + ':' + String(start.getMinutes()).padStart(2, '0');
  const minutes = Math.round((start.getTime() - now) / 60000);
  if (minutes > 0 && minutes < 180) {
    return minutes < 60
      ? { day: w.in + minutes + ' min', time: w.at + hh }
      : { day: w.in + Math.round(minutes / 60) + ' h', time: w.at + hh };
  }
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const day = new Date(start); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  const label = diff === 0 ? w.today
    : diff === 1 ? w.tomorrow
    : diff > 1 && diff < 7 ? w.weekdays[start.getDay()]
    : String(start.getDate()).padStart(2, '0') + '/' + String(start.getMonth() + 1).padStart(2, '0');
  return { day: label, time: w.at + hh };
}
