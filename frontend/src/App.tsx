import { useEffect, useState } from 'react';
import { PodProvider, usePod } from '@/provider/pod-provider';
import { PedalCard, ParamEditor, LoadingOverlay } from '@/components';
import { model } from '@/../wailsjs/go/models';

function TopBar() {
  const { isStarted, device, devices, connect, stopError } = usePod();
  const [selected, setSelected] = useState<string>('');

  // Auto-select the first detected device so Connect is available immediately.
  useEffect(() => {
    if (Array.isArray(devices) && devices.length > 0 && !selected) {
      setSelected(devices[0][0]);
    }
  }, [devices, selected]);

  const isScanned = Array.isArray(devices) && devices.length > 0;

  return (
    <div className="topbar">
      <div className="brand">
        LP<span className="dot">Edit</span>
      </div>
      <span className={`status-dot ${isStarted ? 'started' : 'stopped'}`} />
      <span className="text-sm text-[--fg-dim]">
        {isStarted ? device : stopError || 'Disconnected'}
      </span>
      <div className="flex-1" />
      {!isStarted && (
        <>
          <select
            className="mod-select"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}>
            {(isScanned ? devices : []).map((d) => (
              <option key={d[0]} value={d[0]}>
                {d[1] || d[0]}
              </option>
            ))}
          </select>
          <button
            className="mod-btn primary"
            disabled={!selected}
            onClick={() => connect(selected)}>
            Connect
          </button>
        </>
      )}
      {isStarted && (
        <button className="mod-btn" onClick={() => void connect(device)}>
          Reconnect
        </button>
      )}
    </div>
  );
}

function Sidebar() {
  const { pod, currentPresetId, currentSetId, setPreset } = usePod();
  const set = pod.sets[currentSetId ?? -1];
  const sets = (pod.sets ?? []).filter(Boolean);

  return (
    <div className="sidebar">
      <div className="side-section">
        <div className="side-title">Set List</div>
        <select
          className="mod-select mb-3"
          value={currentSetId === undefined ? '' : String(currentSetId)}
          disabled={sets.length === 0}
          onChange={(e) => {
            const id = Number(e.target.value);
            if (!Number.isNaN(id)) setPreset(currentPresetId ?? 0, id);
          }}>
          {sets.length === 0 && (
            <option value="" disabled>
              —
            </option>
          )}
          {sets.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.name || `Set ${s.id + 1}`}
            </option>
          ))}
        </select>
        <div className="side-title">Presets</div>
        <div className="preset-list">
          {set?.presets?.map((preset) => {
            const sel = preset.id === currentPresetId;
            return (
              <div
                key={preset.id}
                className={`preset-item ${sel ? 'selected' : ''}`}
                onClick={() => preset.setId !== undefined ? setPreset(preset.id, preset.setId) : undefined}>
                <span className="idx">{preset.idStr}</span>
                <span className="truncate">{preset.name}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ChainProps {
  selectedId?: number;
  onSelect: (id: number) => void;
}

function Chain({ selectedId, onSelect }: ChainProps) {
  const {
    pod,
    currentPresetId,
    currentSetId,
    setActive,
    setPedalBoardItemPosition,
  } = usePod();
  const [dragId, setDragId] = useState<number | undefined>();
  const set = pod.sets[currentSetId ?? -1];
  const preset = currentPresetId === undefined ? undefined : set?.presets[currentPresetId];
  const items = preset?.items ?? [];

  const pedals = items
    .filter((it) => it && it.kind === 'pedal')
    .sort((a, b) => a.pos - b.pos);
  const amps = items.filter((it) => it && it.kind === 'amp');
  const cabs = items.filter((it) => it && it.kind === 'cab');
  const dts = preset?.dts ?? [];

  const dropOn = (target: model.PedalBoardItem) => (e: React.DragEvent) => {
    e.preventDefault();
    if (dragId === undefined) return;
    setPedalBoardItemPosition(dragId, target.pos, target.posType ?? 0);
    setDragId(undefined);
  };

  if (!preset) {
    return (
      <div className="chain">
        <div className="text-[--fg-dim] h-full flex items-center justify-center">
          Connect a device to load presets.
        </div>
      </div>
    );
  }

  const inputCard = model.PedalBoardItem.createFrom({
    id: 99, name: 'In', kind: 'mixer', active: true, pos: 0, posType: 0, type: 0, params: [],
  });

  return (
    <div className="chain">
      <div className="chain-section-label">FX Chain</div>
      <div className="chain-row flex-wrap">
        <PedalCard item={inputCard} selected={false} label="Input" />
        {pedals.map((pedal, i) => (
          <PedalCard
            key={pedal.id}
            item={pedal}
            label={String(i + 1)}
            selected={selectedId === pedal.id}
            onClick={() => onSelect(pedal.id)}
            onToggle={(a) => setActive(pedal.id, a)}
            onDragStart={(e) => {
              setDragId(pedal.id);
              e.dataTransfer.setData('text/plain', String(pedal.id));
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={dropOn(pedal)}
          />
        ))}
      </div>

      <div className="chain-section-label" style={{ marginTop: 24 }}>
        Amp / Cab
      </div>
      <div className="chain-row flex-wrap">
        {amps.map((amp) => (
          <PedalCard
            key={amp.id}
            item={amp}
            selected={selectedId === amp.id}
            onClick={() => onSelect(amp.id)}
          />
        ))}
      </div>
      <div className="chain-row flex-wrap" style={{ marginTop: 8 }}>
        {cabs.map((cab) => (
          <PedalCard
            key={cab.id}
            item={cab}
            selected={selectedId === cab.id}
            onClick={() => onSelect(cab.id)}
          />
        ))}
      </div>

      {dts.length > 0 && (
        <>
          <div className="chain-section-label" style={{ marginTop: 24 }}>
            Dream Rig
          </div>
          <div className="chain-row flex-wrap">
            {dts.map((dt) => (
              <PedalCard key={dt.id} item={dtToItem(dt)} selected={false} label={`DT ${dt.id + 1}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

interface ParamsProps {
  selectedId?: number;
  onClose: () => void;
}

function ParamsPanel({ selectedId, onClose }: ParamsProps) {
  const { pod, currentPresetId, currentSetId } = usePod();
  const set = pod.sets[currentSetId ?? -1];
  const preset = currentPresetId === undefined ? undefined : set?.presets[currentPresetId];
  const item = selectedId === undefined ? undefined : preset?.items?.[selectedId];

  return (
    <div className="devices">
      {item ? (
        <ParamEditor item={item} preset={preset} close={onClose} />
      ) : (
        <div className="h-full flex items-center justify-center text-[--fg-dim]">
          Select a block in the chain to edit it.
        </div>
      )}
    </div>
  );
}

function Workspace() {
  const [selectedId, setSelectedId] = useState<number | undefined>();
  return (
    <>
      <TopBar />
      <Sidebar />
      <Chain selectedId={selectedId} onSelect={setSelectedId} />
      <ParamsPanel selectedId={selectedId} onClose={() => setSelectedId(undefined)} />
      <LoadingOverlay />
    </>
  );
}

export function App() {
  return (
    <PodProvider>
      <div className="app-frame">
        <Workspace />
      </div>
    </PodProvider>
  );
}

export default App;

// DT is a separate type; adapt it to the card view model (domain adapter).
function dtToItem(dt: model.DT): model.PedalBoardItem {
  return model.PedalBoardItem.createFrom({
    id: 200 + dt.id,
    name: dt.topology || `DT ${dt.id + 1}`,
    kind: 'dt',
    active: true,
    pos: 0,
    posType: 0,
    type: 0,
    params: [],
  });
}