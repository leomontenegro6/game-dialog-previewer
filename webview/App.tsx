import React from 'react';
import { DialogPreview } from './components/Preview/DialogPreview';
import { CastlevaniaPreview } from './components/Preview/CastlevaniaPreview';
import { PokemonPreview } from './components/Preview/PokemonPreview';
import { PokemonFrlgPreview } from './components/Preview/PokemonFrlgPreview';
import { PokemonRsePreview } from './components/Preview/PokemonRsePreview';
import { MmbnPreview } from './components/Preview/MmbnPreview';
import { autoAdjustPokemonLuaText, createPokemonTextMeasurer } from './utils/pokemonAutoAdjust';
import { usePreviewState } from './usePreviewState';

const gameOptions = [
  { value: 'mmbn1', label: 'MegaMan Battle Network' },
  { value: 'mmbn2', label: 'MegaMan Battle Network 2' },
  { value: 'mmbn3', label: 'MegaMan Battle Network 3' },
  { value: 'mmbn4', label: 'MegaMan Battle Network 4' },
  { value: 'mmbn5', label: 'MegaMan Battle Network 5' },
  { value: 'castlevania', label: 'Castlevania: Dawn of Sorrow' },
  { value: 'mzm-vanilla', label: 'Metroid Zero Mission' },
  { value: 'mf-vanilla', label: 'Metroid Fusion' },
  { value: 'pokemon-gen1', label: 'Pokémon Red/Blue/Yellow' },
  { value: 'pokemon-gen2', label: 'Pokémon Gold/Silver/Crystal' },
  { value: 'pokemon-frlg', label: 'Pokémon FireRed/LeafGreen' },
  { value: 'pokemon-rse', label: 'Pokémon Ruby/Sapphire/Emerald' }
];

const gameGroups = [
  { label: 'MMBN', options: gameOptions.slice(0, 5) },
  { label: 'Castlevania', options: gameOptions.slice(5, 6) },
  { label: 'Metroid', options: gameOptions.slice(6, 8) },
  { label: 'Pokemon', options: gameOptions.slice(8) }
];

const mmbnPreviewOptions: Record<string, Array<{ value: string; label: string }>> = {
  mmbn1: [
    { value: 'mmbn1_dialogues', label: 'Dialogues' },
    { value: 'mmbn1_chips', label: 'Chips' }
  ],
  mmbn2: [
    { value: 'mmbn2_dialogues', label: 'Dialogues' },
    { value: 'mmbn2_dialogues_vwf', label: 'Dialogues (VWF)' },
    { value: 'mmbn2_chips', label: 'Chips' },
    { value: 'mmbn2_chips_vwf', label: 'Chips (VWF)' }
  ],
  mmbn3: [
    { value: 'mmbn3_dialogues', label: 'Dialogues' },
    { value: 'mmbn3_dialogues_vwf', label: 'Dialogues (VWF)' },
    { value: 'mmbn3_chips', label: 'Chips' },
    { value: 'mmbn3_chips_vwf', label: 'Chips (VWF)' }
  ],
  mmbn4: [
    { value: 'mmbn4_dialogues', label: 'Dialogues' },
    { value: 'mmbn4_dialogues_vwf_ptbr', label: 'Dialogues (VWF PT-BR)' },
    { value: 'mmbn4_chips', label: 'Chips' }
  ],
  mmbn5: [
    { value: 'mmbn5_dialogues', label: 'Dialogues' },
    { value: 'mmbn5_dialogues_vwf_ptbr', label: 'Dialogues (VWF PT-BR)' },
    { value: 'mmbn5_chips', label: 'Chips' }
  ]
};

const dialogOptions = [
  { value: 'mfdialog', label: 'MF Dialog' },
  { value: 'multilines-black', label: 'Multilines (Black)' },
  { value: 'multilines-elevator', label: 'Multilines (Elevator)' },
  { value: 'multilines-zerosuit', label: 'Multilines (Zero Suit)' },
  { value: 'twolines', label: 'Twolines' }
];

function getExpectedFormat(game: string): string {
  if (game.startsWith('mmbn')) {
    return '.tpl or .tlp';
  }
  if (game === 'castlevania') {
    return '.csv';
  }
  if (game === 'pokemon-frlg' || game === 'pokemon-rse') {
    return '.lua, .xml, or .c';
  }
  return '.asm';
}

export const App: React.FC = () => {
  const {
    configuration,
    preview,
    initialized,
    updateConfiguration,
    pokemonAutoAdjustRequest,
    pokemonAutoAdjustStatus,
    requestPokemonAutoAdjust,
    showPokemonAutoAdjustMessage
  } = usePreviewState();
  const [autoAdjustCalculating, setAutoAdjustCalculating] = React.useState(false);
  const game = configuration.game;
  const isMmbn = game.startsWith('mmbn');
  const isMetroid = game.startsWith('mzm-') || game.startsWith('mf-');
  const isPokemonGen1 = game === 'pokemon-gen1';
  const isPokemonGen2 = game === 'pokemon-gen2';
  const isPokemon = isPokemonGen1 || isPokemonGen2;
  const isPokemonFrlg = game === 'pokemon-frlg';
  const isPokemonRse = game === 'pokemon-rse';
  const isPokemonGame = isPokemon || isPokemonFrlg || isPokemonRse;
  const selectedMetroidFontType = game === 'mzm-vanilla'
    ? configuration.metroidFontType === 'projectzm' ? 'projectzm' : 'vanilla'
    : configuration.metroidFontType === 'mzmlike' ? 'mzmlike' : 'vanilla';
  const metroidGameType = game === 'mzm-vanilla'
    ? selectedMetroidFontType === 'projectzm' ? 'mzm-projectzm' : 'mzm-vanilla'
    : selectedMetroidFontType === 'mzmlike' ? 'mf-mzmlike' : 'mf-vanilla';
  const previewOptions = mmbnPreviewOptions[game] ?? [];
  const selectedMmbnPreviewType = previewOptions.some(
    (option) => option.value === configuration.mmbnPreviewType
  )
    ? configuration.mmbnPreviewType
    : previewOptions[0]?.value;

  const getPokemonDefaultRival = (selectedGame: string): string | null => (
    selectedGame === 'pokemon-gen2' ? 'Silver'
      : selectedGame === 'pokemon-gen1' ? 'Blue'
        : null
  );

  const changeGame = (newGame: string) => {
    updateConfiguration('game', newGame);
    const previousDefaultRival = getPokemonDefaultRival(game);
    const newDefaultRival = getPokemonDefaultRival(newGame);
    if (
      previousDefaultRival
      && newDefaultRival
      && configuration.pokemonReplacements.rivalName === previousDefaultRival
    ) {
      updateConfiguration('pokemonReplacements', {
        ...configuration.pokemonReplacements,
        rivalName: newDefaultRival
      });
    }
    if (
      (newGame === 'mzm-vanilla' && configuration.metroidFontType === 'mzmlike')
      || (newGame === 'mf-vanilla' && configuration.metroidFontType === 'projectzm')
    ) {
      updateConfiguration('metroidFontType', 'vanilla');
    }
    const newPreviewOptions = mmbnPreviewOptions[newGame];
    if (newPreviewOptions && !newPreviewOptions.some(
      (option) => option.value === configuration.mmbnPreviewType
    )) {
      updateConfiguration('mmbnPreviewType', newPreviewOptions[0].value);
    }
  };

  const runPokemonAutoAdjust = async () => {
    const autoAdjustContext = preview.pokemonAutoAdjust;
    if (!autoAdjustContext) {
      showPokemonAutoAdjustMessage('Place the cursor inside a Pokemon Lua entry before running Auto-Adjust.', false);
      return;
    }

    setAutoAdjustCalculating(true);
    let measurer: Awaited<ReturnType<typeof createPokemonTextMeasurer>> | undefined;
    try {
      measurer = await createPokemonTextMeasurer();
      const adjustedText = autoAdjustPokemonLuaText(
        autoAdjustContext.sourceText,
        configuration.pokemonReplacements,
        measurer.measure,
        measurer.maxWidth,
        configuration.pokemonGender
      );
      if (adjustedText === autoAdjustContext.sourceText) {
        showPokemonAutoAdjustMessage('The text already fits within the VWF line width.', true);
        return;
      }

      requestPokemonAutoAdjust(autoAdjustContext, adjustedText);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      showPokemonAutoAdjustMessage(`Auto-Adjust failed: ${detail}`, false);
    } finally {
      measurer?.dispose();
      setAutoAdjustCalculating(false);
    }
  };

  React.useEffect(() => {
    if (pokemonAutoAdjustRequest > 0) {
      void runPokemonAutoAdjust();
    }
  }, [pokemonAutoAdjustRequest]);

  if (!initialized) {
    return <main className="app-shell">Loading preview settings...</main>;
  }

  return (
    <main className="app-shell">
      <div className="controls">
        <label className="control-group">
          <span>Game</span>
          <select
            className="game-select"
            value={game}
            onChange={(event) => changeGame(event.target.value)}
          >
            {gameGroups.map((group) => (
              <optgroup label={group.label} key={group.label}>
                {group.options.map((option) => (
                  <option value={option.value} key={option.value}>{option.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        {isMmbn && (
          <label className="control-group">
            <span>Preview</span>
            <select
              value={selectedMmbnPreviewType}
              onChange={(event) => updateConfiguration('mmbnPreviewType', event.target.value)}
            >
              {previewOptions.map((option) => (
                <option value={option.value} key={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}

        {isMetroid && (
          <label className="control-group">
            <span>Dialog</span>
            <select
              value={configuration.metroidDialogType}
              onChange={(event) => updateConfiguration('metroidDialogType', event.target.value)}
            >
              {dialogOptions.map((option) => (
                <option value={option.value} key={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}

        {isMetroid && (
          <label className="control-group">
            <span>Font type</span>
            <select
              value={selectedMetroidFontType}
              onChange={(event) => updateConfiguration('metroidFontType', event.target.value)}
            >
              {game === 'mzm-vanilla' ? (
                <>
                  <option value="vanilla">Vanilla</option>
                  <option value="projectzm">ProjectZM</option>
                </>
              ) : (
                <>
                  <option value="vanilla">Vanilla</option>
                  <option value="mzmlike">MZM-like</option>
                </>
              )}
            </select>
          </label>
        )}

        {isPokemonGame && (
          <label className="control-group">
            <span>Preview type</span>
            {isPokemonFrlg ? (
              <select
                className="pokemon-frlg-preview-type"
                value={configuration.pokemonFrlgFontType}
                onChange={(event) => updateConfiguration('pokemonFrlgFontType', event.target.value)}
              >
                <option value="normal">Normal</option>
                <option value="small">Small</option>
                <option value="extraSmall">Extra small (Breno)</option>
              </select>
            ) : isPokemonRse ? (
              <select
                className="pokemon-rse-preview-type"
                value={configuration.pokemonRseFontType}
                onChange={(event) => updateConfiguration('pokemonRseFontType', event.target.value)}
              >
                <option value="normal">Normal</option>
                <option value="narrow">Narrow</option>
                <option value="small">Small</option>
                <option value="smallNarrow">Small Narrow</option>
                <option value="short">Short</option>
              </select>
            ) : (
              <select
                value={configuration.pokemonPreviewType}
                onChange={(event) => updateConfiguration('pokemonPreviewType', event.target.value)}
              >
                <option value="pokemon_cwf_og">CWF (Original)</option>
                <option value="pokemon_vwf_gen1recomp">VWF (gen1recomp)</option>
              </select>
            )}
          </label>
        )}

        {isPokemonGame && !isPokemonGen1 && (
          <label className="control-group">
            <span>Character gender</span>
            <select
              value={isPokemon
                ? configuration.pokemonGender
                : isPokemonFrlg ? configuration.pokemonFrlgGender : configuration.pokemonRseGender}
              onChange={(event) => updateConfiguration(
                isPokemon ? 'pokemonGender' : isPokemonFrlg ? 'pokemonFrlgGender' : 'pokemonRseGender',
                event.target.value
              )}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
        )}

      {game !== 'castlevania' && (
          <label className="control-group">
            <span>Zoom</span>
            <select
              value={configuration.zoom}
              onChange={(event) => updateConfiguration('zoom', Number(event.target.value))}
            >
              {[1, 1.5, 2, 3].map((zoom) => <option value={zoom} key={zoom}>{zoom}x</option>)}
            </select>
          </label>
        )}
      </div>

      {isPokemon && (
        <details className="replacement-patterns">
          <summary>Replacement patterns</summary>
          <fieldset className="replacement-patterns-fields">
            <label>
              <span>Pokémon (#)</span>
              <input
                type="text"
                value={configuration.pokemonReplacements.pokemonName}
                onChange={(event) => updateConfiguration('pokemonReplacements', {
                  ...configuration.pokemonReplacements,
                  pokemonName: event.target.value
                })}
              />
            </label>
            <label>
              <span>Player ({'{PLAYER}'} / {'<PLAYER>'})</span>
              <input
                type="text"
                value={configuration.pokemonReplacements.playerName}
                onChange={(event) => updateConfiguration('pokemonReplacements', {
                  ...configuration.pokemonReplacements,
                  playerName: event.target.value
                })}
              />
            </label>
            <label>
              <span>Rival ({'{RIVAL}'} / {'<RIVAL>'})</span>
              <input
                type="text"
                value={configuration.pokemonReplacements.rivalName}
                onChange={(event) => updateConfiguration('pokemonReplacements', {
                  ...configuration.pokemonReplacements,
                  rivalName: event.target.value
                })}
              />
            </label>
            <label>
              <span>String buffer ({'{STRBUF}'} / {'{TARGET}'} / {'{USER}'} / {'{ENEMY}'} / {'<STRBUF>'} / %s)</span>
              <input
                type="text"
                value={configuration.pokemonReplacements.stringBuffer}
                onChange={(event) => updateConfiguration('pokemonReplacements', {
                  ...configuration.pokemonReplacements,
                  stringBuffer: event.target.value
                })}
              />
            </label>
            <label>
              <span>Number ({'{NUM}'} / {'<NUM>'})</span>
              <input
                type="text"
                value={configuration.pokemonReplacements.number}
                onChange={(event) => updateConfiguration('pokemonReplacements', {
                  ...configuration.pokemonReplacements,
                  number: event.target.value
                })}
              />
            </label>
          </fieldset>
        </details>
      )}

      {isPokemonFrlg && (
        <details className="replacement-patterns">
          <summary>Replacement patterns</summary>
          <fieldset className="replacement-patterns-fields">
            <label>
              <span>Player ({'{PLAYER}'} / {'{01}'})</span>
              <input
                type="text"
                value={configuration.pokemonFrlgReplacements.playerName}
                onChange={(event) => updateConfiguration('pokemonFrlgReplacements', {
                  ...configuration.pokemonFrlgReplacements,
                  playerName: event.target.value
                })}
              />
            </label>
            <label>
              <span>Rival ({'{RIVAL}'} / {'{06}'})</span>
              <input
                type="text"
                value={configuration.pokemonFrlgReplacements.rivalName}
                onChange={(event) => updateConfiguration('pokemonFrlgReplacements', {
                  ...configuration.pokemonFrlgReplacements,
                  rivalName: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_1}'}</span>
              <input
                type="text"
                value={configuration.pokemonFrlgReplacements.stringVar1}
                onChange={(event) => updateConfiguration('pokemonFrlgReplacements', {
                  ...configuration.pokemonFrlgReplacements,
                  stringVar1: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_2}'}</span>
              <input
                type="text"
                value={configuration.pokemonFrlgReplacements.stringVar2}
                onChange={(event) => updateConfiguration('pokemonFrlgReplacements', {
                  ...configuration.pokemonFrlgReplacements,
                  stringVar2: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_3}'}</span>
              <input
                type="text"
                value={configuration.pokemonFrlgReplacements.stringVar3}
                onChange={(event) => updateConfiguration('pokemonFrlgReplacements', {
                  ...configuration.pokemonFrlgReplacements,
                  stringVar3: event.target.value
                })}
              />
            </label>
          </fieldset>
        </details>
      )}

      {isPokemonRse && (
        <details className="replacement-patterns">
          <summary>Replacement patterns</summary>
          <fieldset className="replacement-patterns-fields">
            <label>
              <span>Player ({'{PLAYER}'} / {'{01}'})</span>
              <input
                type="text"
                value={configuration.pokemonRseReplacements.playerName}
                onChange={(event) => updateConfiguration('pokemonRseReplacements', {
                  ...configuration.pokemonRseReplacements,
                  playerName: event.target.value
                })}
              />
            </label>
            <label>
              <span>Rival ({'{RIVAL}'} / {'{06}'})</span>
              <input
                type="text"
                value={configuration.pokemonRseReplacements.rivalName}
                onChange={(event) => updateConfiguration('pokemonRseReplacements', {
                  ...configuration.pokemonRseReplacements,
                  rivalName: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_1}'}</span>
              <input
                type="text"
                value={configuration.pokemonRseReplacements.stringVar1}
                onChange={(event) => updateConfiguration('pokemonRseReplacements', {
                  ...configuration.pokemonRseReplacements,
                  stringVar1: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_2}'}</span>
              <input
                type="text"
                value={configuration.pokemonRseReplacements.stringVar2}
                onChange={(event) => updateConfiguration('pokemonRseReplacements', {
                  ...configuration.pokemonRseReplacements,
                  stringVar2: event.target.value
                })}
              />
            </label>
            <label>
              <span>{'{STR_VAR_3}'}</span>
              <input
                type="text"
                value={configuration.pokemonRseReplacements.stringVar3}
                onChange={(event) => updateConfiguration('pokemonRseReplacements', {
                  ...configuration.pokemonRseReplacements,
                  stringVar3: event.target.value
                })}
              />
            </label>
          </fieldset>
        </details>
      )}

      {preview.status === 'ready' && isMmbn && (
        <MmbnPreview
          strings={preview.strings}
          previewType={selectedMmbnPreviewType ?? 'mmbn1_dialogues'}
          zoom={configuration.zoom}
        />
      )}
      {preview.status === 'ready' && game === 'castlevania' && (
        <CastlevaniaPreview strings={preview.strings} />
      )}
      {preview.status === 'ready' && isMetroid && (
        <div className="metroid-preview">
          <DialogPreview
            currentLine={{
              fileName: preview.fileName ?? '',
              lineNumber: 0,
              column: 0,
              blockName: preview.blockName ?? null,
              strings: preview.strings,
              timestamp: ''
            }}
            gameType={metroidGameType}
            dialogType={configuration.metroidDialogType}
            zoom={configuration.zoom}
          />
        </div>
      )}
      {preview.status === 'ready' && isPokemon && (
        <PokemonPreview
          windows={preview.pokemonWindows ?? (preview.strings.length > 0
            ? [{ lines: preview.strings.slice(0, 2), continuation: false }]
            : [])}
          previewType={configuration.pokemonPreviewType}
          zoom={configuration.zoom}
          replacements={configuration.pokemonReplacements}
          gender={configuration.pokemonGender}
        />
      )}
      {preview.status === 'ready' && isPokemonFrlg && (
        <PokemonFrlgPreview
          windows={preview.pokemonWindows ?? []}
          zoom={configuration.zoom}
          replacements={configuration.pokemonFrlgReplacements}
          gender={configuration.pokemonFrlgGender}
          fontType={configuration.pokemonFrlgFontType}
        />
      )}
      {preview.status === 'ready' && isPokemonRse && (
        <PokemonRsePreview
          windows={preview.pokemonWindows ?? []}
          zoom={configuration.zoom}
          fontType={configuration.pokemonRseFontType}
          replacements={configuration.pokemonRseReplacements}
          gender={configuration.pokemonRseGender}
        />
      )}
      {preview.status === 'ready'
        && isPokemon
        && configuration.pokemonPreviewType === 'pokemon_vwf_gen1recomp'
        && preview.pokemonAutoAdjust && (
        <div className="pokemon-auto-adjust">
          <button
            type="button"
            className="pokemon-auto-adjust-button"
            onClick={() => void runPokemonAutoAdjust()}
            disabled={autoAdjustCalculating || pokemonAutoAdjustStatus.state === 'pending'}
            title="Reflows dialogue lines to fit the VWF width. Shortcut: Ctrl+Alt+A"
            aria-label="Auto-Adjust dialogue lines to fit the VWF width (Ctrl+Alt+A)"
          >
            {autoAdjustCalculating
              ? 'Calculating…'
              : pokemonAutoAdjustStatus.state === 'pending' ? 'Applying…' : 'Auto-Adjust'}
          </button>
          {pokemonAutoAdjustStatus.message && (
            <div
              className={`pokemon-auto-adjust-message pokemon-auto-adjust-message--${pokemonAutoAdjustStatus.state}`}
              role="status"
            >
              {pokemonAutoAdjustStatus.message}
            </div>
          )}
        </div>
      )}

      {preview.status !== 'ready' && (
        <div className="preview-message">
          {preview.status === 'no-editor' && 'Open a supported script and place the cursor in a dialogue block.'}
          {preview.status === 'unsupported-file' && `This game expects ${preview.expectedExtension ?? getExpectedFormat(game)} files.`}
          {preview.status === 'no-block' && 'No previewable text block was found at the cursor.'}
          {preview.fileName && <small>{preview.fileName}</small>}
        </div>
      )}
    </main>
  );
};
