import type { PokemonWindow } from '../types';
import { decodePokemonLuaString, findPokemonLuaEntry } from './pokemon';

export interface PokemonFrlgDialog {
  blockName: string | null;
  windows: PokemonWindow[];
}

function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, value: string) => {
    const normalized = value.toLowerCase();
    if (normalized === 'amp') return '&';
    if (normalized === 'lt') return '<';
    if (normalized === 'gt') return '>';
    if (normalized === 'quot') return '"';
    if (normalized === 'apos') return "'";
    const codePoint = normalized.startsWith('#x')
      ? Number.parseInt(normalized.slice(2), 16)
      : Number.parseInt(normalized.slice(1), 10);
    return Number.isFinite(codePoint) && codePoint <= 0x10ffff
      ? String.fromCodePoint(codePoint)
      : entity;
  });
}

function splitDialog(text: string, xml: boolean): PokemonWindow[] {
  const windows: PokemonWindow[] = [];
  let lines: string[] = [];
  let currentLine = '';
  let continuation = false;

  const pushLine = () => {
    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
    currentLine = '';
  };

  const pushPage = (nextIsContinuation: boolean) => {
    pushLine();
    if (lines.length > 0) {
      windows.push({ lines, continuation });
      lines = [];
      continuation = nextIsContinuation;
    }
  };

  const tokens = text.match(/\\[nlp]|\r?\n|[^\\\r\n]+|\\/gi) ?? [];
  for (const token of tokens) {
    if (/^\\p$/i.test(token)) {
      pushPage(false);
    } else if (/^\\l$/i.test(token)) {
      if (currentLine.length > 0 || lines.length > 0) {
        pushPage(true);
      }
    } else if (/^\\n$/i.test(token) || token === '\n' || token === '\r\n') {
      if (currentLine.length === 0 && lines.length > 0) {
        pushPage(xml ? false : true);
      } else {
        pushLine();
      }
    } else if (token !== '\\') {
      currentLine += token;
    }
  }

  pushLine();
  if (lines.length > 0) {
    windows.push({ lines, continuation });
  }

  return windows.map((window) => window.lines.length > 2
    ? { ...window, invalidLineBreak: true }
    : window);
}

function findXmlString(lines: string[], currentLine: number): { id: string; text: string } | null {
  const source = lines.join('\n');
  const lineStart = lines.slice(0, currentLine).reduce((offset, line) => offset + line.length + 1, 0);
  const lineEnd = lineStart + (lines[currentLine]?.length ?? 0);
  const expression = /<string\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/string\s*>/gi;
  let match: RegExpExecArray | null;

  while ((match = expression.exec(source)) !== null) {
    if (lineStart <= expression.lastIndex && lineEnd >= match.index) {
      return { id: match[1], text: decodeXmlEntities(match[2]) };
    }
  }

  return null;
}

function findCString(lines: string[], currentLine: number): { id: string; text: string } | null {
  const source = lines.join('\n');
  const lineStart = lines.slice(0, currentLine).reduce((offset, line) => offset + line.length + 1, 0);
  const declarationPattern = /\bconst\s+u8\s+([A-Za-z_]\w*)\s*\[\s*\]\s*=\s*_\s*\(/g;
  let declaration: RegExpExecArray | null;

  while ((declaration = declarationPattern.exec(source)) !== null) {
    if (declaration.index > lineStart) {
      break;
    }

    const bodyStart = declarationPattern.lastIndex;
    let index = bodyStart;
    let bodyEnd = -1;

    while (index < source.length) {
      if (source[index] === '"') {
        index += 1;
        while (index < source.length) {
          if (source[index] === '\\') {
            index += 2;
          } else if (source[index] === '"') {
            index += 1;
            break;
          } else {
            index += 1;
          }
        }
        continue;
      }

      if (source[index] === '/' && source[index + 1] === '/') {
        index = source.indexOf('\n', index + 2);
        if (index < 0) break;
        continue;
      }

      if (source[index] === '/' && source[index + 1] === '*') {
        const commentEnd = source.indexOf('*/', index + 2);
        if (commentEnd < 0) break;
        index = commentEnd + 2;
        continue;
      }

      if (source[index] === ')') {
        let terminator = index + 1;
        while (/\s/.test(source[terminator] ?? '')) {
          terminator += 1;
        }
        if (source[terminator] === ';') {
          bodyEnd = index;
          break;
        }
      }

      index += 1;
    }

    if (bodyEnd < 0) {
      continue;
    }
    if (lineStart < declaration.index || lineStart > bodyEnd) {
      continue;
    }

    const body = source.slice(bodyStart, bodyEnd);
    let text = '';
    let bodyIndex = 0;
    while (bodyIndex < body.length) {
      if (body[bodyIndex] === '/' && body[bodyIndex + 1] === '/') {
        bodyIndex = body.indexOf('\n', bodyIndex + 2);
        if (bodyIndex < 0) break;
        continue;
      }
      if (body[bodyIndex] === '/' && body[bodyIndex + 1] === '*') {
        const commentEnd = body.indexOf('*/', bodyIndex + 2);
        if (commentEnd < 0) break;
        bodyIndex = commentEnd + 2;
        continue;
      }
      if (body[bodyIndex] !== '"') {
        bodyIndex += 1;
        continue;
      }

      bodyIndex += 1;
      let literal = '';
      while (bodyIndex < body.length && body[bodyIndex] !== '"') {
        if (body[bodyIndex] === '\\' && bodyIndex + 1 < body.length) {
          literal += body[bodyIndex] + body[bodyIndex + 1];
          bodyIndex += 2;
        } else {
          literal += body[bodyIndex];
          bodyIndex += 1;
        }
      }
      if (body[bodyIndex] === '"') {
        bodyIndex += 1;
      }
      text += literal.replace(/\\"/g, '"');
    }

    return { id: declaration[1], text: text.replace(/\$$/, '') };
  }

  return null;
}

export function parsePokemonFrlgBlock(
  lines: string[],
  currentLine: number,
  format: 'lua' | 'xml' | 'c'
): PokemonFrlgDialog {
  if (format === 'lua') {
    const entry = findPokemonLuaEntry(lines, currentLine);
    if (!entry || !entry.blockName.startsWith('g3:')) {
      return { blockName: null, windows: [] };
    }

    return {
      blockName: entry.blockName,
      windows: splitDialog(decodePokemonLuaString(entry.sourceText), false)
    };
  }

  if (format === 'c') {
    const entry = findCString(lines, currentLine);
    return entry
      ? { blockName: entry.id, windows: splitDialog(entry.text, false) }
      : { blockName: null, windows: [] };
  }

  const entry = findXmlString(lines, currentLine);
  return entry
    ? { blockName: entry.id, windows: splitDialog(entry.text, true) }
    : { blockName: null, windows: [] };
}
