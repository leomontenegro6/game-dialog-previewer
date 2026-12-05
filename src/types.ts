export const gameIds = [
  'mmbn1',
  'mmbn2',
  'mmbn3',
  'mmbn4',
  'mmbn5',
  'castlevania',
  'mzm-vanilla',
  'mzm-projectzm',
  'mf-vanilla',
  'mf-mzmlike',
  'pokemon'
] as const;

export type GameId = typeof gameIds[number];

export type PokemonPreviewType =
  | 'pokemon_cwf_og'
  | 'pokemon_vwf_gen1recomp'
  | 'pokemon_gen2_asm'
  | 'pokemon_gen2_lua'
  | 'pokemon_gen2_vwf_asm'
  | 'pokemon_gen2_vwf_lua';

export type MetroidFontType = 'vanilla' | 'projectzm' | 'mzmlike';

export interface PokemonReplacementPatterns {
  pokemonName: string;
  playerName: string;
  stringBuffer: string;
  number: string;
}

export type PreviewStatus = 'no-editor' | 'unsupported-file' | 'no-block' | 'ready';

export interface PreviewData {
  status: PreviewStatus;
  game: GameId;
  fileName?: string;
  blockName?: string;
  strings: string[];
  expectedExtension?: string;
  pokemonWindows?: PokemonWindow[];
  pokemonAutoAdjust?: PokemonAutoAdjustContext;
}

export interface PokemonWindow {
  lines: string[];
  continuation: boolean;
  continuationArrow?: boolean;
  invalidLineBreak?: boolean;
}

export interface PokemonAutoAdjustContext {
  uri: string;
  documentVersion: number;
  startOffset: number;
  endOffset: number;
  sourceText: string;
  lineNumber: number;
}

export interface PreviewConfiguration {
  game: GameId;
  mmbnPreviewType: string;
  zoom: number;
  metroidDialogType: string;
  metroidFontType: MetroidFontType;
  pokemonPreviewType: PokemonPreviewType;
  pokemonReplacements: PokemonReplacementPatterns;
}

export function isGameId(value: unknown): value is GameId {
  return gameIds.some((game) => game === value);
}
