import type { PokemonWindow } from '../types';

export interface PokemonDialog {
  blockName: string | null;
  windows: PokemonWindow[];
}

export interface PokemonLuaEntry {
  blockName: string;
  sourceText: string;
  contentStart: number;
  contentEnd: number;
}

type Token = { kind: 'text' | 'line' | 'next' | 'cont' | 'para'; text?: string };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\\(011|012|n|f)|<NEXT>/gi;
  let match: RegExpExecArray | null;
  let lastIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'text', text: text.slice(lastIndex, match.index) });
    }

    if (match[1] === '011') {
      tokens.push({ kind: 'cont' });
    } else if (match[1] === '012') {
      tokens.push({ kind: 'para' });
    } else if (match[0].toUpperCase() === '<NEXT>') {
      tokens.push({ kind: 'next' });
    } else if (match[1] === 'n') {
      tokens.push({ kind: 'line' });
    } else if (match[1] === 'f') {
      tokens.push({ kind: 'cont' });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: 'text', text: text.slice(lastIndex) });
  }

  return tokens;
}

function buildWindows(tokens: Token[]): PokemonWindow[] {
  const windows: PokemonWindow[] = [{ lines: [], continuation: false }];
  const nextCount = tokens.filter((token) => token.kind === 'next').length;
  const textCount = tokens.filter((token) => token.kind === 'text').length;
  const isThreeLineDescription = nextCount === 2
    && textCount === 3
    && tokens.every((token) => token.kind === 'text' || token.kind === 'next');
  let nextBreakCount = 0;
  let currentLine = '';

  const pushLine = () => {
    if (currentLine.length > 0) {
      windows[windows.length - 1].lines.push(currentLine);
    }
    currentLine = '';
  };

  const startWindow = () => {
    pushLine();
    if (windows[windows.length - 1].lines.length > 0) {
      windows.push({ lines: [], continuation: false });
    }
  };

  for (const token of tokens) {
    currentLine += token.text ?? '';

    if (token.kind === 'line') {
      pushLine();
    } else if (token.kind === 'next') {
      nextBreakCount += 1;
      if (isThreeLineDescription && nextBreakCount === 2) {
        startWindow();
        windows[windows.length - 1].continuation = true;
        windows[windows.length - 1].continuationArrow = false;
      } else {
        pushLine();
      }
    } else if (token.kind === 'cont' || token.kind === 'para') {
      startWindow();
      windows[windows.length - 1].continuation = token.kind === 'cont';
    }
  }

  pushLine();
  return windows
    .filter((window) => window.lines.some((line) => line.length > 0))
    .map((window, index, parsedWindows) => {
      const maxLines = window.continuation ? 1 : 2;
      const invalidLineBreak = window.lines.length > maxLines
        || (window.continuation && index === 1 && parsedWindows[0].lines.length < 2);

      return invalidLineBreak ? { ...window, invalidLineBreak: true } : window;
    });
}

export function decodePokemonLuaString(value: string): string {
  return value
    .replace(/\\\\/g, '\\')
    .replace(/\\"/g, '"');
}

export function parsePokemonAsmBlock(lines: string[], currentLine: number): PokemonDialog {
  let blockStart = -1;
  let blockName: string | null = null;

  for (let line = currentLine; line >= 0; line--) {
    const label = lines[line].match(/^\s*([A-Za-z0-9_]+):\s*$/);
    if (label) {
      blockStart = line;
      blockName = label[1];
      break;
    }
  }

  if (blockStart < 0) {
    return { blockName: null, windows: [] };
  }

  const tokens: Token[] = [];
  for (let line = blockStart + 1; line < lines.length; line++) {
    const source = lines[line].trim();
    if (/^(done|db\s+0x00,\s*0xFF)\b/i.test(source)) {
      break;
    }

    const match = source.match(/^(text|line|cont|para)\s+"((?:\\.|[^"\\])*)"/i);
    if (match) {
      const kind = match[1].toLowerCase() as Token['kind'];
      const text = decodePokemonLuaString(match[2]);
      if (kind === 'cont' || kind === 'para') {
        tokens.push({ kind });
      }
      tokens.push(...tokenize(text));
      tokens.push({ kind: 'line' });
    }
  }

  return { blockName, windows: buildWindows(tokens) };
}

export function findPokemonLuaEntry(lines: string[], currentLine: number): (PokemonLuaEntry & { lineNumber: number }) | null {
  for (let line = currentLine; line >= 0; line--) {
    const entry = lines[line].match(/^\s*\["([^"]+)"\]\s*=\s*"((?:\\.|[^"\\])*)"/);
    if (entry) {
      const contentStart = entry[0].length - entry[2].length - 1;
      return {
        blockName: entry[1],
        sourceText: entry[2],
        contentStart,
        contentEnd: contentStart + entry[2].length,
        lineNumber: line
      };
    }
  }

  return null;
}

export function parsePokemonLuaBlock(lines: string[], currentLine: number): PokemonDialog {
  const entry = findPokemonLuaEntry(lines, currentLine);
  if (!entry) {
    return { blockName: null, windows: [] };
  }

  const text = decodePokemonLuaString(entry.sourceText);
  return { blockName: entry.blockName, windows: buildWindows(tokenize(text)) };
}

export function parsePokemonBlock(
  lines: string[],
  currentLine: number,
  format: 'asm' | 'lua'
): PokemonDialog {
  return format === 'lua'
    ? parsePokemonLuaBlock(lines, currentLine)
    : parsePokemonAsmBlock(lines, currentLine);
}
