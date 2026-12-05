import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCastlevaniaBlock } from '../src/parsers/castlevania';
import { parseMetroidBlock } from '../src/parsers/metroid';
import { parseMmbnBlock } from '../src/parsers/mmbn';
import { findPokemonLuaEntry, parsePokemonBlock } from '../src/parsers/pokemon';
import { POKEMON_GEN2_CHAR_MAP } from '../webview/charmaps/pokemon/gen2';
import { getPokemonPreviewSize, normalizeText, normalizeTextWithHighlights } from '../webview/components/Preview/PokemonPreview';
import {
  autoAdjustPokemonLuaText,
  getPokemonVwfSafeWidth,
  isPokemonLineOverflowing
} from '../webview/utils/pokemonAutoAdjust';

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

test('Pokemon text normalization replaces game variables with preview placeholders', () => {
  assert.equal(
    normalizeText('#MON {PLAYER} <PLAYER> {STRBUF} <STRBUF> %s {NUM} <NUM> %d'),
    'POK\u00E9MON NmJogad NmJogad ItemOuPok\u00E9mo ItemOuPok\u00E9mo ItemOuPok\u00E9mo 10 10 10'
  );
});

test('Pokemon text normalization uses custom replacement values', () => {
  assert.equal(
    normalizeText('# {PLAYER} %s %d', {
      pokemonName: 'Pikachu',
      playerName: 'Red',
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
    { pokemonName: 'POK\u00E9', playerName: 'NmJogad', stringBuffer: 'Item', number: '10' },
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
    { pokemonName: 'POK\u00E9', playerName: 'NmJogad', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    16
  );

  assert.equal(
    result,
    'Um #MON pode\\nser capaz de\\011mover isto.\\012Deseja usar a\\nSUPERFOR\u00C7A?'
  );
  assert.equal(/ (?=\\n|\\011)|(?:\\n|\\011) /.test(result), false);
});

test('Pokemon Auto-Adjust measures replacement values while preserving their tags', () => {
  const result = autoAdjustPokemonLuaText(
    'A{PLAYER}BCD',
    { pokemonName: 'POK\u00E9', playerName: 'Sam', stringBuffer: 'Item', number: '10' },
    (runs) => runs.reduce((width, run) => width + Array.from(run.text).length, 0),
    3
  );

  assert.equal(result, 'A\\n{PLAYER}\\011BCD');
});

test('Pokemon Auto-Adjust rejects unsupported Lua escapes instead of rewriting them', () => {
  assert.throws(
    () => autoAdjustPokemonLuaText(
      'Text\\xFF',
      { pokemonName: 'POK\u00E9', playerName: 'NmJogad', stringBuffer: 'Item', number: '10' },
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
  assert.deepEqual(getPokemonPreviewSize(windows, 2), { width: 320, height: 224 });
});
