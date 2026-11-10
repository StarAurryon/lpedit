import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { EventsOn, EventsOff } from '@/../wailsjs/runtime';
import {
  ListDevices,
  GetAmpType,
  GetCabType,
  GetPedalType,
  Start,
  Stop,
  SetAmpActive,
  SetAmpParameterValue,
  SetAmpType,
  SetCabParameterValue,
  SetCabType,
  SetPedalActive,
  SetPedalBoardItemActive,
  SetPedalBoardItemPosition,
  SetPedalType,
  SetPedalParameterValue,
  SetPreset,
  GetCurrentDevice,
  SavePreset,
  ReloadPreset,
  SetCurrentPresetName,
  SetPedalBoardParameterValue,
} from '@/../wailsjs/go/main/App';
import { model } from '@/../wailsjs/go/models';

interface PodStatus {
  isStarted: boolean;
  device: string;
  stopError?: string;
  loading: boolean;
  progress?: number;
  pod: model.Pod;
  currentSetId?: number;
  currentPresetId?: number;
  devices: string[][];
  ampTypes: string[];
  cabTypes: string[];
  pedalTypes: Record<string, string[]>;
  connect: (device: string) => Promise<boolean>;
  setPreset: (presetId: number, setId: number) => void;
  setActive: (itemId: number, active: boolean) => void;
  setAmpType: (id: number, type: string) => void;
  setCabType: (id: number, type: string) => void;
  setPedalType: (pedal: number, type: string, modelName: string) => void;
  setParam: (itemId: number, paramId: number, value: string) => void;
  setPedalBoardItemPosition: (itemId: number, pos: number, posType: number) => void;
  // Unsaved user edits, as distinct (control, item) change keys.
  dirty: number;
  save: () => Promise<void>;
  reload: () => void;
  setPresetName: (name: string) => void;
  setBoardParam: (paramId: number, value: string) => void;
}

const noop = async () => {};

const PodContext = createContext<PodStatus>({
  isStarted: false,
  device: '',
  loading: false,
  pod: new model.Pod({ sets: [] }),
  devices: [],
  ampTypes: [],
  cabTypes: [],
  pedalTypes: {},
  connect: async () => false,
  setPreset: noop,
  setActive: noop,
  setAmpType: noop,
  setCabType: noop,
  setPedalType: noop,
  setParam: noop,
  setPedalBoardItemPosition: noop,
  dirty: 0,
  save: noop,
  reload: noop,
  setPresetName: noop,
  setBoardParam: noop,
});

export const usePod = () => useContext(PodContext);

const emptyPod = () => new model.Pod({ sets: [] });

function upsertSet(pod: model.Pod, set: model.Set) {
  pod.sets = pod.sets ?? [];
  if (pod.sets.length > set.id) pod.sets[set.id] = set;
  else pod.sets.push(set);
  pod.currentSetId = set.id;
}

function upsertPreset(pod: model.Pod, preset: model.Preset) {
  pod.sets = pod.sets ?? [];
  if (pod.sets.length <= preset.setId) {
    pod.sets.push(new model.Set({ presets: [] }));
  }
  const st = pod.sets[preset.setId];
  st.presets = st.presets ?? [];
  if (st.presets.length > preset.id) st.presets[preset.id] = preset;
  else st.presets.push(preset);
  pod.currentPresetId = preset.id;
  pod.currentSetId = preset.setId;
}

export const PodProvider = ({ children }: PropsWithChildren) => {
  const [pod, setPod] = useState<model.Pod>(emptyPod());
  const podRef = useRef<model.Pod>(pod);
  const [device, setDevice] = useState<string>('');
  const [isStarted, setStarted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [stopError, setStopError] = useState<string | undefined>(undefined);
  const [devices, setDevices] = useState<string[][]>([]);
  const [ampTypes, setAmpTypes] = useState<string[]>([]);
  const [cabTypes, setCabTypes] = useState<string[]>([]);
  const [pedalTypes, setPedalTypes] = useState<Record<string, string[]>>({});
  const [dirty, setDirty] = useState(0);
  const touchedRef = useRef<Set<string>>(new Set());

  // Unsaved user edits, keyed per control: a knob drag emits many
  // parameterChange calls but counts as one change.
  const markDirty = (key: string) => {
    if (!touchedRef.current.has(key)) {
      touchedRef.current.add(key);
      setDirty(touchedRef.current.size);
    }
  };
  const clearDirty = () => {
    if (touchedRef.current.size === 0) return;
    touchedRef.current.clear();
    setDirty(0);
  };

  // Mutate a copy of the latest pod (via ref, so event callbacks don't
  // capture a stale snapshot across renders).
  const apply = (mut: (p: model.Pod) => void) => {
    const fresh = new model.Pod({
      sets: podRef.current.sets,
      currentSetId: podRef.current.currentSetId,
      currentPresetId: podRef.current.currentPresetId,
    });
    mut(fresh);
    podRef.current = fresh;
    setPod(fresh);
  };

  useEffect(() => {
    ListDevices().then(setDevices).catch(console.error);
    GetCurrentDevice().then(setDevice).catch(console.error);
    GetAmpType().then(setAmpTypes).catch(console.error);
    GetCabType().then(setCabTypes).catch(console.error);
    GetPedalType().then(setPedalTypes).catch(console.error);
    const off = [
      EventsOn('start', () => {
        setStarted(true);
        setStopError(undefined);
        setLoading(true);
        setProgress(0);
        setPod(emptyPod());
        clearDirty();
      }),
      EventsOn('stop', (err: string | null) => {
        if (err) setStopError(err);
        setStarted(false);
        setLoading(false);
        setProgress(undefined);
      }),
      EventsOn('statusProgress', (p: number) => {
        setProgress(p);
      }),
      EventsOn('initDone', () => {
        setLoading(false);
        setProgress(undefined);
      }),
      EventsOn('activeChange', (item: model.PedalBoardItem) => {
        apply((p) => {
          if (p.currentPresetId === undefined || p.currentSetId === undefined) return;
          const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
          const it = preset?.items?.find((i) => i && i.id === item.id);
          if (it) it.active = item.active;
        });
      }),
      EventsOn('parameterChange', (itemId: number, param: model.Parameter) => {
        apply((p) => {
          if (
            p.currentPresetId === undefined ||
            p.currentSetId === undefined
          ) {
            return;
          }
          const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
          if (!preset) return;

          if (itemId === undefined || itemId === null || itemId < 0) {
            // Preset-level parameter (input sources, guitar In-Z, tempo):
            // these are indexed 0..3 in parameters[].
            if (param.id < preset.parameters.length) {
              preset.parameters[param.id] = param;
            }
            return;
          }

          const item = preset.items?.find((i) => i && i.id === itemId);
          if (!item || !item.params) return;
          const idx = item.params.findIndex((pp) => pp && pp.id === param.id);
          if (idx >= 0) item.params[idx] = param;
        });
      }),
      EventsOn('presetChange', (preset: model.Preset) => {
        // An echo of our own edit (rename, position/model change, save)
        // carries the current identity; a preset switched on the device
        // does not, and discards any unsaved changes.
        const cur = podRef.current;
        if (
          cur.currentSetId !== undefined &&
          cur.currentPresetId !== undefined &&
          (cur.currentSetId !== preset.setId || cur.currentPresetId !== preset.id)
        ) {
          clearDirty();
        }
        apply((p) => upsertPreset(p, preset));
      }),
      EventsOn('setChange', (set: model.Set) => apply((p) => upsertSet(p, set))),
    ];
    return () => {
      off.forEach((f) => f && f());
      EventsOff('start');
    };
  }, []);

  const connect = async (dev: string) => {
    setDevice(dev);
    await Stop();
    await Start(dev);
    return true;
  };

  const setPreset = (presetId: number, setId: number) => SetPreset(presetId, setId);

  const setActive = (itemId: number, active: boolean) => {
    // Optimistic local update so the toggle flips instantly; the
    // activeChange event from the device echo confirms the state.
    markDirty(`active:${itemId}`);
    apply((p) => {
      if (p.currentPresetId === undefined || p.currentSetId === undefined) return;
      const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
      const it = preset?.items?.find((i) => i && i.id === itemId);
      if (it) it.active = active;
    });
    if (itemId === 0 || itemId === 2) SetAmpActive(itemId / 2, active);
    else if (itemId === 1 || itemId === 3) SetPedalBoardItemActive(itemId, active);
    else SetPedalActive(itemId - 4, active);
  };

  const setParam = (itemId: number, paramId: number, value: string) => {
    // Optimistic local update so the knob tracks the drag instantly;
    // the parameterChange event from the backend confirms with the
    // device-formatted value string.
    markDirty(`param:${itemId}:${paramId}`);
    apply((p) => {
      if (p.currentSetId === undefined || p.currentPresetId === undefined) return;
      const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
      if (!preset?.items) return;
      const item = preset.items.find((i) => i && i.id === itemId);
      const param = item?.params?.find((pp) => pp && pp.id === paramId);
      if (!param) return;
      const n = Number(value);
      if (Number.isFinite(n)) {
        param.valueNumber = Math.min(Math.max(n, param.min ?? n), param.max ?? n);
      }
    });

    if (itemId === 0 || itemId === 2) SetAmpParameterValue(itemId / 2, paramId, value);
    else if (itemId === 1 || itemId === 3) SetCabParameterValue(itemId / 2, paramId, value);
    else SetPedalParameterValue(itemId - 4, paramId, value);
  };

  const status: PodStatus = {
    isStarted,
    device,
    stopError,
    loading,
    progress,
    pod,
    currentSetId: pod.currentSetId,
    currentPresetId: pod.currentPresetId,
    connect,
    devices,
    ampTypes,
    cabTypes,
    pedalTypes,
    setPreset,
    setActive,
    setAmpType: (id, type) => {
      markDirty(`type:${id}`);
      SetAmpType(id, type);
    },
    setCabType: (id, type) => {
      markDirty(`type:${id}`);
      SetCabType(id, type);
    },
    setPedalType: (pedal, type, modelName) => {
      markDirty(`type:p${pedal}`);
      SetPedalType(pedal, type, modelName);
    },
    setParam,
    setPedalBoardItemPosition: (itemId, pos, posType) => {
      markDirty(`pos:${itemId}`);
      SetPedalBoardItemPosition(itemId, pos, posType);
    },
    dirty,
    save: async () => {
      await SavePreset();
      // The device slot now matches our edits; the presetChange echo that
      // follows carries the same identity and keeps this state.
      clearDirty();
    },
    reload: () => {
      // Discard: re-read the preset from the device; the echo reverts the UI.
      clearDirty();
      void ReloadPreset();
    },
    setPresetName: (name: string) => {
      markDirty('name');
      apply((p) => {
        if (p.currentSetId === undefined || p.currentPresetId === undefined) return;
        const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
        if (preset) preset.name = name;
      });
      SetCurrentPresetName(name);
    },
    setBoardParam: (paramId: number, value: string) => {
      markDirty(`board:${paramId}`);
      apply((p) => {
        if (p.currentSetId === undefined || p.currentPresetId === undefined) return;
        const preset = p.sets[p.currentSetId]?.presets[p.currentPresetId];
        const param = preset?.parameters?.find((pp) => pp && pp.id === paramId);
        if (!param) return;
        param.value = value;
        const n = Number(value);
        if (Number.isFinite(n)) param.valueNumber = n;
      });
      void SetPedalBoardParameterValue(paramId, value);
    },
  };

  return <PodContext.Provider value={status}>{children}</PodContext.Provider>;
};