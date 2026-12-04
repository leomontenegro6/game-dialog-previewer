import * as path from 'path';
import * as vscode from 'vscode';
import { parseCastlevaniaBlock } from './parsers/castlevania';
import { parseMetroidBlock } from './parsers/metroid';
import { findPokemonLuaEntry, parsePokemonBlock } from './parsers/pokemon';
import { parseMmbnBlock } from './parsers/mmbn';
import { PreviewerProvider } from './previewerProvider';
import { GameId, MetroidFontType, PokemonAutoAdjustContext, PokemonPreviewType, PokemonReplacementPatterns, PreviewConfiguration, PreviewData, gameIds, isGameId } from './types';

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
    stringBuffer: 'ItemOuPok\u00E9mo',
    number: '10'
  }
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

function getPokemonReplacements(value: unknown): PokemonReplacementPatterns {
  if (!isRecord(value)) {
    return defaultConfiguration.pokemonReplacements;
  }

  return {
    pokemonName: typeof value.pokemonName === 'string'
      ? value.pokemonName
      : defaultConfiguration.pokemonReplacements.pokemonName,
    playerName: typeof value.playerName === 'string'
      ? value.playerName
      : defaultConfiguration.pokemonReplacements.playerName,
    stringBuffer: typeof value.stringBuffer === 'string'
      ? value.stringBuffer
      : defaultConfiguration.pokemonReplacements.stringBuffer,
    number: typeof value.number === 'string'
      ? value.number
      : defaultConfiguration.pokemonReplacements.number
  };
}

function getConfiguration(): PreviewConfiguration {
  const settings = vscode.workspace.getConfiguration('gameDialogPreviewer');
  const selectedGame = settings.get<unknown>('game');
  const normalizedGame = selectedGame === 'cdos'
    ? 'castlevania'
    : selectedGame === 'pokemon-gen1' || selectedGame === 'pokemon-gen2'
      ? 'pokemon'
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
  const pokemonReplacements = getPokemonReplacements(settings.get<unknown>('pokemonReplacements'));

  return {
    game: isGameId(normalizedGame) ? normalizedGame : defaultConfiguration.game,
    mmbnPreviewType: previewType,
    zoom: zoom === 1 || zoom === 2 || zoom === 3 ? zoom : defaultConfiguration.zoom,
    metroidDialogType: dialogType,
    metroidFontType,
    pokemonPreviewType,
    pokemonReplacements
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
  if (game === 'pokemon') {
    return { extension: '.asm', expected: '.asm or .lua' };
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
  const isPokemonFile = game === 'pokemon' && (extension === '.asm' || extension === '.lua');
  const isOtherSupportedFile = !game.startsWith('mmbn')
    && game !== 'pokemon'
    && extension === expectation.extension;

  if (!isMmbnFile && !isPokemonFile && !isOtherSupportedFile) {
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

  if (game === 'pokemon') {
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
): value is 'game' | 'mmbnPreviewType' | 'zoom' | 'metroidDialogType' | 'metroidFontType' | 'pokemonPreviewType' | 'pokemonReplacements' {
  return value === 'game'
    || value === 'mmbnPreviewType'
    || value === 'zoom'
    || value === 'metroidDialogType'
    || value === 'metroidFontType'
    || value === 'pokemonPreviewType'
    || value === 'pokemonReplacements';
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
        || currentConfiguration.game !== 'pokemon'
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
        || currentConfiguration.game !== 'pokemon'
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
