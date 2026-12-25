import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCastlevaniaBlock } from '../src/parsers/castlevania';
import { parseMetroidBlock } from '../src/parsers/metroid';
import { parseMmbnBlock } from '../src/parsers/mmbn';
import { parsePokemonFrlgBlock } from '../src/parsers/pokemonFrlg';
import { findPokemonLuaEntry, parsePokemonBlock } from '../src/parsers/pokemon';
import { POKEMON_GEN2_CHAR_MAP } from '../webview/charmaps/pokemon/gen2';
import {
  FRLG_MN_GLYPH,
  FRLG_PK_GLYPH,
  FRLG_PKMN_GLYPHS,
  POKEMON_GEN3_FRLG_CHAR_MAP,
  getPokemonGen3FrlgGlyphWidth
} from '../webview/charmaps/pokemon/gen3Frlg';
import {
  POKEMON_GEN3_RSE_CHAR_MAP,
  getPokemonGen3RseGlyphWidth
} from '../webview/charmaps/pokemon/gen3Rse';
import {
  getPokemonFrlgContinuationTop,
  getPokemonFrlgPreviewSize,
  getPokemonFrlgTextRuns,
  normalizeFrlgVariables
} from '../webview/components/Preview/PokemonFrlgPreview';
import {
  getPokemonRseContinuationTop,
  getPokemonRsePreviewSize
} from '../webview/components/Preview/PokemonRsePreview';
import { getPokemonPreviewSize, normalizeText, normalizeTextWithHighlights } from '../webview/components/Preview/PokemonPreview';
import {
  autoAdjustPokemonLuaText,
  getPokemonVwfSafeWidth,
  isPokemonLineOverflowing,
  rejoinPokemonHyphenatedWords
} from '../webview/utils/pokemonAutoAdjust';
import { normalizePokemonGenderedText, normalizePokemonGen3Variables } from '../webview/utils/pokemonGen3Text';

test('MMBN parser extracts multiple messages and multiline text', () => {
  const lines = ['{', '"First message"', 'clearMsg', '"""', 'Second', 'message', '"""', '}'];
  assert.deepEqual(parseMmbnBlock(lines, 1), ['First message', 'Second\nmessage']);
});

test('Castlevania parser stops at WAITINPUT and converts escaped newlines', () => {
  const lines = ['entry,"', 'Hello\\nworld{WAITINPUT}next message'];
  assert.equal(parseCastlevaniaBlock(lines, 1), 'Hello\nworld');
});

test('Metroid parser extracts only strings in the cursor block', () => {
  const lines = ['block_10_str_2:', '.stringn "First"', '.stringn "Second"', 'db 0x00, 0xFF', 'block_10_str_3:', '.stringn "Other"'];
  assert.deepEqual(parseMetroidBlock(lines, 1), { blockName: 'block_10_str_2', strings: ['First', 'Second'] });
});

test('Metroid parser extracts strings with trailing assembly comments', () => {
  const lines = ['block_10_str_2:', '.stringn "First" ; first line comment', '.stringn "Second"', 'db 0x00, 0xFF'];
  assert.deepEqual(parseMetroidBlock(lines, 1), { blockName: 'block_10_str_2', strings: ['First', 'Second'] });
});

test('Metroid parser reports when the cursor is outside a labeled block', () => {
  assert.deepEqual(parseMetroidBlock(['.stringn "text"'], 0), { blockName: null, strings: [] });
});

test('Pokemon ASM parser groups line and cont tags into windows', () => {
  const lines = ['Text_Example:', '  text "First line"', '  line "Second line"', '  para "New window"', '  line "Second window line"', '  cont "Continued line"', '  done'];
  assert.deepEqual(parsePokemonBlock(lines, 3, 'asm'), {
    blockName: 'Text_Example',
    windows: [
      { lines: ['First line', 'Second line'], continuation: false },
      { lines: ['New window', 'Second window line'], continuation: false },
      { lines: ['Continued line'], continuation: true }
    ]
  });
});

test('Pokemon parser marks line breaks after the second line as invalid', () => {
  const lines = [
    'Text_Invalid:',
    '  text "First line"',
    '  line "Second line"',
    '  line "Third line"',
    '  done'
  ];

  assert.deepEqual(parsePokemonBlock(lines, 3, 'asm'), {
    blockName: 'Text_Invalid',
    windows: [{
      lines: ['First line', 'Second line', 'Third line'],
      continuation: false,
      invalidLineBreak: true
    }]
  });
});

test('Pokemon parser marks line breaks inside continuation windows as invalid', () => {
  const lines = ['["example"] = "First\\nSecond\\011Third\\nFourth",'];

  assert.deepEqual(parsePokemonBlock(lines, 0, 'lua'), {
    blockName: 'example',
    windows: [
      { lines: ['First', 'Second'], continuation: false },
      { lines: ['Third', 'Fourth'], continuation: true, invalidLineBreak: true }
    ]
  });
});

test('Pokemon parser rejects continuation as the first line separator', () => {
  const lines = ['["example"] = "First\\011Second\\011Third",'];

  assert.deepEqual(parsePokemonBlock(lines, 0, 'lua'), {
    blockName: 'example',
    windows: [
      { lines: ['First'], continuation: false },
      { lines: ['Second'], continuation: true, invalidLineBreak: true },
      { lines: ['Third'], continuation: true }
    ]
  });
});

test('Pokemon Lua parser converts escaped control tags', () => {
  const lines = ['["example"] = "First\\nSecond\\011Continued\\012Last",'];
  assert.deepEqual(parsePokemonBlock(lines, 0, 'lua'), {
    blockName: 'example',
    windows: [
      { lines: ['First', 'Second'], continuation: false },
      { lines: ['Continued'], continuation: true },
      { lines: ['Last'], continuation: false }
    ]
  });
});

test('Pokemon three-line descriptions use a silent continuation after the second NEXT tag', () => {
  assert.deepEqual(parsePokemonBlock(
    ['["pokedex"] = "Se hipnotisa<NEXT>para poder se<NEXT>teletransportar",'],
    0,
    'lua'
  ), {
    blockName: 'pokedex',
    windows: [
      { lines: ['Se hipnotisa', 'para poder se'], continuation: false },
      { lines: ['teletransportar'], continuation: true, continuationArrow: false }
    ]
  });
});

test('Pokemon Lua parser exposes the quoted value range for safe edits', () => {
  const entry = findPokemonLuaEntry(
    ['["example"] = "First\\nSecond",'],
    0
  );

  assert.deepEqual(entry, {
    blockName: 'example',
    sourceText: 'First\\nSecond',
    contentStart: 15,
    contentEnd: 28,
    lineNumber: 0
  });
});

test('Pokemon FRLG Lua parser reads escaped lines and page breaks', () => {
  assert.deepEqual(parsePokemonFrlgBlock(
    ['  ["g3:08172255"] = "First line\\\\nSecond line\\\\pNext page",'],
    0,
    'lua'
  ), {
    blockName: 'g3:08172255',
    windows: [
      { lines: ['First line', 'Second line'], continuation: false },
      { lines: ['Next page'], continuation: false }
    ]
  });
});

test('Pokemon FRLG parser ignores unsupported backslash control markers in text', () => {
  assert.deepEqual(parsePokemonFrlgBlock(
    ['["g3:0817faba"] = "Sinto muito!\\\\Sinto muito!",'],
    0,
    'lua'
  ), {
    blockName: 'g3:0817faba',
    windows: [{ lines: ['Sinto muito!Sinto muito!'], continuation: false }]
  });
});

test('Pokemon FRLG XML parser resolves the string under the cursor and decodes entities', () => {
  assert.deepEqual(parsePokemonFrlgBlock(
    [
      '<strings>',
      '  <string id="1516117">A &amp; B\\nLinha 2\\n\\nNova &lt;janela&gt;</string>',
      '</strings>'
    ],
    1,
    'xml'
  ), {
    blockName: '1516117',
    windows: [
      { lines: ['A & B', 'Linha 2'], continuation: false },
      { lines: ['Nova <janela>'], continuation: false }
    ]
  });
});

test('Pokemon FRLG C parser joins adjacent strings and parses game control tags', () => {
  const lines = [
    'const u8 gText_Example[] = _("Primeira linha\\n"',
    '    "Segunda linha\\p"',
    '    "Nova janela\\lContinuação$");'
  ];

  assert.deepEqual(parsePokemonFrlgBlock(lines, 1, 'c'), {
    blockName: 'gText_Example',
    windows: [
      { lines: ['Primeira linha', 'Segunda linha'], continuation: false },
      { lines: ['Nova janela'], continuation: false },
      { lines: ['Continuação'], continuation: true }
    ]
  });
});

test('Pokemon FRLG Lua page breaks start a new dialogue window', () => {
  assert.deepEqual(parsePokemonFrlgBlock(
    ['["g3:08172255"] = "Primeira página\\\\pSegunda página",'],
    0,
    'lua'
  ), {
    blockName: 'g3:08172255',
    windows: [
      { lines: ['Primeira página'], continuation: false },
      { lines: ['Segunda página'], continuation: false }
    ]
  });
});

test('Pokemon FRLG Lua line pause ends the line and continues the same window', () => {
  const dialog = parsePokemonFrlgBlock(
    ['["g3:08172255"] = "Tem um vulcão enorme nesta ilha.\\\\pEle não entra em erupção faz tempo,\\\\nentão por que não aproveitar e\\\\lfazer uma caminhada?",'],
    0,
    'lua'
  );
  assert.equal(dialog.windows.some((window) => window.invalidLineBreak === true), false);
  assert.deepEqual(dialog, {
    blockName: 'g3:08172255',
    windows: [
      { lines: ['Tem um vulcão enorme nesta ilha.'], continuation: false },
      { lines: ['Ele não entra em erupção faz tempo,', 'então por que não aproveitar e'], continuation: false },
      { lines: ['fazer uma caminhada?'], continuation: true }
    ]
  });
  assert.deepEqual(getPokemonFrlgPreviewSize(dialog.windows, 1), { width: 240, height: 112 });
  assert.equal(getPokemonFrlgContinuationTop(2), 8);
  assert.equal(getPokemonFrlgContinuationTop(3), 24);
});

test('Pokemon FRLG Lua parser rejects non-FRLG Lua entries', () => {
  assert.deepEqual(parsePokemonFrlgBlock(
    ['["example"] = "Text",'],
    0,
    'lua'
  ), { blockName: null, windows: [] });
});

test('Pokemon parsers treat NEXT as a line break and form feed as a continuation', () => {
  assert.deepEqual(parsePokemonBlock(
    ['Text_Example:', '  text "First<NEXT>Second\\fContinued"', '  done'],
    1,
    'asm'
  ), {
    blockName: 'Text_Example',
    windows: [
      { lines: ['First', 'Second'], continuation: false },
      { lines: ['Continued'], continuation: true }
    ]
  });

  assert.deepEqual(parsePokemonBlock(
    ['["example"] = "First<NEXT>Second\\fContinued",'],
    0,
    'lua'
  ), {
    blockName: 'example',
    windows: [
      { lines: ['First', 'Second'], continuation: false },
      { lines: ['Continued'], continuation: true }
    ]
  });
});

test('Pokemon Gen 2 character map uses the Portuguese font coordinates', () => {
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['\u00C9'], { x: 8, y: 4 });
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['\u00E9'], { x: 10, y: 4 });
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['!'], { x: 7, y: 6 });
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['9'], { x: 15, y: 7 });
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['\u00C7'], { x: 14, y: 4 });
  assert.deepEqual(POKEMON_GEN2_CHAR_MAP['\u00E7'], { x: 15, y: 4 });
});

test('Pokemon FRLG character map uses the atlas glyph IDs and VWF advances', () => {
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP[' '], { index: 0, width: 6 });
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP['é'], { index: 27, width: 6 });
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP['Í'], { index: 90, width: 6 });
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP['i'], { index: 221, width: 4 });
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP['W'], { index: 209, width: 6 });
});

test('Pokemon RSE character map uses the Gen 3 atlas glyph IDs and per-font advances', () => {
  assert.deepEqual(POKEMON_GEN3_RSE_CHAR_MAP[' '], { index: 0, width: 6 });
  assert.deepEqual(POKEMON_GEN3_RSE_CHAR_MAP['A'], { index: 187, width: 6 });
  assert.equal(getPokemonGen3RseGlyphWidth(0, 'normal'), 3);
  assert.equal(getPokemonGen3RseGlyphWidth(187, 'small'), 5);
  assert.equal(getPokemonGen3RseGlyphWidth(45, 'short'), 8);
  assert.equal(getPokemonGen3RseGlyphWidth(16, 'narrow'), 8);
  assert.equal(getPokemonGen3RseGlyphWidth(53, 'smallNarrow'), 0);
});

test('Pokemon RSE tilde vowels use the corresponding base-letter widths in every font', () => {
  const fontTypes = ['normal', 'small', 'short', 'narrow', 'smallNarrow'] as const;
  const accentedToBase = [['Ã', 'A'], ['Õ', 'O'], ['ã', 'a'], ['õ', 'o']] as const;

  for (const fontType of fontTypes) {
    for (const [accented, base] of accentedToBase) {
      const accentedGlyph = POKEMON_GEN3_RSE_CHAR_MAP[accented];
      const baseGlyph = POKEMON_GEN3_RSE_CHAR_MAP[base];
      assert.equal(
        getPokemonGen3RseGlyphWidth(accentedGlyph.index, fontType),
        getPokemonGen3RseGlyphWidth(baseGlyph.index, fontType),
        `${accented} should use the ${base} width in ${fontType}`
      );
    }
  }
});

test('Pokemon RSE preview uses the same window dimensions and continuation geometry as FRLG', () => {
  const windows = [
    { lines: ['First'], continuation: false },
    { lines: ['Second'], continuation: false },
    { lines: ['Continued', 'Next'], continuation: true }
  ];

  assert.deepEqual(getPokemonRsePreviewSize(windows, 1), { width: 240, height: 112 });
  assert.deepEqual(getPokemonRsePreviewSize(windows, 2), { width: 480, height: 224 });
  assert.equal(getPokemonRseContinuationTop(2), 8);
});

test('Pokemon FRLG small font uses the provided glyph advances', () => {
  assert.equal(getPokemonGen3FrlgGlyphWidth(0, 'small'), 5);
  assert.equal(getPokemonGen3FrlgGlyphWidth(9, 'small'), 4);
  assert.equal(getPokemonGen3FrlgGlyphWidth(37, 'small'), 6);
  assert.equal(getPokemonGen3FrlgGlyphWidth(45, 'small'), 7);
  assert.equal(getPokemonGen3FrlgGlyphWidth(187, 'small'), 5);
  assert.equal(getPokemonGen3FrlgGlyphWidth(202, 'small'), 5);
  assert.equal(getPokemonGen3FrlgGlyphWidth(83, 'small'), 8);
  assert.equal(getPokemonGen3FrlgGlyphWidth(187, 'normal'), 6);
});

test('Pokemon FRLG extra-small font uses the custom glyph advances', () => {
  assert.equal(getPokemonGen3FrlgGlyphWidth(0, 'extraSmall'), 4);
  assert.equal(getPokemonGen3FrlgGlyphWidth(16, 'extraSmall'), 5);
  assert.equal(getPokemonGen3FrlgGlyphWidth(111, 'extraSmall'), 3);
  assert.equal(getPokemonGen3FrlgGlyphWidth(171, 'extraSmall'), 2);
  assert.equal(getPokemonGen3FrlgGlyphWidth(187, 'extraSmall'), 4);
  assert.equal(getPokemonGen3FrlgGlyphWidth(261, 'extraSmall'), 9);
});

test('Pokemon FRLG preview substitutes player, rival, and masculine grammatical variants', () => {
  assert.equal(
    normalizeFrlgVariables(
      '{PLAYER} {RIVAL} {01} {06} {bom_boa} {eu_ua} {o_a} {O_A} {a} {A} {STR_VAR_1} {STR_VAR_2} {STR_VAR_3} {05}'
    ),
    'RED GREEN RED GREEN bom eu o O   1 2 3 05'
  );
});

test('Pokemon Gen 3 replacement patterns substitute names and string variables', () => {
  assert.equal(
    normalizePokemonGen3Variables('{PLAYER} {RIVAL} {01} {06} {STR_VAR_1} {STR_VAR_2} {STR_VAR_3}'),
    'RED GREEN RED GREEN 1 2 3'
  );
  assert.equal(
    normalizePokemonGen3Variables('{PLAYER} {RIVAL} {STR_VAR_1} {STR_VAR_2} {STR_VAR_3}', {
      playerName: 'BRENDAN',
      rivalName: 'WALLY',
      stringVar1: 'MAY',
      stringVar2: 'ROXANNE',
      stringVar3: 'BRAWLY'
    }),
    'BRENDAN WALLY MAY ROXANNE BRAWLY'
  );
});

test('Pokemon Gen 3 replacement patterns resolve gendered variants and PKMN glyphs', () => {
  assert.equal(
    normalizePokemonGen3Variables('{bom_boa} {o_a} {A}', undefined, 'male'),
    'bom o '
  );
  assert.equal(
    normalizePokemonGen3Variables('{bom_boa} {o_a} {A}', undefined, 'female'),
    'boa a A'
  );
  assert.equal(normalizePokemonGen3Variables('{PKMN}'), FRLG_PKMN_GLYPHS);
});

test('Pokemon Gen 3 masculine-only o tags are hidden for female characters', () => {
  assert.equal(
    normalizePokemonGen3Variables('{o} {O}', undefined, 'male'),
    'o O'
  );
  assert.equal(
    normalizePokemonGen3Variables('{o} {O}', undefined, 'female'),
    ' '
  );
});

test('Pokemon Gen 1/2 preview resolves the Gen 3 gender tags', () => {
  assert.equal(
    normalizePokemonGenderedText('{bom_boa} {eu_ua} {o_a} {O_A} {a} {A} {o} {O}', 'male'),
    'bom eu o O   o O'
  );
  assert.equal(
    normalizePokemonGenderedText('{bom_boa} {eu_ua} {o_a} {O_A} {a} {A} {o} {O}', 'female'),
    'boa ua a A a A  '
  );
});

test('Pokemon Gen 1/2 preview preserves replacement tags for the replacement pass', () => {
  assert.equal(
    normalizeText(normalizePokemonGenderedText('{PLAYER} {STRBUF} {bom_boa}', 'male'), {
      pokemonName: 'POKÉ',
      playerName: 'WWWWWWW',
      rivalName: 'Blue',
      stringBuffer: 'ITEM',
      number: '10'
    }),
    'WWWWWWW ITEM bom'
  );
});

test('Pokemon FRLG preview renders the PKMN tag using the PkMn font glyphs', () => {
  const normalized = normalizeFrlgVariables('Catch {PKMN}!');
  assert.equal(normalized, `Catch ${FRLG_PKMN_GLYPHS}!`);
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP[FRLG_PK_GLYPH], { index: 83, width: 8 });
  assert.deepEqual(POKEMON_GEN3_FRLG_CHAR_MAP[FRLG_MN_GLYPH], { index: 84, width: 8 });
});

test('Pokemon FRLG preview substitutes feminine grammatical variants and custom names', () => {
  assert.equal(
    normalizeFrlgVariables(
      '{PLAYER} {RIVAL} {STR_VAR_1} {STR_VAR_2} {STR_VAR_3} {bom_boa} {eu_ua} {o_a} {O_A} {a} {A}',
      {
        playerName: 'LEAF',
        rivalName: 'BLUE',
        stringVar1: 'BULBASAUR',
        stringVar2: 'IVYSAUR',
        stringVar3: 'VENUSAUR'
      },
      'female'
    ),
    'LEAF BLUE BULBASAUR IVYSAUR VENUSAUR boa ua a A a A'
  );
});

test('Pokemon FRLG font tags override the selected font until another font tag appears', () => {
  const result = getPokemonFrlgTextRuns(
    'Default{FONT_NORMAL}Normal{FONT_NORMAL_NARROW}Small{FONT_SMALL}Extra small',
    'extraSmall'
  );

  assert.deepEqual(result, {
    runs: [
      { text: 'Default', fontType: 'extraSmall' },
      { text: 'Normal', fontType: 'normal' },
      { text: 'Small', fontType: 'small' },
      { text: 'Extra small', fontType: 'extraSmall' }
    ],
    fontType: 'extraSmall'
  });
});

test('Pokemon FRLG font tags are case-insensitive, hidden, and can affect later lines', () => {
  const firstLine = getPokemonFrlgTextRuns('Text{font_normal_narrow}', 'normal');
  const secondLine = getPokemonFrlgTextRuns('continues', firstLine.fontType);

  assert.deepEqual(firstLine.runs, [{ text: 'Text', fontType: 'normal' }]);
  assert.deepEqual(secondLine.runs, [{ text: 'continues', fontType: 'small' }]);
  assert.equal(normalizeFrlgVariables('{FONT_NORMAL}Text{FONT_SMALL}'), 'Text');
});

test('Pokemon text normalization replaces game variables with preview placeholders', () => {
  assert.equal(
    normalizeText('#MON {PLAYER} <PLAYER> {RIVAL} <RIVAL> {STRBUF} {TARGET} {USER} {ENEMY} <STRBUF> %s {NUM} <NUM> %d'),
    'POK\u00E9MON NmJogad NmJogad Blue Blue ItemOuPok\u00E9mo ItemOuPok\u00E9mo ItemOuPok\u00E9mo ItemOuPok\u00E9mo ItemOuPok\u00E9mo ItemOuPok\u00E9mo 10 10 10'
  );
});

test('Pokemon text normalization uses custom replacement values', () => {
  assert.equal(
    normalizeText('# {PLAYER} %s %d', {
      pokemonName: 'Pikachu',
      playerName: 'Red',
      rivalName: 'Blue',
      stringBuffer: 'Potion',
      number: '25'
    }),
    'Pikachu Red Potion 25'
  );
});

test('Pokemon text normalization converts PKMN control tags to PkMn', () => {
  assert.equal(normalizeText('Catch <PK><MN>!'), 'Catch PkMn!');
});

test('Pokemon prompt tag displays a downward chevron', () => {
  const normalized = normalizeTextWithHighlights('Aperte {PROMPT}');

  assert.equal(normalized.text, 'Aperte \u2304');
  assert.equal(normalized.prompts.at(-1), true);
  assert.equal(normalized.highlighted.at(-1), false);
});

test('Pokemon Auto-Adjust removes old line markers and retains paragraph blocks', () => {
  const result = autoAdjustPokemonLuaText(
    'ABCDE\\nFG\\011HI\\012JKL',
    { pokemonName: 'POK\u00E9', playerName: 'NmJogad', rivalName: 'Silver', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    3
  );

  assert.equal(result, 'ABC\\nDE\\011FG\\011HI\\012JKL');
});

test('Pokemon Auto-Adjust preserves both line-break tags in three-line entries', () => {
  const measure = (runs: { text: string }[]) =>
    runs.reduce((width, run) => width + Array.from(run.text).length, 0);
  const replacements = {
    pokemonName: 'POK\u00E9',
    playerName: 'NmJogad',
    rivalName: 'Blue',
    stringBuffer: 'Item',
    number: '10'
  };

  assert.equal(
    autoAdjustPokemonLuaText('AB<NEXT>CD<NEXT>EF', replacements, measure, 2),
    'AB<NEXT>CD<NEXT>EF'
  );
  assert.equal(
    autoAdjustPokemonLuaText('AB\\nCD\\nEF', replacements, measure, 2),
    'AB\\nCD\\nEF'
  );
});

test('Pokemon VWF Auto-Adjust leaves a three-pixel safety margin', () => {
  assert.equal(getPokemonVwfSafeWidth(144), 141);
});

test('Pokemon VWF overflow warning compares actual content width against the safe width', () => {
  assert.equal(isPokemonLineOverflowing(60, 144, true), false);
  assert.equal(isPokemonLineOverflowing(141, 144, true), false);
  assert.equal(isPokemonLineOverflowing(142, 144, true), true);
  assert.equal(isPokemonLineOverflowing(120, 144, true, 2), false);
  assert.equal(isPokemonLineOverflowing(284, 144, true, 2), true);

  assert.equal(isPokemonLineOverflowing(145, 144, false), false);
  assert.equal(isPokemonLineOverflowing(146, 144, false), true);
});

test('Pokemon Auto-Adjust keeps spaces at old breaks and removes spaces at new breaks', () => {
  const result = autoAdjustPokemonLuaText(
    'Um #MON pode\\nser capaz de mover\\011isto.\\012Deseja usar a\\nSUPERFOR\u00C7A?',
    { pokemonName: 'POK\u00E9', playerName: 'NmJogad', rivalName: 'Blue', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    16
  );

  assert.equal(
    result,
    'Um #MON pode\\nser capaz de\\011mover isto.\\012Deseja usar a\\nSUPERFOR\u00C7A?'
  );
  assert.equal(/ (?=\\n|\\011)|(?:\\n|\\011) /.test(result), false);
});

test('Pokemon Auto-Adjust rejoins hyphenated words across all dialogue break tags', () => {
  const source = 'estres-\\nsada tra-\\012balho fi-\\011zemos';
  assert.equal(
    rejoinPokemonHyphenatedWords(source),
    'estressada trabalho fizemos'
  );
  assert.equal(
    autoAdjustPokemonLuaText(
      source,
      { pokemonName: 'POKÉ', playerName: 'PLAYER', rivalName: 'Silver', stringBuffer: 'ITEM', number: '10' },
      (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
      40
    ),
    'estressada trabalho fizemos'
  );
});

test('Pokemon Auto-Adjust preserves breaks between ellipsis-only lines', () => {
  const measure = (runs: { text: string }[]) =>
    runs.reduce((width, run) => width + Array.from(run.text).length, 0);
  const replacements = {
    pokemonName: 'POKÉ',
    playerName: 'PLAYER',
    rivalName: 'Silver',
    stringBuffer: 'ITEM',
    number: '10'
  };

  assert.equal(
    autoAdjustPokemonLuaText('Quem fala?\\012\u2026\u2026\\012\u2026\u2026', replacements, measure, 40),
    'Quem fala?\\012\u2026\u2026\\012\u2026\u2026'
  );
  assert.equal(
    autoAdjustPokemonLuaText('..\\n.\\011...', replacements, measure, 40),
    '..\\n.\\011...'
  );
});

test('Pokemon Auto-Adjust measures only the selected gender variant', () => {
  const replacements = {
    pokemonName: 'POKÉ',
    playerName: 'PLAYER',
    rivalName: 'Blue',
    stringBuffer: 'ITEM',
    number: '10'
  };
  const maleMeasurements: string[] = [];
  const maleMeasure = (runs: Array<{ text: string }>) => {
    const text = Array.from(runs, (run) => run.text).join('');
    maleMeasurements.push(text);
    return text.length;
  };
  const femaleMeasurements: string[] = [];
  const femaleMeasure = (runs: Array<{ text: string }>) => {
    const text = Array.from(runs, (run) => run.text).join('');
    femaleMeasurements.push(text);
    return text.length;
  };

  assert.equal(
    autoAdjustPokemonLuaText('{o_a} ABC', replacements, maleMeasure, 4, 'male'),
    '{o_a}\\nABC'
  );
  assert.ok(maleMeasurements.includes('o ABC'));
  assert.equal(
    autoAdjustPokemonLuaText('{o_a} ABC', replacements, femaleMeasure, 4, 'female'),
    '{o_a}\\nABC'
  );
  assert.ok(femaleMeasurements.includes('a ABC'));
});

test('Pokemon Auto-Adjust measures replacement values while preserving their tags', () => {
  const result = autoAdjustPokemonLuaText(
    'A{PLAYER}BCD',
    { pokemonName: 'POK\u00E9', playerName: 'Sam', rivalName: 'Blue', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    3
  );

  assert.equal(result, 'A\\n{PLAYER}\\011BCD');
});

test('Pokemon Auto-Adjust measures and preserves TARGET, USER, and ENEMY tags', () => {
  const result = autoAdjustPokemonLuaText(
    'A{TARGET}B{USER}C{ENEMY}',
    { pokemonName: 'POK\u00E9', playerName: 'NmJogad', rivalName: 'Blue', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    4
  );

  assert.equal(result, 'A\\n{TARGET}\\011B\\011{USER}\\011C\\011{ENEMY}');
});

test('Pokemon Auto-Adjust rejects unsupported Lua escapes instead of rewriting them', () => {
  assert.throws(
    () => autoAdjustPokemonLuaText(
      'Text\\xFF',
      { pokemonName: 'POK\u00E9', playerName: 'NmJogad', rivalName: 'Blue', stringBuffer: 'Item', number: '10' },
      (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
      10
    ),
    /Unsupported Lua escape sequence/
  );
});

test('Pokemon text normalization marks only replaced variables for highlighting', () => {
  const normalized = normalizeTextWithHighlights('Oi {PLAYER}! <STRBUF> #MON');
  assert.equal(normalized.text, 'Oi NmJogad! ItemOuPok\u00E9mo POK\u00E9MON');
  assert.deepEqual(normalized.highlighted.slice(0, 3), [false, false, false]);
  assert.equal(normalized.highlighted.slice(3, 10).every(Boolean), true);
  assert.deepEqual(normalized.highlighted.slice(10, 12), [false, false]);
  assert.equal(normalized.highlighted.slice(12, 24).every(Boolean), true);
  assert.equal(normalized.highlighted.slice(24).every((value) => !value), true);
});

test('Pokemon preview reserves its full scaled height for following controls', () => {
  const windows = [
    { lines: ['First', 'Second'], continuation: false },
    { lines: ['Continued'], continuation: true },
    { lines: ['New paragraph'], continuation: false }
  ];

  assert.deepEqual(getPokemonPreviewSize(windows, 1), { width: 160, height: 112 });
  assert.deepEqual(getPokemonPreviewSize(windows, 1.5), { width: 240, height: 168 });
  assert.deepEqual(getPokemonPreviewSize(windows, 2), { width: 320, height: 224 });
});

test('Pokemon FRLG preview reserves the scaled 240-pixel window geometry', () => {
  const normalWindow = [
    { lines: ['First', 'Second'], continuation: false }
  ];
  const windows = [
    { lines: ['First', 'Second'], continuation: false },
    { lines: ['Next page'], continuation: true }
  ];

  assert.deepEqual(getPokemonFrlgPreviewSize(normalWindow, 1), { width: 240, height: 48 });
  assert.deepEqual(getPokemonFrlgPreviewSize(normalWindow, 1.5), { width: 360, height: 72 });
  assert.deepEqual(getPokemonFrlgPreviewSize(normalWindow, 2), { width: 480, height: 96 });
  assert.deepEqual(getPokemonFrlgPreviewSize(windows, 1), { width: 240, height: 64 });
  assert.deepEqual(getPokemonFrlgPreviewSize(windows, 2), { width: 480, height: 128 });
});
