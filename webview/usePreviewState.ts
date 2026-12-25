import { useEffect, useRef, useState } from 'react';
import type { PokemonAutoAdjustContext, PreviewConfiguration, PreviewData } from '../src/types';
import type { PreviewMessage } from './types';

const vscodeApi = acquireVsCodeApi();

const defaults: PreviewConfiguration = {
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

export interface PokemonAutoAdjustStatus {
  requestId: number | null;
  state: 'idle' | 'pending' | 'success' | 'error';
  message: string;
}

export function usePreviewState() {
  const [configuration, setConfiguration] = useState(defaults);
  const [preview, setPreview] = useState<PreviewData>({
    status: 'no-editor',
    game: defaults.game,
    strings: []
  });
  const [initialized, setInitialized] = useState(false);
  const [pokemonAutoAdjustStatus, setPokemonAutoAdjustStatus] = useState<PokemonAutoAdjustStatus>({
    requestId: null,
    state: 'idle',
    message: ''
  });
  const [pokemonAutoAdjustRequest, setPokemonAutoAdjustRequest] = useState(0);
  const nextAutoAdjustRequestId = useRef(0);
  const previewRef = useRef(preview);
  const requestedAutoAdjustLocation = useRef<{
    requestId: number;
    uri: string;
    lineNumber: number;
  } | null>(null);
  const appliedAutoAdjustLocation = useRef<{ uri: string; lineNumber: number } | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent<PreviewMessage>) => {
      const message = event.data;
      if (message.type === 'initialize' && message.configuration && message.preview) {
        previewRef.current = message.preview;
        setConfiguration(message.configuration);
        setPreview(message.preview);
        setInitialized(true);
      } else if (message.type === 'configuration' && message.data) {
        setConfiguration(message.data);
      } else if (message.type === 'preview' && message.data) {
        previewRef.current = message.data;
        setPreview(message.data);
        const appliedLocation = appliedAutoAdjustLocation.current;
        const currentLocation = message.data.pokemonAutoAdjust;
        if (
          appliedLocation
          && (
            currentLocation?.uri !== appliedLocation.uri
            || currentLocation.lineNumber !== appliedLocation.lineNumber
          )
        ) {
          appliedAutoAdjustLocation.current = null;
          setPokemonAutoAdjustStatus((current) => current.state === 'success'
            ? { requestId: null, state: 'idle', message: '' }
            : current);
        }
      } else if (message.type === 'pokemonAutoAdjustResult') {
        const requestedLocation = requestedAutoAdjustLocation.current;
        if (requestedLocation?.requestId === message.requestId && message.success) {
          const currentLocation = previewRef.current.pokemonAutoAdjust;
          if (
            currentLocation?.uri === requestedLocation.uri
            && currentLocation.lineNumber === requestedLocation.lineNumber
          ) {
            appliedAutoAdjustLocation.current = {
              uri: requestedLocation.uri,
              lineNumber: requestedLocation.lineNumber
            };
            setPokemonAutoAdjustStatus((current) => current.requestId === message.requestId
              ? {
                requestId: message.requestId,
                state: 'success',
                message: message.detail
              }
              : current);
          } else {
            setPokemonAutoAdjustStatus((current) => current.requestId === message.requestId
              ? { requestId: null, state: 'idle', message: '' }
              : current);
          }
        } else {
          setPokemonAutoAdjustStatus((current) => current.requestId === message.requestId
            ? {
              requestId: message.requestId,
              state: message.success ? 'success' : 'error',
              message: message.detail
            }
            : current);
        }
      } else if (message.type === 'runPokemonAutoAdjust') {
        setPokemonAutoAdjustRequest((current) => current + 1);
      }
    };

    window.addEventListener('message', onMessage);
    vscodeApi.postMessage({ type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const updateConfiguration = (
    key: keyof PreviewConfiguration,
    value: string
      | number
      | PreviewConfiguration['pokemonReplacements']
      | PreviewConfiguration['pokemonFrlgReplacements']
  ) => {
    setConfiguration((current) => ({ ...current, [key]: value }));
    vscodeApi.postMessage({ type: 'updateConfig', key, value });
  };

  const requestPokemonAutoAdjust = (
    context: PokemonAutoAdjustContext,
    adjustedText: string
  ) => {
    const requestId = nextAutoAdjustRequestId.current + 1;
    nextAutoAdjustRequestId.current = requestId;
    requestedAutoAdjustLocation.current = {
      requestId,
      uri: context.uri,
      lineNumber: context.lineNumber
    };
    setPokemonAutoAdjustStatus({ requestId, state: 'pending', message: 'Applying Auto-Adjust…' });
    vscodeApi.postMessage({
      type: 'applyPokemonAutoAdjust',
      requestId,
      context,
      adjustedText
    });
  };

  const showPokemonAutoAdjustMessage = (message: string, success: boolean) => {
    setPokemonAutoAdjustStatus({
      requestId: null,
      state: success ? 'success' : 'error',
      message
    });
  };

  return {
    configuration,
    preview,
    initialized,
    updateConfiguration,
    pokemonAutoAdjustRequest,
    pokemonAutoAdjustStatus,
    requestPokemonAutoAdjust,
    showPokemonAutoAdjustMessage
  };
}
