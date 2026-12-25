import type {
  PokemonGender,
  PokemonGen3ReplacementPatterns
} from '../../src/types';
import { FRLG_PKMN_GLYPHS } from '../charmaps/pokemon/gen3Frlg';

export const DEFAULT_POKEMON_GEN3_REPLACEMENTS: PokemonGen3ReplacementPatterns = {
  playerName: 'RED',
  rivalName: 'GREEN',
  stringVar1: '1',
  stringVar2: '2',
  stringVar3: '3'
};

export function normalizePokemonGenderedText(
  text: string,
  gender: PokemonGender = 'male'
): string {
  return text.replace(/\{([^{}]+)\}/g, (_tag, name: string) => {
    const normalizedName = name.toLowerCase();
    if (normalizedName === 'a') {
      return gender === 'female' ? name : '';
    }
    if (normalizedName === 'o') {
      return gender === 'male' ? name : '';
    }
    if (
      normalizedName.startsWith('str_var_')
      || /^\d+$/.test(normalizedName)
      || normalizedName === 'player'
      || normalizedName === 'rival'
      || normalizedName === '01'
      || normalizedName === '06'
      || normalizedName === 'pkmn'
      || normalizedName.startsWith('font_')
    ) {
      return _tag;
    }
    if (name.includes('_')) {
      const variants = name.split('_');
      return variants[gender === 'male' ? 0 : variants.length - 1];
    }
    return _tag;
  });
}

export function normalizePokemonGen3Variables(
  text: string,
  replacements: PokemonGen3ReplacementPatterns = DEFAULT_POKEMON_GEN3_REPLACEMENTS,
  gender: PokemonGender = 'male'
): string {
  return text.replace(/\{([^{}]+)\}/g, (_tag, name: string) => {
    const normalizedName = name.toLowerCase();
    switch (normalizedName) {
      case 'player':
      case '01':
        return replacements.playerName;
      case 'rival':
      case '06':
        return replacements.rivalName;
      case 'str_var_1':
        return replacements.stringVar1;
      case 'str_var_2':
        return replacements.stringVar2;
      case 'str_var_3':
        return replacements.stringVar3;
      case 'font_normal':
      case 'font_normal_narrow':
      case 'font_small':
        return '';
      case 'pkmn':
        return FRLG_PKMN_GLYPHS;
      default:
        if (normalizedName.startsWith('str_var_') || /^\d+$/.test(normalizedName)) {
          return name;
        }
        const normalizedGenderedText = normalizePokemonGenderedText(`{${name}}`, gender);
        return normalizedGenderedText === `{${name}}` ? name : normalizedGenderedText;
    }
  });
}
