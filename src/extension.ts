import * as path from 'path';
import * as vscode from 'vscode';
import { parseCastlevaniaBlock } from './parsers/castlevania';
import { parseMetroidBlock } from './parsers/metroid';
import { findPokemonLuaEntry, parsePokemonBlock } from './parsers/pokemon';
import { parseMmbnBlock } from './parsers/mmbn';
import { parsePokemonFrlgBlock } from './parsers/pokemonFrlg';
import { PreviewerProvider } from './previewerProvider';
import { GameId, MetroidFontType, PokemonAutoAdjustContext, PokemonFrlgFontType, PokemonFrlgGender, PokemonFrlgReplacementPatterns, PokemonGender, PokemonPreviewType, PokemonReplacementPatterns, PokemonRseFontType, PokemonRseReplacementPatterns, PokemonRseGender, PreviewConfiguration, PreviewData, gameIds, isGameId } from './types';

const defaultConfiguration: PreviewConfiguration = {
  game: 'mmbn1',
  mmbnPreviewType: 'mmbn1_dialogues',
  zoom: 2,
  metroidDialogType: 'twolines',
  metroidFontType: 'vanilla',
  pokemonPreviewType: 'pokemon_cwf_og',
  pokemonReplacements: {
    pokemonName: 'POK\u00E9',
    playerName: 'NmJogad',
    rivalName: 'Blue',
    stringBuffer: 'ItemOuPok\u00E9mo',
    number: '10'
  },
  pokemonGender: 'male',
  pokemonFrlgReplacements: {
    playerName: 'RED',
    rivalName: 'GREEN',
    stringVar1: '1',
    stringVar2: '2',
    stringVar3: '3'
  },
  pokemonFrlgGender: 'male',
  pokemonFrlgFontType: 'normal',
  pokemonRseReplacements: {
    playerName: 'RED',
    rivalName: 'GREEN',
    stringVar1: '1',
    stringVar2: '2',
    stringVar3: '3'
  },
  pokemonRseGender: 'male',
  pokemonRseFontType: 'normal'
};

function normalizePokemonPreviewType(value: unknown): PokemonPreviewType {
  switch (value) {
    case 'pokemon_vwf_gen1recomp':
    case 'pokemon_gen2_vwf_asm':
    case 'pokemon_gen2_vwf_lua':
      return 'pokemon_vwf_gen1recomp';
    case 'pokemon_cwf_og':
    case 'pokemon_gen2_asm':
    case 'pokemon_gen2_lua':
      return 'pokemon_cwf_og';
    default:
      return defaultConfiguration.pokemonPreviewType;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getPokemonReplacements(value: unknown, defaultRivalName: string): PokemonReplacementPatterns {
  if (!isRecord(value)) {
    return { ...defaultConfiguration.pokemonReplacements, rivalName: defaultRivalName };
  }

  return {
    pokemonName: typeof value.pokemonName === 'string'
      ? value.pokemonName
      : defaultConfiguration.pokemonReplacements.pokemonName,
    playerName: typeof value.playerName === 'string'
      ? value.playerName
      : defaultConfiguration.pokemonReplacements.playerName,
    rivalName: typeof value.rivalName === 'string'
      ? value.rivalName
      : defaultRivalName,
    stringBuffer: typeof value.stringBuffer === 'string'
      ? value.stringBuffer
      : defaultConfiguration.pokemonReplacements.stringBuffer,
    number: typeof value.number === 'string'
      ? value.number
      : defaultConfiguration.pokemonReplacements.number
  };
}

function getPokemonFrlgReplacements(value: unknown): PokemonFrlgReplacementPatterns {
  if (!isRecord(value)) {
    return defaultConfiguration.pokemonFrlgReplacements;
  }
  return {
    playerName: typeof value.playerName === 'string'
      ? value.playerName
      : defaultConfiguration.pokemonFrlgReplacements.playerName,
    rivalName: typeof value.rivalName === 'string'
      ? value.rivalName
      : defaultConfiguration.pokemonFrlgReplacements.rivalName,
    stringVar1: typeof value.stringVar1 === 'string'
      ? value.stringVar1
      : defaultConfiguration.pokemonFrlgReplacements.stringVar1,
    stringVar2: typeof value.stringVar2 === 'string'
      ? value.stringVar2
      : defaultConfiguration.pokemonFrlgReplacements.stringVar2,
    stringVar3: typeof value.stringVar3 === 'string'
      ? value.stringVar3
      : defaultConfiguration.pokemonFrlgReplacements.stringVar3
  };
}

function getPokemonRseReplacements(value: unknown): PokemonRseReplacementPatterns {
  if (!isRecord(value)) {
    return defaultConfiguration.pokemonRseReplacements;
  }
  return {
    playerName: typeof value.playerName === 'string'
      ? value.playerName
      : defaultConfiguration.pokemonRseReplacements.playerName,
    rivalName: typeof value.rivalName === 'string'
      ? value.rivalName
      : defaultConfiguration.pokemonRseReplacements.rivalName,
    stringVar1: typeof value.stringVar1 === 'string'
      ? value.stringVar1
      : defaultConfiguration.pokemonRseReplacements.stringVar1,
    stringVar2: typeof value.stringVar2 === 'string'
      ? value.stringVar2
      : defaultConfiguration.pokemonRseReplacements.stringVar2,
    stringVar3: typeof value.stringVar3 === 'string'
      ? value.stringVar3
      : defaultConfiguration.pokemonRseReplacements.stringVar3
  };
}

function getPokemonFrlgGender(value: unknown): PokemonFrlgGender {
  return value === 'female' ? 'female' : 'male';
}

function getPokemonGender(value: unknown): PokemonGender {
  return value === 'female' ? 'female' : 'male';
}

function getPokemonFrlgFontType(value: unknown): PokemonFrlgFontType {
  return value === 'small' || value === 'extraSmall' ? value : 'normal';
}

function getPokemonRseFontType(value: unknown): PokemonRseFontType {
  return value === 'small' || value === 'short' || value === 'narrow' || value === 'smallNarrow'
    ? value
    : 'normal';
}

function getConfiguration(): PreviewConfiguration {
  const settings = vscode.workspace.getConfiguration('gameDialogPreviewer');
  const selectedGame = settings.get<unknown>('game');
  const normalizedGame = selectedGame === 'cdos'
    ? 'castlevania'
    : selectedGame === 'pokemon'
      ? 'pokemon-gen1'
      : selectedGame === 'mzm-projectzm'
        ? 'mzm-vanilla'
        : selectedGame === 'mf-mzmlike'
          ? 'mf-vanilla'
      : selectedGame;
  const previewType = settings.get<string>('mmbnPreviewType', defaultConfiguration.mmbnPreviewType);
  const zoom = settings.get<number>('zoom', defaultConfiguration.zoom);
  const dialogType = settings.get<string>('metroidDialogType', defaultConfiguration.metroidDialogType);
  const savedMetroidFontType = settings.get<MetroidFontType>('metroidFontType', defaultConfiguration.metroidFontType);
  const metroidFontType: MetroidFontType = selectedGame === 'mzm-projectzm'
    ? 'projectzm'
    : selectedGame === 'mf-mzmlike'
      ? 'mzmlike'
      : savedMetroidFontType === 'projectzm' || savedMetroidFontType === 'mzmlike'
        ? savedMetroidFontType
        : 'vanilla';
  const pokemonPreviewType = normalizePokemonPreviewType(settings.get<unknown>('pokemonPreviewType'));
  const pokemonReplacements = getPokemonReplacements(
    settings.get<unknown>('pokemonReplacements'),
    normalizedGame === 'pokemon-gen2' ? 'Silver' : 'Blue'
  );
  const pokemonGender = getPokemonGender(settings.get<unknown>('pokemonGender'));
  const pokemonFrlgReplacements = getPokemonFrlgReplacements(
    settings.get<unknown>('pokemonFrlgReplacements')
  );
  const pokemonFrlgGender = getPokemonFrlgGender(settings.get<unknown>('pokemonFrlgGender'));
  const pokemonFrlgFontType = getPokemonFrlgFontType(settings.get<unknown>('pokemonFrlgFontType'));
  const pokemonRseFontType = getPokemonRseFontType(settings.get<unknown>('pokemonRseFontType'));
  const pokemonRseReplacements = getPokemonRseReplacements(settings.get<unknown>('pokemonRseReplacements'));
  const pokemonRseGender: PokemonRseGender = settings.get<unknown>('pokemonRseGender') === 'female'
    ? 'female'
    : 'male';

  return {
    game: isGameId(normalizedGame) ? normalizedGame : defaultConfiguration.game,
    mmbnPreviewType: previewType,
    zoom: zoom === 1 || zoom === 1.5 || zoom === 2 || zoom === 3
      ? zoom
      : defaultConfiguration.zoom,
    metroidDialogType: dialogType,
    metroidFontType,
    pokemonPreviewType,
    pokemonReplacements,
    pokemonGender,
    pokemonFrlgReplacements,
    pokemonFrlgGender,
    pokemonFrlgFontType,
    pokemonRseReplacements,
    pokemonRseGender,
    pokemonRseFontType
  };
}

function getFileExpectation(
  game: GameId,
  pokemonPreviewType: PokemonPreviewType
): { extension: string; expected: string } {
  if (game.startsWith('mmbn')) {
    return { extension: '.tpl', expected: '.tpl or .tlp' };
  }
  if (game === 'castlevania') {
    return { extension: '.csv', expected: '.csv' };
  }
  if (game === 'pokemon-gen1' || game === 'pokemon-gen2') {
    return { extension: '.asm', expected: '.asm or .lua' };
  }
  if (game === 'pokemon-frlg' || game === 'pokemon-rse') {
    return { extension: '.lua', expected: '.lua (gen1recomp), .xml (PokéMMO), or .c (pret/pokefirered forks)' };
  }
  return { extension: '.asm', expected: '.asm' };
}

function createPreview(
  editor: vscode.TextEditor | undefined,
  game: GameId,
  pokemonPreviewType: PokemonPreviewType
): PreviewData {
  if (!editor) {
    return { status: 'no-editor', game, strings: [] };
  }

  const fileName = path.basename(editor.document.fileName);
  const extension = path.extname(fileName).toLowerCase();
  const expectation = getFileExpectation(game, pokemonPreviewType);
  const isMmbnFile = game.startsWith('mmbn') && (extension === '.tpl' || extension === '.tlp');
  const isPokemonFile = (game === 'pokemon-gen1' || game === 'pokemon-gen2')
    && (extension === '.asm' || extension === '.lua');
  const isPokemonGen3File = (game === 'pokemon-frlg' || game === 'pokemon-rse')
    && (extension === '.lua' || extension === '.xml' || extension === '.c');
  const isOtherSupportedFile = !game.startsWith('mmbn')
    && game !== 'pokemon-gen1'
    && game !== 'pokemon-gen2'
    && game !== 'pokemon-frlg'
    && game !== 'pokemon-rse'
    && extension === expectation.extension;

  if (!isMmbnFile && !isPokemonFile && !isPokemonGen3File && !isOtherSupportedFile) {
    return {
      status: 'unsupported-file',
      game,
      fileName,
      strings: [],
      expectedExtension: expectation.expected
    };
  }

  const lines = editor.document.getText().split(/\r?\n/);
  const currentLine = editor.selection.active.line;

  if (game.startsWith('mmbn')) {
    const strings = parseMmbnBlock(lines, currentLine);
    return {
      status: strings.length > 0 ? 'ready' : 'no-block',
      game,
      fileName,
      strings
    };
  }

  if (game === 'castlevania') {
    const text = parseCastlevaniaBlock(lines, currentLine);
    return {
      status: text.length > 0 ? 'ready' : 'no-block',
      game,
      fileName,
      strings: text ? [text] : []
    };
  }

  if (game === 'pokemon-gen1' || game === 'pokemon-gen2') {
    const block = parsePokemonBlock(
      lines,
      currentLine,
      extension === '.lua' ? 'lua' : 'asm'
    );
    const luaEntry = extension === '.lua'
      && pokemonPreviewType === 'pokemon_vwf_gen1recomp'
      ? findPokemonLuaEntry(lines, currentLine)
      : null;
    let pokemonAutoAdjust: PokemonAutoAdjustContext | undefined;
    if (luaEntry) {
      const lineStart = editor.document.offsetAt(new vscode.Position(luaEntry.lineNumber, 0));
      pokemonAutoAdjust = {
        uri: editor.document.uri.toString(),
        documentVersion: editor.document.version,
        startOffset: lineStart + luaEntry.contentStart,
        endOffset: lineStart + luaEntry.contentEnd,
        sourceText: luaEntry.sourceText,
        lineNumber: luaEntry.lineNumber
      };
    }

    return {
      status: block.blockName && block.windows.length > 0 ? 'ready' : 'no-block',
      game,
      fileName,
      blockName: block.blockName ?? undefined,
      strings: block.windows.flatMap((window) => window.lines),
      pokemonWindows: block.windows,
      pokemonAutoAdjust
    };
  }

  if (game === 'pokemon-frlg' || game === 'pokemon-rse') {
    const format = extension === '.lua' ? 'lua' : extension === '.c' ? 'c' : 'xml';
    const block = parsePokemonFrlgBlock(lines, currentLine, format);
    return {
      status: block.blockName && block.windows.length > 0 ? 'ready' : 'no-block',
      game,
      fileName,
      blockName: block.blockName ?? undefined,
      strings: block.windows.flatMap((window) => window.lines),
      pokemonWindows: block.windows
    };
  }

  const block = parseMetroidBlock(lines, currentLine);
  return {
    status: block.blockName && block.strings.length > 0 ? 'ready' : 'no-block',
    game,
    fileName,
    blockName: block.blockName ?? undefined,
    strings: block.strings
  };
}

function isConfigurationKey(
  value: string
): value is 'game'
  | 'mmbnPreviewType'
  | 'zoom'
  | 'metroidDialogType'
  | 'metroidFontType'
  | 'pokemonPreviewType'
  | 'pokemonReplacements'
  | 'pokemonGender'
  | 'pokemonFrlgReplacements'
  | 'pokemonFrlgGender'
  | 'pokemonFrlgFontType'
  | 'pokemonRseReplacements'
  | 'pokemonRseGender'
  | 'pokemonRseFontType' {
  return value === 'game'
    || value === 'mmbnPreviewType'
    || value === 'zoom'
    || value === 'metroidDialogType'
    || value === 'metroidFontType'
    || value === 'pokemonPreviewType'
    || value === 'pokemonReplacements'
    || value === 'pokemonGender'
    || value === 'pokemonFrlgReplacements'
    || value === 'pokemonFrlgGender'
    || value === 'pokemonFrlgFontType'
    || value === 'pokemonRseReplacements'
    || value === 'pokemonRseGender'
    || value === 'pokemonRseFontType';
}

export function activate(context: vscode.ExtensionContext): void {
  let configuration = getConfiguration();
  let activeEditor = vscode.window.activeTextEditor;
  let refreshTimer: NodeJS.Timeout | undefined;

  const provider = new PreviewerProvider(
    context.extensionUri,
    configuration,
    (key, value) => {
      if (!isConfigurationKey(key)) {
        return;
      }

      void vscode.workspace.getConfiguration('gameDialogPreviewer')
        .update(key, value, vscode.ConfigurationTarget.Global)
        .then(() => {
          configuration = getConfiguration();
          provider.updateConfiguration(configuration);
          refreshPreview();
        }, (error: unknown) => {
          const detail = error instanceof Error ? error.message : String(error);
          void vscode.window.showErrorMessage(`Could not save preview settings: ${detail}`);
        });
    },
    async (autoAdjustContext, adjustedText) => {
      const editor = vscode.window.activeTextEditor;
      const currentConfiguration = getConfiguration();
      if (
        !editor
        || editor.document.uri.toString() !== autoAdjustContext.uri
        || editor.document.version !== autoAdjustContext.documentVersion
        || editor.selection.active.line !== autoAdjustContext.lineNumber
        || (currentConfiguration.game !== 'pokemon-gen1' && currentConfiguration.game !== 'pokemon-gen2')
        || currentConfiguration.pokemonPreviewType !== 'pokemon_vwf_gen1recomp'
        || path.extname(editor.document.fileName).toLowerCase() !== '.lua'
      ) {
        throw new Error('The active Lua entry changed before Auto-Adjust could be applied. Move the cursor back and try again.');
      }

      const currentText = editor.document.getText().slice(
        autoAdjustContext.startOffset,
        autoAdjustContext.endOffset
      );
      if (currentText !== autoAdjustContext.sourceText) {
        throw new Error('The Lua entry no longer matches the text used to calculate Auto-Adjust.');
      }

      const entry = findPokemonLuaEntry(
        editor.document.getText().split(/\r?\n/),
        editor.selection.active.line
      );
      if (!entry || entry.lineNumber !== autoAdjustContext.lineNumber) {
        throw new Error('Could not locate the Lua entry for Auto-Adjust.');
      }

      const lineStart = editor.document.offsetAt(new vscode.Position(entry.lineNumber, 0));
      if (
        lineStart + entry.contentStart !== autoAdjustContext.startOffset
        || lineStart + entry.contentEnd !== autoAdjustContext.endOffset
      ) {
        throw new Error('The Lua entry range changed before Auto-Adjust could be applied.');
      }

      const edit = new vscode.WorkspaceEdit();
      edit.replace(
        editor.document.uri,
        new vscode.Range(
          editor.document.positionAt(autoAdjustContext.startOffset),
          editor.document.positionAt(autoAdjustContext.endOffset)
        ),
        adjustedText
      );
      if (!await vscode.workspace.applyEdit(edit)) {
        throw new Error('VS Code could not apply the Auto-Adjust edit.');
      }

      refreshPreview(editor);
      return 'Auto-Adjust applied. Use Undo to revert it.';
    }
  );

  const refreshPreview = (editor = activeEditor) => {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }

    refreshTimer = setTimeout(() => {
      configuration = getConfiguration();
      provider.updatePreview(createPreview(editor, configuration.game, configuration.pokemonPreviewType));
    }, 100);
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(PreviewerProvider.viewType, provider),
    vscode.commands.registerCommand('gameDialogPreviewer.refresh', () => refreshPreview()),
    vscode.commands.registerCommand('gameDialogPreviewer.autoAdjustPokemon', () => {
      const editor = vscode.window.activeTextEditor;
      const currentConfiguration = getConfiguration();
      if (
        !editor
        || (currentConfiguration.game !== 'pokemon-gen1' && currentConfiguration.game !== 'pokemon-gen2')
        || currentConfiguration.pokemonPreviewType !== 'pokemon_vwf_gen1recomp'
        || path.extname(editor.document.fileName).toLowerCase() !== '.lua'
      ) {
        void vscode.window.showInformationMessage(
          'Auto-Adjust is available for Pokemon Lua entries in VWF (gen1recomp) mode.'
        );
        return;
      }

      if (!provider.requestPokemonAutoAdjust()) {
        void vscode.window.showInformationMessage(
          'Open the Game Dialog Previewer view before using Auto-Adjust.'
        );
      }
    }),
    vscode.window.onDidChangeTextEditorSelection((event) => {
      activeEditor = event.textEditor;
      refreshPreview(activeEditor);
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      activeEditor = editor;
      refreshPreview(editor);
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (activeEditor && event.document.uri.toString() === activeEditor.document.uri.toString()) {
        refreshPreview(activeEditor);
      }
    })
  );

  refreshPreview();
}

export function deactivate(): void { }
