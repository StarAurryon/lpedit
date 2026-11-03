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
  pedalTypes: Record<string, string[]>;
  connect: (device: string) => Promise<boolean>;
  setPreset: (presetId: number, setId: number) => void;
  setActive: (itemId: number, active: boolean) => void;
  setAmpType: (id: number, type: string) => void;
  setCabType: (id: number, type: string) => void;
  setPedalType: (pedal: number, type: string, modelName: string) => void;
  setParam: (itemId: number, paramId: number, value: string) => void;
  setPedalBoardItemPosition: (itemId: number, pos: number, posType: number) => void;
}

const noop = async () => {};

const PodContext = createContext<PodStatus>({
  isStarted: false,
  device: '',
  loading: false,
  pod: new model.Pod({ sets: [] }),
  devices: [],
  ampTypes: [],
  pedalTypes: {},
  connect: async () => false,
  setPreset: noop,
  setActive: noop,
  setAmpType: noop,
  setCabType: noop,
  setPedalType: noop,
  setParam: noop,
  setPedalBoardItemPosition: noop,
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
  const [pedalTypes, setPedalTypes] = useState<Record<string, string[]>>({});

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
    GetPedalType().then(setPedalTypes).catch(console.error);
    const off = [
      EventsOn('start', () => {
        setStarted(true);
        setStopError(undefined);
        setLoading(true);
        setProgress(0);
        setPod(emptyPod());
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
      EventsOn('presetChange', (preset: model.Preset) =>
        apply((p) => upsertPreset(p, preset)),
      ),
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
    if (itemId === 0 || itemId === 2) SetAmpActive(itemId / 2, active);
    else if (itemId === 1 || itemId === 3) SetPedalBoardItemActive(itemId, active);
    else SetPedalActive(itemId - 4, active);
  };

  const setParam = (itemId: number, paramId: number, value: string) => {
    // Optimistic local update so the knob tracks the drag instantly;
    // the parameterChange event from the backend confirms with the
    // device-formatted value string.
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
    pedalTypes,
    setPreset,
    setActive,
    setAmpType: (id, type) => SetAmpType(id, type),
    setCabType: (id, type) => SetCabType(id, type),
    setPedalType: (pedal, type, modelName) => SetPedalType(pedal, type, modelName),
    setParam,
    setPedalBoardItemPosition: (itemId, pos, posType) =>
      SetPedalBoardItemPosition(itemId, pos, posType),
  };

  return <PodContext.Provider value={status}>{children}</PodContext.Provider>;
};