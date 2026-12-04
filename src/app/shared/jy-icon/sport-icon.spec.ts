import { sportIconName } from './sport-icon';
import { JY_ICON_PATHS } from './jy-icon-paths';

describe('sportIconName', () => {
  it('maps each sport to a drawn icon that exists', () => {
    expect(sportIconName('Futebol')).toBe('mdi:soccer');
    expect(sportIconName('Ténis de mesa')).toBe('mdi:table-tennis');
    expect(sportIconName('Padel')).toBe('mdi:tennis');
    expect(sportIconName('Karting')).toBe('mdi:go-kart');
    expect(sportIconName('Modalidade nova')).toBe('mdi:trophy-outline');
    for (const s of ['Futebol', 'Natação', 'Voleibol', 'Basquetebol', 'Xadrez', 'Airsoft']) expect(JY_ICON_PATHS[sportIconName(s)]).toBeTruthy();
  });
});
