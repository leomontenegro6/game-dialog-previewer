import React, { useEffect, useRef, useState } from 'react';
import type { PokemonGender, PokemonPreviewType, PokemonReplacementPatterns, PokemonWindow } from '../../../src/types';
import { POKEMON_GEN2_CHAR_MAP } from '../../charmaps/pokemon/gen2';
import { isPokemonLineOverflowing } from '../../utils/pokemonAutoAdjust';
import { normalizePokemonGenderedText } from '../../utils/pokemonGen3Text';
import { getPokemonAssetUri } from '../../utils/spriteUtils';

export interface NormalizedPokemonText {
  text: string;
  highlighted: boolean[];
  prompts: boolean[];
}

const defaultReplacements: PokemonReplacementPatterns = {
  pokemonName: 'POK\u00E9',
  playerName: 'NmJogad',
  rivalName: 'Blue',
  stringBuffer: 'ItemOuPok\u00E9mo',
  number: '10'
};

export function normalizeTextWithHighlights(
  text: string,
  replacements: PokemonReplacementPatterns = defaultReplacements
): NormalizedPokemonText {
  const pattern = /(\{PROMPT\})|(<PK><MN>)|#|(\{PLAYER\}|<PLAYER>)|(\{RIVAL\}|<RIVAL>)|(\{STRBUF\}|\{TARGET\}|\{USER\}|\{ENEMY\}|<STRBUF>|%s)|(\{NUM\}|<NUM>|%d)/gi;
  const parts: string[] = [];
  const highlighted: boolean[] = [];
  const prompts: boolean[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const append = (value: string, isHighlighted: boolean, isPrompt = false) => {
    parts.push(value);
    highlighted.push(...Array.from(value).map(() => isHighlighted));
    prompts.push(...Array.from(value).map(() => isPrompt));
  };

  while ((match = pattern.exec(text)) !== null) {
    append(text.slice(lastIndex, match.index), false);
    if (match[1]) {
      append('\u2304', false, true);
    } else if (match[2]) {
      append('PkMn', false);
    } else {
      const replacement = match[0] === '#'
        ? replacements.pokemonName
        : match[3]
          ? replacements.playerName
          : match[4]
            ? replacements.rivalName
            : match[5]
              ? replacements.stringBuffer
            : replacements.number;
      append(replacement, match[0] !== '#');
    }
    lastIndex = pattern.lastIndex;
  }

  append(text.slice(lastIndex), false);
  return { text: parts.join(''), highlighted, prompts };
}

export function normalizeText(
  text: string,
  replacements: PokemonReplacementPatterns = defaultReplacements
): string {
  return normalizeTextWithHighlights(text, replacements).text;
}

const PokemonLine: React.FC<{
  text: string;
  vwf: boolean;
  replacements: PokemonReplacementPatterns;
  gender: PokemonGender;
}> = ({ text, vwf, replacements, gender }) => {
  const normalized = normalizeTextWithHighlights(
    normalizePokemonGenderedText(text, gender),
    replacements
  );

  if (vwf) {
    const characters = Array.from(normalized.text);
    const parts: React.ReactNode[] = [];
    let segmentText = '';
    let segmentType: 'plain' | 'highlighted' | 'prompt' = 'plain';

    const flush = () => {
      if (segmentText) {
        if (segmentType === 'prompt') {
          for (let index = 0; index < Array.from(segmentText).length; index++) {
            parts.push(<span className="pokemon-prompt" aria-hidden="true" key={parts.length} />);
          }
        } else if (segmentType === 'highlighted') {
          parts.push(<span className="pokemon-vwf-placeholder" key={parts.length}>{segmentText}</span>);
        } else {
          parts.push(segmentText);
        }
        segmentText = '';
      }
    };

    characters.forEach((character, index) => {
      const characterType = normalized.prompts[index]
        ? 'prompt'
        : normalized.highlighted[index] ? 'highlighted' : 'plain';
      if (characterType !== segmentType) {
        flush();
        segmentType = characterType;
      }
      segmentText += character;
    });
    flush();

    return <div className="pokemon-line">{parts}</div>;
  }

  return (
    <div className="pokemon-line">
      {Array.from(normalized.text).map((character, index) => {
        if (normalized.prompts[index]) {
          return <span className="pokemon-char pokemon-prompt" aria-hidden="true" key={`prompt-${index}`} />;
        }

        const position = POKEMON_GEN2_CHAR_MAP[character];
        const highlighted = normalized.highlighted[index];

        const positionValue = position
          ? `${-(position.x * 8)}px ${-(position.y * 8)}px`
          : undefined;
        const fontUri = getPokemonAssetUri('font.png');

        return (
          <span
            className={`pokemon-char${highlighted ? ' pokemon-placeholder' : ''}`}
            key={`${character}-${index}`}
            style={{
              backgroundPosition: positionValue,
              backgroundImage: position && !highlighted ? `url("${fontUri}")` : 'none',
              maskImage: position && highlighted ? `url("${fontUri}")` : undefined,
              WebkitMaskImage: position && highlighted ? `url("${fontUri}")` : undefined,
              maskPosition: positionValue,
              WebkitMaskPosition: positionValue,
              maskRepeat: position && highlighted ? 'no-repeat' : undefined,
              WebkitMaskRepeat: position && highlighted ? 'no-repeat' : undefined
            }}
          />
        );
      })}
    </div>
  );
};

function groupPokemonWindows(windows: PokemonWindow[]): PokemonWindow[][] {
  return windows.reduce<PokemonWindow[][]>((groups, window) => {
    if (!window.continuation || groups.length === 0) {
      groups.push([window]);
    } else {
      groups[groups.length - 1].push(window);
    }

    return groups;
  }, []);
}

export function getPokemonPreviewSize(windows: PokemonWindow[], zoom: number): { width: number; height: number } {
  const height = groupPokemonWindows(windows).reduce((total, group) => {
    const lineCount = group.reduce((count, window) => count + window.lines.slice(0, 2).length, 0);
    const bodyHeight = Math.max(32, lineCount * 16);
    return total + 16 + bodyHeight;
  }, 0);

  return { width: 160 * zoom, height: height * zoom };
}

const PokemonWindow: React.FC<{
  windows: PokemonWindow[];
  vwf: boolean;
  replacements: PokemonReplacementPatterns;
  gender: PokemonGender;
}> = ({ windows, vwf, replacements, gender }) => {
  const lineCount = windows.reduce((count, window) => count + window.lines.slice(0, 2).length, 0);
  const bodyHeight = Math.max(32, lineCount * 16);
  const windowRef = useRef<HTMLDivElement>(null);
  const [overflowRight, setOverflowRight] = useState(false);
  const invalidLineBreak = windows.some((window, index) => {
    const maxLines = window.continuation ? 1 : 2;
    const isFirstContinuationSeparator = index === 1
      && window.continuation
      && windows[0].lines.length < 2;

    return window.invalidLineBreak
      || window.lines.length > maxLines
      || isFirstContinuationSeparator;
  });
  let precedingLineCount = 0;

  useEffect(() => {
    const body = windowRef.current?.querySelector<HTMLElement>('.pokemon-window-body');
    if (!body) {
      return;
    }

    const updateOverflow = () => {
      const overflowing = Array.from(body.querySelectorAll<HTMLElement>('.pokemon-line')).some((line) => {
        let contentWidth = line.scrollWidth;
        let scale = 1;
        if (vwf) {
          const range = document.createRange();
          range.selectNodeContents(line);
          contentWidth = range.getBoundingClientRect().width;
          scale = line.clientWidth > 0
            ? line.getBoundingClientRect().width / line.clientWidth
            : 1;
        }
        return isPokemonLineOverflowing(contentWidth, line.clientWidth, vwf, scale);
      });
      setOverflowRight(overflowing);
    };

    updateOverflow();
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(body);
    body.querySelectorAll('.pokemon-line').forEach((line) => observer.observe(line));
    void document.fonts?.ready.then(updateOverflow);

    return () => observer.disconnect();
  }, [vwf, windows]);

  return (
    <div
      ref={windowRef}
      className={`pokemon-window${overflowRight ? ' pokemon-window-overflow-right' : ''}${invalidLineBreak ? ' pokemon-window-invalid-break' : ''}`}
    >
      <div
        className="pokemon-window-start"
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_start.png')}")` }}
      />
      <div className="pokemon-window-body" style={{ height: `${bodyHeight}px` }}>
        {windows.map((window, windowIndex) => {
          const lines = window.lines.slice(0, 2);
          const continuationTop = (precedingLineCount * 16) - 8;
          precedingLineCount += lines.length;

          return (
            <React.Fragment key={windowIndex}>
              {windowIndex > 0 && window.continuationArrow !== false && (
                <div className="pokemon-continuation" style={{ top: `${continuationTop}px` }}>
                  {'\u25BC'}
                </div>
              )}
              {lines.map((line, lineIndex) => (
                <PokemonLine
                  text={line}
                  vwf={vwf}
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
        style={{ backgroundImage: `url("${getPokemonAssetUri('window_end.png')}")` }}
      />
    </div>
  );
};

export const PokemonPreview: React.FC<{
  windows: PokemonWindow[];
  previewType: PokemonPreviewType;
  zoom: number;
  replacements: PokemonReplacementPatterns;
  gender: PokemonGender;
}> = ({ windows, previewType, zoom, replacements, gender }) => {
  const vwf = previewType === 'pokemon_vwf_gen1recomp'
    || previewType === 'pokemon_gen2_vwf_asm'
    || previewType === 'pokemon_gen2_vwf_lua';
  const previewSize = getPokemonPreviewSize(windows, zoom);

  return (
    <div className="pokemon-preview-frame" data-zoom={zoom} style={previewSize}>
      <div
        className={`pokemon-preview${vwf ? ' pokemon-vwf-preview' : ''}`}
        style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
      >
        {groupPokemonWindows(windows).map((group, index) => (
          <PokemonWindow
            windows={group}
            vwf={vwf}
            replacements={replacements}
            gender={gender}
            key={index}
          />
        ))}
      </div>
    </div>
  );
};
