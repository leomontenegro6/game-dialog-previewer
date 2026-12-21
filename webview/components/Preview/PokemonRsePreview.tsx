import React from 'react';
import type {
  PokemonRseFontType,
  PokemonRseGender,
  PokemonRseReplacementPatterns,
  PokemonWindow
} from '../../../src/types';
import {
  POKEMON_GEN3_RSE_CHAR_MAP,
  getPokemonGen3RseGlyphWidth
} from '../../charmaps/pokemon/gen3Rse';
import { getPokemonAssetUri } from '../../utils/spriteUtils';
import {
  DEFAULT_POKEMON_GEN3_REPLACEMENTS,
  normalizePokemonGen3Variables
} from '../../utils/pokemonGen3Text';

const WINDOW_WIDTH = 240;
const CONTENT_WIDTH = 208;
const LINE_HEIGHT = 16;
const BASE_BODY_HEIGHT = 16;
const EXTRA_CONTINUATION_HEIGHT = 16;

const fontFiles: Record<PokemonRseFontType, string> = {
  normal: 'font_normal.png',
  small: 'font_small.png',
  short: 'font_short.png',
  narrow: 'font_narrow.png',
  smallNarrow: 'font_small_narrow.png'
};

function getPokemonRseTextWidth(
  text: string,
  fontType: PokemonRseFontType,
  replacements: PokemonRseReplacementPatterns,
  gender: PokemonRseGender
): number {
  return Array.from(normalizePokemonGen3Variables(text, replacements, gender)).reduce((width, character) => {
    const glyph = POKEMON_GEN3_RSE_CHAR_MAP[character];
    return width + (glyph ? getPokemonGen3RseGlyphWidth(glyph.index, fontType) : 8);
  }, 0);
}

function getPokemonRseBodyHeight(lineCount: number): number {
  return BASE_BODY_HEIGHT + Math.max(0, lineCount - 2) * EXTRA_CONTINUATION_HEIGHT;
}

function getPokemonRseContinuationTop(precedingLineCount: number): number {
  return ((precedingLineCount - 1) * LINE_HEIGHT) - 8;
}

export function getPokemonRsePreviewSize(
  windows: PokemonWindow[],
  zoom: number
): { width: number; height: number } {
  let height = 0;
  let groupLineCount = 0;

  for (const window of windows) {
    if (!window.continuation && groupLineCount > 0) {
      height += 32 + getPokemonRseBodyHeight(groupLineCount);
      groupLineCount = 0;
    }
    groupLineCount += window.lines.length;
  }
  if (groupLineCount > 0) {
    height += 32 + getPokemonRseBodyHeight(groupLineCount);
  }

  return { width: WINDOW_WIDTH * zoom, height: height * zoom };
}

const PokemonRseLine: React.FC<{
  text: string;
  fontType: PokemonRseFontType;
  replacements: PokemonRseReplacementPatterns;
  gender: PokemonRseGender;
}> = ({ text, fontType, replacements, gender }) => (
  <div className="pokemon-line pokemon-rse-line">
    {Array.from(normalizePokemonGen3Variables(text, replacements, gender)).map((character, characterIndex) => {
      const glyph = POKEMON_GEN3_RSE_CHAR_MAP[character];
      const fontUri = glyph
        ? getPokemonAssetUri(fontFiles[fontType], 'gen3_rse')
        : undefined;
      const x = glyph ? (glyph.index % 16) * 16 : 0;
      const y = glyph ? Math.floor(glyph.index / 16) * 16 : 0;

      return (
        <span
          className={`pokemon-rse-glyph${glyph ? '' : ' pokemon-rse-text-fallback'}`}
          key={`${character}-${characterIndex}`}
          style={{
            width: `${glyph ? getPokemonGen3RseGlyphWidth(glyph.index, fontType) : 8}px`,
            backgroundPosition: glyph ? `-${x}px -${y}px` : undefined,
            backgroundImage: fontUri ? `url("${fontUri}")` : 'none'
          }}
        >
          {glyph ? null : character}
        </span>
      );
    })}
  </div>
);

function groupWindows(windows: PokemonWindow[]): PokemonWindow[][] {
  return windows.reduce<PokemonWindow[][]>((groups, window) => {
    if (!window.continuation || groups.length === 0) {
      groups.push([window]);
    } else {
      groups[groups.length - 1].push(window);
    }
    return groups;
  }, []);
}

const PokemonRseWindow: React.FC<{
  windows: PokemonWindow[];
  fontType: PokemonRseFontType;
  replacements: PokemonRseReplacementPatterns;
  gender: PokemonRseGender;
}> = ({ windows, fontType, replacements, gender }) => {
  const lineCount = windows.reduce((count, window) => count + window.lines.length, 0);
  const bodyHeight = getPokemonRseBodyHeight(lineCount);
  const invalidLineBreak = windows.some((window) => window.invalidLineBreak || window.lines.length > 2);
  const overflow = windows.some((window) => window.lines.some((line) => (
    getPokemonRseTextWidth(line, fontType, replacements, gender) > CONTENT_WIDTH
  )));
  let precedingLineCount = 0;

  return (
    <div className={`pokemon-window pokemon-rse-window${overflow ? ' pokemon-window-overflow-right' : ''}${invalidLineBreak ? ' pokemon-window-invalid-break' : ''}`}>
      <div
        className="pokemon-window-start"
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_start.png', 'gen3_rse')}")` }}
      />
      <div className="pokemon-window-body" style={{ height: `${bodyHeight}px` }}>
        {windows.map((window, windowIndex) => {
          const continuationTop = getPokemonRseContinuationTop(precedingLineCount);
          precedingLineCount += window.lines.length;
          return (
            <React.Fragment key={windowIndex}>
              {windowIndex > 0 && (
                <div className="pokemon-continuation pokemon-rse-continuation" style={{ top: `${continuationTop}px` }}>
                  {'\u25BC'}
                </div>
              )}
              {window.lines.map((line, lineIndex) => (
                <PokemonRseLine
                  text={line}
                  fontType={fontType}
                  replacements={replacements}
                  gender={gender}
                  key={`${windowIndex}-${lineIndex}`}
                />
              ))}
            </React.Fragment>
          );
        })}
      </div>
      <div
        className="pokemon-window-end"
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_end.png', 'gen3_rse')}")` }}
      />
    </div>
  );
};

export const PokemonRsePreview: React.FC<{
  windows: PokemonWindow[];
  zoom: number;
  fontType: PokemonRseFontType;
  replacements?: PokemonRseReplacementPatterns;
  gender?: PokemonRseGender;
}> = ({
  windows,
  zoom,
  fontType,
  replacements = DEFAULT_POKEMON_GEN3_REPLACEMENTS,
  gender = 'male'
}) => {
  const previewSize = getPokemonRsePreviewSize(windows, zoom);

  return (
    <div className="pokemon-preview-frame" data-zoom={zoom} style={previewSize}>
      <div
        className="pokemon-preview pokemon-rse-preview"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
      >
        {groupWindows(windows).map((group, index) => (
          <PokemonRseWindow
            windows={group}
            fontType={fontType}
            replacements={replacements}
            gender={gender}
            key={index}
          />
        ))}
      </div>
    </div>
  );
};

export { getPokemonRseContinuationTop };
