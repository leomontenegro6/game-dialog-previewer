import type { PokemonGender, PokemonReplacementPatterns } from '../../src/types';
import { normalizePokemonGenderedText } from './pokemonGen3Text';

export const POKEMON_VWF_SAFETY_MARGIN = 3;

export interface PokemonMeasureRun {
  text: string;
  prompt?: boolean;
}

interface TextAtom {
  source: string;
  runs: PokemonMeasureRun[];
  control?: 'line' | 'continuation' | 'paragraph';
  preserveBreak?: boolean;
}

function isSpaceAtom(atom: TextAtom | undefined): boolean {
  return atom?.source === ' ' && atom.runs.length === 1 && atom.runs[0].text === ' ';
}

function getAtomRuns(atoms: TextAtom[]): PokemonMeasureRun[] {
  return atoms.flatMap((atom) => atom.runs);
}

function trimLeadingSpaces(atoms: TextAtom[]): TextAtom[] {
  let first = 0;
  while (isSpaceAtom(atoms[first])) {
    first++;
  }
  return atoms.slice(first);
}

function isEllipsisOnlyLine(atoms: TextAtom[]): boolean {
  const text = atoms
    .filter((atom) => !atom.control)
    .map((atom) => atom.source)
    .join('');
  return text.length > 0 && /^[.\u2026\s]+$/u.test(text);
}

function preserveEllipsisOnlyBreaks(atoms: TextAtom[]): void {
  let segmentStart = 0;
  for (let index = 0; index < atoms.length; index++) {
    if (!atoms[index].control) {
      continue;
    }

    const nextBreak = atoms.findIndex((atom, nextIndex) => nextIndex > index && atom.control);
    const segmentEnd = nextBreak >= 0 ? nextBreak : atoms.length;
    if (
      isEllipsisOnlyLine(atoms.slice(segmentStart, index))
      && isEllipsisOnlyLine(atoms.slice(index + 1, segmentEnd))
    ) {
      atoms[index].preserveBreak = true;
    }
    segmentStart = index + 1;
  }
}

export interface PokemonTextMeasurer {
  maxWidth: number;
  measure: (runs: PokemonMeasureRun[]) => number;
  dispose: () => void;
}

export function getPokemonVwfSafeWidth(lineWidth: number): number {
  return lineWidth - POKEMON_VWF_SAFETY_MARGIN;
}

export function rejoinPokemonHyphenatedWords(source: string): string {
  return source.replace(/-(\\(?:011|012|n))/gi, '');
}

export function isPokemonLineOverflowing(
  contentWidth: number,
  lineWidth: number,
  vwf: boolean,
  scale = 1
): boolean {
  const measuredWidth = vwf ? contentWidth / scale : contentWidth;
  const maxAllowedWidth = vwf ? getPokemonVwfSafeWidth(lineWidth) : lineWidth + 1;
  return measuredWidth > maxAllowedWidth;
}

function tokenizeSource(
  source: string,
  replacements: PokemonReplacementPatterns,
  gender: PokemonGender
): TextAtom[] {
  const atoms: TextAtom[] = [];

  for (let index = 0; index < source.length;) {
    const remaining = source.slice(index);
    const escape = remaining.match(/^\\(011|012|n|f|\\|")/);
    if (escape) {
      const sourceText = escape[0];
      const escapeCode = escape[1];
      const control = escapeCode === '012'
        ? 'paragraph'
        : escapeCode === '011' || escapeCode === 'f'
          ? 'continuation'
          : escapeCode === 'n' ? 'line' : undefined;
      const displayText = escapeCode === '\\' ? '\\' : escapeCode === '"' ? '"' : '';
      atoms.push({
        source: sourceText,
        runs: displayText ? [{ text: displayText }] : [],
        control
      });
      index += sourceText.length;
      continue;
    }

    const nextTag = remaining.match(/^<NEXT>/i);
    if (nextTag) {
      atoms.push({ source: nextTag[0], runs: [], control: 'line' });
      index += nextTag[0].length;
      continue;
    }

    if (source[index] === '\\') {
      throw new Error(`Unsupported Lua escape sequence near "${remaining.slice(0, 8)}".`);
    }

    const replacementsByPattern: Array<{ pattern: RegExp; value: string; prompt?: boolean }> = [
      { pattern: /^\{PROMPT\}/i, value: '', prompt: true },
      { pattern: /^<PK><MN>/i, value: 'PkMn' },
      { pattern: /^\{PLAYER\}|^<PLAYER>/i, value: replacements.playerName },
      { pattern: /^\{RIVAL\}|^<RIVAL>/i, value: replacements.rivalName },
      { pattern: /^\{STRBUF\}|^\{TARGET\}|^\{USER\}|^\{ENEMY\}|^<STRBUF>|^%s/i, value: replacements.stringBuffer },
      { pattern: /^\{NUM\}|^<NUM>|^%d/i, value: replacements.number },
      { pattern: /^#/i, value: replacements.pokemonName }
    ];
    const replacement = replacementsByPattern.find(({ pattern }) => pattern.test(remaining));
    if (replacement) {
      const tag = remaining.match(replacement.pattern)![0];
      atoms.push({
        source: tag,
        runs: replacement.prompt
          ? [{ text: '', prompt: true }]
          : Array.from(replacement.value).map((text) => ({ text }))
      });
      index += tag.length;
      continue;
    }

    const genderTag = remaining.match(/^\{[^{}]+\}/);
    if (genderTag) {
      const displayText = normalizePokemonGenderedText(genderTag[0], gender);
      if (displayText !== genderTag[0]) {
        atoms.push({
          source: genderTag[0],
          runs: Array.from(displayText).map((text) => ({ text }))
        });
        index += genderTag[0].length;
        continue;
      }
    }

    const character = String.fromCodePoint(source.codePointAt(index)!);
    atoms.push({ source: character, runs: [{ text: character }] });
    index += character.length;
  }

  return atoms;
}

export function autoAdjustPokemonLuaText(
  source: string,
  replacements: PokemonReplacementPatterns,
  measure: (runs: PokemonMeasureRun[]) => number,
  maxWidth: number,
  gender: PokemonGender = 'male'
): string {
  const atoms = tokenizeSource(rejoinPokemonHyphenatedWords(source), replacements, gender);
  preserveEllipsisOnlyBreaks(atoms);
  let adjusted = '';
  let paragraph: TextAtom[] = [];

  const appendWrappedParagraph = () => {
    const sourceLineBreaks = paragraph
      .filter((atom) => atom.control === 'line')
      .map((atom) => atom.source);
    const preserveThreeLineBreaks = sourceLineBreaks.length === 2
      && paragraph.every((atom) => atom.control === undefined || atom.control === 'line');
    const textAtoms: TextAtom[] = [];
    let needsSpace = false;
    for (const atom of paragraph) {
      if (atom.control) {
        needsSpace = true;
        continue;
      }

      if (
        needsSpace
        && textAtoms.length > 0
        && !isSpaceAtom(textAtoms[textAtoms.length - 1])
        && !isSpaceAtom(atom)
      ) {
        textAtoms.push({ source: ' ', runs: [{ text: ' ' }] });
      }
      textAtoms.push(atom);
      needsSpace = false;
    }

    let line: TextAtom[] = [];
    let lineRuns: PokemonMeasureRun[] = [];
    let completedLines = 0;

    const appendLine = () => {
      let end = line.length;
      while (isSpaceAtom(line[end - 1])) {
        end--;
      }
      adjusted += line.slice(0, end).map((atom) => atom.source).join('');
      line = [];
      lineRuns = [];
    };

    const appendLineBreak = () => {
      appendLine();
      adjusted += preserveThreeLineBreaks && completedLines < sourceLineBreaks.length
        ? sourceLineBreaks[completedLines]
        : completedLines === 0 ? '\\n' : '\\011';
      completedLines++;
    };

    for (const atom of trimLeadingSpaces(textAtoms)) {
      if (isSpaceAtom(atom)) {
        if (line.length > 0) {
          line.push(atom);
          lineRuns.push(...atom.runs);
        }
        continue;
      }

      while (line.length > 0 && measure([...lineRuns, ...atom.runs]) > maxWidth) {
        let lastSpace = -1;
        for (let index = line.length - 1; index >= 0; index--) {
          if (isSpaceAtom(line[index])) {
            lastSpace = index;
            break;
          }
        }

        if (lastSpace >= 0) {
          const beforeSpace = line.slice(0, lastSpace);
          const afterSpace = trimLeadingSpaces(line.slice(lastSpace + 1));
          line = beforeSpace;
          lineRuns = getAtomRuns(line);
          appendLineBreak();
          line = afterSpace;
          lineRuns = getAtomRuns(line);
        } else {
          appendLineBreak();
        }
      }

      if (isSpaceAtom(atom) && line.length === 0) {
        continue;
      }
      line.push(atom);
      lineRuns.push(...atom.runs);
    }

    appendLine();
    paragraph = [];
  };

  for (const atom of atoms) {
    if (atom.control === 'paragraph' || atom.preserveBreak) {
      appendWrappedParagraph();
      adjusted += atom.source;
    } else {
      paragraph.push(atom);
    }
  }

  appendWrappedParagraph();
  return adjusted;
}

export async function createPokemonTextMeasurer(): Promise<PokemonTextMeasurer> {
  const host = document.createElement('div');
  host.className = 'pokemon-preview pokemon-vwf-preview';
  Object.assign(host.style, {
    position: 'fixed',
    left: '-10000px',
    top: '-10000px',
    visibility: 'hidden',
    transform: 'none'
  });

  const line = document.createElement('div');
  line.className = 'pokemon-line';
  host.append(line);
  document.body.append(host);

  try {
    const loadedFonts = await document.fonts.load('10px "Fusion Pixel 10px Prop latin"');
    if (loadedFonts.length === 0) {
      throw new Error('The Fusion Pixel VWF font could not be loaded.');
    }

    await document.fonts.ready;
    const maxWidth = getPokemonVwfSafeWidth(line.getBoundingClientRect().width);
    if (maxWidth <= 0) {
      throw new Error('Could not determine a safe VWF dialogue line width.');
    }

    line.style.width = 'max-content';
    line.style.height = 'auto';

    return {
      maxWidth,
      measure: (runs) => {
        line.replaceChildren();
        for (const run of runs) {
          if (run.prompt) {
            const prompt = document.createElement('span');
            prompt.className = 'pokemon-prompt';
            line.append(prompt);
          } else {
            line.append(document.createTextNode(run.text));
          }
        }
        return line.getBoundingClientRect().width;
      },
      dispose: () => host.remove()
    };
  } catch (error) {
    host.remove();
    throw error;
  }
}
