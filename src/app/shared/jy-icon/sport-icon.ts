/** Sport name → drawn icon (never an emoji); the same mapping as the app. */
const RULES: [RegExp, string][] = [
  [/futebol americano|flag football/, 'football'], [/futsal|futebol|soccer|teqball|futevolei/, 'soccer'], [/basquet/, 'basketball'], [/volei/, 'volleyball'],
  [/andebol/, 'handball'], [/tenis de mesa|ping/, 'table-tennis'], [/padel|tenis|squash|pickleball/, 'tennis'], [/badminton/, 'badminton'],
  [/karting/, 'go-kart'], [/automobil|rally|formula/, 'flag-checkered'], [/motociclismo|motocross|mota/, 'motorbike'],
  [/ciclismo|btt|bicicleta|bmx|mountain bike/, 'bike'], [/polo aquatico/, 'water-polo'], [/natacao|aguas abertas/, 'swim'], [/surf|bodyboard/, 'surfing'],
  [/canoa|canoagem|kayak|caiaque/, 'kayaking'], [/remo/, 'rowing'], [/corrida|atletismo|maratona|trail/, 'run'], [/caminhada|hiking|montanhismo/, 'hiking'],
  [/golfe|golf/, 'golf'], [/xadrez/, 'chess-knight'], [/rugby|rugbi/, 'rugby'], [/hoquei/, 'hockey-sticks'], [/boxe|kickbox|muay/, 'boxing-glove'],
  [/judo|jiu|karate|taekwondo|artes marciais|aikido|kempo|kung fu/, 'karate'], [/esgrima/, 'fencing'], [/basebol|softbol/, 'baseball'], [/cricket|criquete/, 'cricket'],
  [/skate/, 'skateboard'], [/ski|snowboard/, 'ski'], [/yoga|pilates/, 'yoga'], [/ginasio|crossfit|muscula|fitness/, 'dumbbell'],
  [/escalada|boulder/, 'carabiner'], [/airsoft|paintball|tiro/, 'target'],
];

export function sportIconName(sport: string | null | undefined): string {
  const value = String(sport ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  for (const [re, name] of RULES) if (re.test(value)) return 'mdi:' + name;
  return 'mdi:trophy-outline';
}
