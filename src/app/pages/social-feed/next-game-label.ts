import { displayDate } from '../../shared/portugal-display';

/**
 * "Amanhã às 21:00", "Hoje às 19:30", "Daqui a 2 h", "Quinta às 20:00".
 * How far away the next game is, in the words people use.
 */
export function nextGameWhen(gameDate: string, now = Date.now(), lang: 'pt' | 'en' = 'pt'): { day: string; time: string } {
  const real = new Date(gameDate);
  if (Number.isNaN(real.getTime())) return { day: '', time: '' };
  const start = displayDate(real);
  const hh = String(start.getHours()).padStart(2, '0') + ':' + String(start.getMinutes()).padStart(2, '0');
  const minutes = Math.round((real.getTime() - now) / 60000);
  if (minutes > 0 && minutes < 180) {
    return minutes < 60
      ? { day: lang === 'en' ? 'In ' + minutes + ' min' : 'Daqui a ' + minutes + ' min', time: (lang === 'en' ? 'at ' : 'às ') + hh }
      : { day: lang === 'en' ? 'In ' + Math.round(minutes / 60) + ' h' : 'Daqui a ' + Math.round(minutes / 60) + ' h', time: (lang === 'en' ? 'at ' : 'às ') + hh };
  }
  const today = displayDate(new Date(now)); today.setHours(0, 0, 0, 0);
  const day = new Date(start); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  const weekdaysPt = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const weekdaysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const label = diff === 0 ? (lang === 'en' ? 'Today' : 'Hoje')
    : diff === 1 ? (lang === 'en' ? 'Tomorrow' : 'Amanhã')
    : diff > 1 && diff < 7 ? (lang === 'en' ? weekdaysEn : weekdaysPt)[start.getDay()]
    : String(start.getDate()).padStart(2, '0') + '/' + String(start.getMonth() + 1).padStart(2, '0');
  return { day: label, time: (lang === 'en' ? 'at ' : 'às ') + hh };
}
