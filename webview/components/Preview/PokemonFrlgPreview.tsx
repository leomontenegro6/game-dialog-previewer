import React from 'react';
import type {
  PokemonFrlgGender,
  PokemonFrlgFontType,
  PokemonFrlgReplacementPatterns,
  PokemonWindow
} from '../../../src/types';
import {
  FRLG_MN_GLYPH,
  FRLG_PK_GLYPH,
  POKEMON_GEN3_FRLG_CHAR_MAP,
  getPokemonGen3FrlgGlyphWidth
} from '../../charmaps/pokemon/gen3Frlg';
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

function getPokemonFrlgBodyHeight(lineCount: number): number {
  return BASE_BODY_HEIGHT + Math.max(0, lineCount - 2) * EXTRA_CONTINUATION_HEIGHT;
}

function getPokemonFrlgContinuationTop(precedingLineCount: number): number {
  return ((precedingLineCount - 1) * LINE_HEIGHT) - 8;
}

function getPokemonFrlgPreviewSize(windows: PokemonWindow[], zoom: number): { width: number; height: number } {
  let height = 0;
  let groupLineCount = 0;

  for (const window of windows) {
    if (!window.continuation && groupLineCount > 0) {
      height += 32 + getPokemonFrlgBodyHeight(groupLineCount);
      groupLineCount = 0;
    }
    groupLineCount += window.lines.length;
  }
  if (groupLineCount > 0) {
    height += 32 + getPokemonFrlgBodyHeight(groupLineCount);
  }

  return { width: WINDOW_WIDTH * zoom, height: height * zoom };
}

export interface PokemonFrlgTextRun {
  text: string;
  fontType: PokemonFrlgFontType;
}

export function getPokemonFrlgTextRuns(
  text: string,
  fontType: PokemonFrlgFontType,
  replacements: PokemonFrlgReplacementPatterns = DEFAULT_POKEMON_GEN3_REPLACEMENTS,
  gender: PokemonFrlgGender = 'male'
): { runs: PokemonFrlgTextRun[]; fontType: PokemonFrlgFontType } {
  const runs: PokemonFrlgTextRun[] = [];
  let currentFontType = fontType;

  for (const token of text.match(/\{[^{}]*\}|[^{}]+/g) ?? []) {
    if (token.startsWith('{') && token.endsWith('}')) {
      const tag = token.slice(1, -1).toLowerCase();
      if (tag === 'font_normal') {
        currentFontType = 'normal';
        continue;
      }
      if (tag === 'font_normal_narrow') {
        currentFontType = 'small';
        continue;
      }
      if (tag === 'font_small') {
        currentFontType = 'extraSmall';
        continue;
      }
    }

    const normalizedText = normalizePokemonGen3Variables(token, replacements, gender);
    if (!normalizedText) {
      continue;
    }

    const previousRun = runs[runs.length - 1];
    if (previousRun?.fontType === currentFontType) {
      previousRun.text += normalizedText;
    } else {
      runs.push({ text: normalizedText, fontType: currentFontType });
    }
  }

  return { runs, fontType: currentFontType };
}

export function normalizeFrlgVariables(
  text: string,
  replacements: PokemonFrlgReplacementPatterns = {
    playerName: 'RED',
    rivalName: 'GREEN',
    stringVar1: '1',
    stringVar2: '2',
    stringVar3: '3'
  },
  gender: PokemonFrlgGender = 'male'
): string {
  return normalizePokemonGen3Variables(text, replacements, gender);
}

function getFrlgTextWidth(runs: PokemonFrlgTextRun[]): number {
  return runs.reduce((totalWidth, run) => totalWidth + Array.from(run.text).reduce((runWidth, character) => (
    runWidth + (POKEMON_GEN3_FRLG_CHAR_MAP[character]
      ? getPokemonGen3FrlgGlyphWidth(POKEMON_GEN3_FRLG_CHAR_MAP[character].index, run.fontType)
      : 8)
  ), 0), 0);
}

const PokemonFrlgLine: React.FC<{
  runs: PokemonFrlgTextRun[];
}> = ({ runs }) => (
  <div className="pokemon-line pokemon-frlg-line">
    {runs.flatMap((run, runIndex) => Array.from(run.text).map((character, characterIndex) => {
        const glyph = POKEMON_GEN3_FRLG_CHAR_MAP[character];
        const x = glyph ? (glyph.index % 16) * 16 : 0;
        const y = glyph ? Math.floor(glyph.index / 16) * 16 : 0;
        const fontUri = glyph
          ? getPokemonAssetUri(
            run.fontType === 'normal' ? 'font.png' : run.fontType === 'small' ? 'font_small.png' : 'font_extrasmall.png',
            'gen3_frlg'
          )
          : undefined;
        const ariaLabel = character === FRLG_PK_GLYPH
          ? 'Pk'
          : character === FRLG_MN_GLYPH ? 'Mn' : character;

        return (
          <span
            className={`pokemon-frlg-glyph${glyph ? '' : ' pokemon-frlg-text-fallback'}`}
            key={`${runIndex}-${character}-${characterIndex}`}
            aria-label={ariaLabel}
            style={{
              width: `${glyph ? getPokemonGen3FrlgGlyphWidth(glyph.index, run.fontType) : 8}px`,
              backgroundPosition: glyph ? `-${x}px -${y}px` : undefined,
              backgroundImage: fontUri ? `url("${fontUri}")` : 'none'
            }}
          >
            {glyph ? null : character}
          </span>
        );
      }))}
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

const PokemonFrlgWindow: React.FC<{
  windows: PokemonWindow[];
  replacements: PokemonFrlgReplacementPatterns;
  gender: PokemonFrlgGender;
  fontType: PokemonFrlgFontType;
}> = ({ windows, replacements, gender, fontType }) => {
  const lineCount = windows.reduce((count, window) => count + window.lines.length, 0);
  const bodyHeight = getPokemonFrlgBodyHeight(lineCount);
  const invalidLineBreak = windows.some((window) => window.invalidLineBreak || window.lines.length > 2);
  let currentFontType = fontType;
  const linesWithRuns = windows.map((window) => window.lines.map((line) => {
    const result = getPokemonFrlgTextRuns(line, currentFontType, replacements, gender);
    currentFontType = result.fontType;
    return result.runs;
  }));
  const overflow = linesWithRuns.some((lines) => lines.some((runs) => getFrlgTextWidth(runs) > CONTENT_WIDTH));
  let precedingLineCount = 0;

  return (
    <div className={`pokemon-window pokemon-frlg-window${overflow ? ' pokemon-window-overflow-right' : ''}${invalidLineBreak ? ' pokemon-window-invalid-break' : ''}`}>
      <div
        className="pokemon-window-start"
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_start.png', 'gen3_frlg')}")` }}
      />
      <div className="pokemon-window-body" style={{ height: `${bodyHeight}px` }}>
        {windows.map((window, windowIndex) => {
          const continuationTop = getPokemonFrlgContinuationTop(precedingLineCount);
          precedingLineCount += window.lines.length;
          return (
            <React.Fragment key={windowIndex}>
              {windowIndex > 0 && (
                <div className="pokemon-continuation pokemon-frlg-continuation" style={{ top: `${continuationTop}px` }}>
                  {'\u25BC'}
                </div>
              )}
              {window.lines.map((_line, lineIndex) => (
                <PokemonFrlgLine
                  runs={linesWithRuns[windowIndex][lineIndex]}
                  key={`${windowIndex}-${lineIndex}`}
                />
              ))}
            </React.Fragment>
          );
        })}
      </div>
      <div
        className="pokemon-window-end"
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_end.png', 'gen3_frlg')}")` }}
      />
    </div>
  );
};

export const PokemonFrlgPreview: React.FC<{
  windows: PokemonWindow[];
  zoom: number;
  replacements: PokemonFrlgReplacementPatterns;
  gender: PokemonFrlgGender;
  fontType: PokemonFrlgFontType;
}> = ({ windows, zoom, replacements, gender, fontType }) => {
  const previewSize = getPokemonFrlgPreviewSize(windows, zoom);

  return (
    <div className="pokemon-preview-frame" data-zoom={zoom} style={previewSize}>
      <div
        className="pokemon-preview pokemon-frlg-preview"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
      >
        {groupWindows(windows).map((group, index) => (
          <PokemonFrlgWindow
            windows={group}
            replacements={replacements}
            gender={gender}
            fontType={fontType}
            key={index}
          />
        ))}
      </div>
    </div>
  );
};

export { CONTENT_WIDTH, getPokemonFrlgContinuationTop, getPokemonFrlgPreviewSize };
