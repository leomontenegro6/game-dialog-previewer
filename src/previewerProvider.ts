import * as vscode from 'vscode';
import { PokemonAutoAdjustContext, PokemonFrlgFontType, PokemonFrlgGender, PokemonFrlgReplacementPatterns, PokemonGender, PokemonReplacementPatterns, PokemonRseFontType, PokemonRseReplacementPatterns, PokemonRseGender, PreviewConfiguration, PreviewData, isGameId } from './types';

const mmbnPreviewTypes = [
  'mmbn1_dialogues',
  'mmbn1_chips',
  'mmbn2_dialogues',
  'mmbn2_dialogues_vwf',
  'mmbn2_chips',
  'mmbn2_chips_vwf',
  'mmbn3_dialogues',
  'mmbn3_dialogues_vwf',
  'mmbn3_chips',
  'mmbn3_chips_vwf',
  'mmbn4_dialogues',
  'mmbn4_dialogues_vwf_ptbr',
  'mmbn4_chips',
  'mmbn5_dialogues',
  'mmbn5_dialogues_vwf_ptbr',
  'mmbn5_chips'
];

const metroidDialogTypes = [
  'mfdialog',
  'multilines-black',
  'multilines-elevator',
  'multilines-zerosuit',
  'twolines'
];

const pokemonPreviewTypes = [
  'pokemon_cwf_og',
  'pokemon_vwf_gen1recomp',
  'pokemon_gen2_asm',
  'pokemon_gen2_lua',
  'pokemon_gen2_vwf_asm',
  'pokemon_gen2_vwf_lua'
];

interface ConfigurationMessage {
  type: 'updateConfig';
  key: 'game'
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
    | 'pokemonRseFontType'
    | 'pokemonRseReplacements'
    | 'pokemonRseGender';
  value: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPokemonReplacementPatterns(value: unknown): value is PokemonReplacementPatterns {
  return isRecord(value)
    && typeof value.pokemonName === 'string'
    && typeof value.playerName === 'string'
    && typeof value.rivalName === 'string'
    && typeof value.stringBuffer === 'string'
    && typeof value.number === 'string';
}

function isPokemonFrlgReplacementPatterns(value: unknown): value is PokemonFrlgReplacementPatterns {
  return isRecord(value)
    && typeof value.playerName === 'string'
    && typeof value.rivalName === 'string'
    && typeof value.stringVar1 === 'string'
    && typeof value.stringVar2 === 'string'
    && typeof value.stringVar3 === 'string';
}

function isPokemonRseReplacementPatterns(value: unknown): value is PokemonRseReplacementPatterns {
  return isPokemonFrlgReplacementPatterns(value);
}

function isPokemonAutoAdjustContext(value: unknown): value is PokemonAutoAdjustContext {
  return isRecord(value)
    && typeof value.uri === 'string'
    && typeof value.documentVersion === 'number'
    && Number.isInteger(value.documentVersion)
    && value.documentVersion >= 0
    && typeof value.startOffset === 'number'
    && Number.isInteger(value.startOffset)
    && value.startOffset >= 0
    && typeof value.endOffset === 'number'
    && Number.isInteger(value.endOffset)
    && value.endOffset >= value.startOffset
    && typeof value.sourceText === 'string'
    && typeof value.lineNumber === 'number'
    && Number.isInteger(value.lineNumber)
    && value.lineNumber >= 0;
}

function isConfigurationMessage(value: unknown): value is ConfigurationMessage {
  if (!isRecord(value) || value.type !== 'updateConfig') {
    return false;
  }

  return value.key === 'game'
    || value.key === 'mmbnPreviewType'
    || value.key === 'zoom'
    || value.key === 'metroidDialogType'
    || value.key === 'metroidFontType'
    || value.key === 'pokemonPreviewType'
    || value.key === 'pokemonReplacements'
    || value.key === 'pokemonGender'
    || value.key === 'pokemonFrlgReplacements'
    || value.key === 'pokemonFrlgGender'
    || value.key === 'pokemonFrlgFontType'
    || value.key === 'pokemonRseFontType'
    || value.key === 'pokemonRseReplacements'
    || value.key === 'pokemonRseGender';
}

function isValidValue(key: ConfigurationMessage['key'], value: unknown): boolean {
  switch (key) {
    case 'game':
      return isGameId(value);
    case 'mmbnPreviewType':
      return typeof value === 'string' && mmbnPreviewTypes.includes(value);
    case 'zoom':
      return value === 1 || value === 1.5 || value === 2 || value === 3;
    case 'metroidDialogType':
      return typeof value === 'string' && metroidDialogTypes.includes(value);
    case 'metroidFontType':
      return value === 'vanilla' || value === 'projectzm' || value === 'mzmlike';
    case 'pokemonPreviewType':
      return typeof value === 'string' && pokemonPreviewTypes.includes(value);
    case 'pokemonReplacements':
      return isPokemonReplacementPatterns(value);
    case 'pokemonGender':
      return value === 'male' || value === 'female';
    case 'pokemonFrlgReplacements':
      return isPokemonFrlgReplacementPatterns(value);
    case 'pokemonFrlgGender':
      return value === 'male' || value === 'female';
    case 'pokemonFrlgFontType':
      return value === 'normal' || value === 'small' || value === 'extraSmall';
    case 'pokemonRseFontType':
      return value === 'normal'
        || value === 'small'
        || value === 'short'
        || value === 'narrow'
        || value === 'smallNarrow';
    case 'pokemonRseReplacements':
      return isPokemonRseReplacementPatterns(value);
    case 'pokemonRseGender':
      return value === 'male' || value === 'female';
  }
}

interface PokemonAutoAdjustMessage {
  type: 'applyPokemonAutoAdjust';
  requestId: number;
  context: PokemonAutoAdjustContext;
  adjustedText: string;
}

function isPokemonAutoAdjustMessage(value: unknown): value is PokemonAutoAdjustMessage {
  return isRecord(value)
    && value.type === 'applyPokemonAutoAdjust'
    && Number.isInteger(value.requestId)
    && isPokemonAutoAdjustContext(value.context)
    && typeof value.adjustedText === 'string';
}

export class PreviewerProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'gameDialogPreviewer.preview';

  private view?: vscode.WebviewView;
  private configuration: PreviewConfiguration;
  private preview: PreviewData;

  constructor(
    private readonly extensionUri: vscode.Uri,
    configuration: PreviewConfiguration,
    private readonly onConfigurationChange: (
      key: ConfigurationMessage['key'],
      value: string | number | PokemonReplacementPatterns | PokemonFrlgReplacementPatterns | PokemonRseReplacementPatterns | PokemonGender | PokemonFrlgGender | PokemonRseGender | PokemonFrlgFontType | PokemonRseFontType
    ) => void,
    private readonly onPokemonAutoAdjust: (
      context: PokemonAutoAdjustContext,
      adjustedText: string
    ) => Promise<string>
  ) {
    this.configuration = configuration;
    this.preview = {
      status: 'no-editor',
      game: configuration.game,
      strings: []
    };
  }

  public resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri]
    };
    view.webview.html = this.getHtml(view.webview);

    const messageListener = view.webview.onDidReceiveMessage((message: unknown) => {
      if (isRecord(message) && message.type === 'ready') {
        this.sendInitialState();
        return;
      }

      if (isPokemonAutoAdjustMessage(message)) {
        void this.onPokemonAutoAdjust(message.context, message.adjustedText).then(
          (detail) => this.postMessage({
            type: 'pokemonAutoAdjustResult',
            requestId: message.requestId,
            success: true,
            detail
          }),
          (error: unknown) => this.postMessage({
            type: 'pokemonAutoAdjustResult',
            requestId: message.requestId,
            success: false,
            detail: error instanceof Error ? error.message : String(error)
          })
        );
        return;
      }

      if (
        isConfigurationMessage(message)
        && isValidValue(message.key, message.value)
        && (typeof message.value === 'string'
          || typeof message.value === 'number'
          || isPokemonReplacementPatterns(message.value))
      ) {
        this.onConfigurationChange(message.key, message.value);
      }
    });
    view.onDidDispose(() => {
      messageListener.dispose();
      this.view = undefined;
    });
  }

  public updateConfiguration(configuration: PreviewConfiguration): void {
    this.configuration = configuration;
    this.postMessage({
      type: 'configuration',
      data: configuration
    });
  }

  public updatePreview(preview: PreviewData): void {
    this.preview = preview;
    this.postMessage({
      type: 'preview',
      data: preview
    });
  }

  public requestPokemonAutoAdjust(): boolean {
    if (!this.view) {
      return false;
    }

    this.postMessage({ type: 'runPokemonAutoAdjust' });
    return true;
  }

  private sendInitialState(): void {
    this.postMessage({
      type: 'initialize',
      configuration: this.configuration,
      preview: this.preview
    });
  }

  private postMessage(message: unknown): void {
    if (this.view) {
      void this.view.webview.postMessage(message);
    }
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = this.getNonce();
    const resource = (...segments: string[]) => webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, ...segments)
    );
    const styleUris = [
      resource('webview', 'styles', 'mmbn', 'preview.css'),
      resource('webview', 'styles', 'metroid', 'preview.css'),
      ...['mmbn1', 'mmbn2', 'mmbn3', 'mmbn4', 'mmbn5'].map((game) =>
        resource('webview', 'styles', 'mmbn', game, 'preview.css')
      ),
      resource('webview', 'styles', 'castlevania', 'preview.css'),
      resource('webview', 'styles', 'pokemon', 'preview.css')
    ];
    const links = styleUris
      .map((uri) => `<link rel="stylesheet" href="${uri}">`)
      .join('\n');
    const assetsBase = resource('assets').toString().replace(/\/$/, '');
    const scriptUri = resource('dist', 'webview.js');
    const stylesUri = resource('dist', 'styles.css');

    return `<!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; font-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
        <link rel="stylesheet" href="${stylesUri}">
        ${links}
      </head>
      <body>
        <div id="root" data-assets-base="${assetsBase}"></div>
        <script nonce="${nonce}" src="${scriptUri}"></script>
      </body>
      </html>`;
  }

  private getNonce(): string {
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: 32 }, () =>
      possible.charAt(Math.floor(Math.random() * possible.length))
    ).join('');
  }
}
