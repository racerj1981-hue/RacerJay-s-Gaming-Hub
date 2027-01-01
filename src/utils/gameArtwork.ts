import coverApexBreaker from '../assets/images/cover_apex_breaker_1796994815052.jpg';
import coverApexSurvivor from '../assets/images/cover_apex_survivor_1798810902965.jpg';
import coverBastionTd from '../assets/images/cover_bastion_td_1798810903618.jpg';
import coverBlockBlast from '../assets/images/cover_block_blast_1798813721970.jpg';
import coverJokerDeck from '../assets/images/cover_joker_deck_1796994815049.jpg';
import coverMeteorDefense from '../assets/images/cover_meteor_defense_1796994816256.jpg';
import coverNitro2048 from '../assets/images/cover_nitro_2048_1797100916580.jpg';
import coverOvoParkour from '../assets/images/cover_ovo_parkour_1797958300962.jpg';
import coverPulseOrbit from '../assets/images/cover_pulse_orbit_1796994816188.jpg';
import coverRocketBounce from '../assets/images/cover_rocket_bounce_1796994814729.jpg';
import coverStackGame from '../assets/images/cover_stack_game_1798839238522.jpg';
import coverStackRush from '../assets/images/cover_stack_rush_1798810904055.jpg';
import coverTurboSnake from '../assets/images/cover_turbo_snake_1797100916312.jpg';
import dirtillionCover from '../assets/images/dirtillion_cover.jpg';
import driveMadCover from '../assets/images/drivemad_cover_1797177864309.jpg';
import driveMadOriginalCover from '../assets/images/drive_mad_original_cover_1798056154916.jpg';
import heroNitroDrift from '../assets/images/hero_nitro_drift_1796994816422.jpg';
import portal2Cover from '../assets/images/portal_2_cover_1798033643982.jpg';
import portal2SourceCover from '../assets/images/portal2_source_cover_1798036957740.jpg';
import scritchyCover from '../assets/images/scritchy_scratchy_cover_1798114550556.jpg';
import shiestyCover from '../assets/images/shiesty_cover.jpg';
import slopeCover from '../assets/images/slope_neon_cover_1798036188623.jpg';
import { GameId } from '../types';

export const BUNDLED_GAME_COVERS: Record<GameId, string> = {
  'stack-game': coverStackGame,
  'block-blast': coverBlockBlast,
  'apex-survivor': coverApexSurvivor,
  'stack-rush': coverStackRush,
  'bastion-td': coverBastionTd,
  dirtillion: dirtillionCover,
  'scritchy-scratchy': scritchyCover,
  shiesty: shiestyCover,
  'drive-mad-original': driveMadOriginalCover,
  'drive-mad': driveMadCover,
  'geometry-dash': './assets/aistudio/images__2__6e102e4e.jpg',
  slope: slopeCover,
  ovo: coverOvoParkour,
  'portal-2': portal2Cover,
  'portal-2-source': portal2SourceCover,
  'nitro-drift': heroNitroDrift,
  'rocket-bounce': coverRocketBounce,
  'joker-deck': coverJokerDeck,
  'pulse-orbit': coverPulseOrbit,
  'meteor-defense': coverMeteorDefense,
  'apex-breaker': coverApexBreaker,
  'turbo-snake': coverTurboSnake,
  'nitro-2048': coverNitro2048,
};

export function resolveGameCover(gameId: GameId, fallback?: string): string | undefined {
  return BUNDLED_GAME_COVERS[gameId] ?? fallback;
}
