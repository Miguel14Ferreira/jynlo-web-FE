/** Quick choices for race points by place (1st place first). */
export interface RacePointsPreset { label: string; value: string; }
export const RACE_POINTS_PRESETS: readonly RacePointsPreset[] = [
  /** Formula 1: only the first 10 score. */
  { label: 'racePoints.presetF1', value: '25,18,15,12,10,8,6,4,2,1' },
  /** Amateur karting with big grids: the first 20 all score something. */
  { label: 'racePoints.presetAll', value: '25,22,20,18,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1' },
];
