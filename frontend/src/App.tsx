import { useEffect, useState } from 'react';
import { PodProvider, usePod } from '@/provider/pod-provider';
import { BlockPane, ChainBoard, LoadingOverlay } from '@/components';
import { I } from '@/components/ChainBoard';
import { model } from '@/../wailsjs/go/models';

function Sidebar() {
  const { isStarted, device, devices, stopError, connect, pod, currentPresetId, currentSetId, setPreset, dirty } = usePod();
  const [selected, setSelected] = useState<string>('');

  // Auto-select the first detected device so Connect is available immediately.
  useEffect(() => {
    if (Array.isArray(devices) && devices.length > 0 && !selected) {
      setSelected(devices[0][0]);
    }
  }, [devices, selected]);

  const devName = devices.find((d) => d[0] === device)?.[1] || device;
  const sets = (pod.sets ?? []).filter(Boolean);
  const curSet = sets[currentSetId ?? -1];
  const presets = (curSet?.presets ?? []).filter(Boolean);

  return (
    <aside className="side">
      <div className={`devcard ${isStarted ? '' : 'off'}`}>
        <div className="well"><I name="tp-pedal" s={18} /></div>
        <div className="grow">
          <div className="nm ell">{isStarted ? devName || 'POD' : 'POD HD'}</div>
          <div className="st">
            <span className="dot" />
            {isStarted ? `Connected · ${device}` : stopError || 'Not connected'}
          </div>
        </div>
      </div>
      {!isStarted && (
        <div className="devconn">
          <select className="mod-select" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {(devices ?? []).map((d) => (
              <option key={d[0]} value={d[0]}>{d[1] || d[0]}</option>
            ))}
          </select>
          <button className="btn primary sm" disabled={!selected} onClick={() => void connect(selected)}>
            Connect
          </button>
        </div>
      )}
      <div className="sec"><span className="t">Set list</span></div>
      <div style={{ padding: '0 10px' }}>
        <select
          className="mod-select"
          style={{ width: '100%' }}
          value={currentSetId === undefined ? '' : String(currentSetId)}
          disabled={sets.length === 0}
          onChange={(e) => {
            const id = Number(e.target.value);
            if (!Number.isNaN(id)) setPreset(currentPresetId ?? 0, id);
          }}>
          {sets.length === 0 && <option value="" disabled>—</option>}
          {sets.map((s) => (
            <option key={s.id} value={String(s.id)}>{s.name || `Set ${s.id + 1}`}</option>
          ))}
        </select>
      </div>
      <div className="sec">
        <span className="t">Presets</span>
        <span className="aside">{presets.length ? `${currentPresetId! + 1} of ${presets.length}` : ''}</span>
      </div>
      <div className="plist">
        {presets.map((preset) => {
          const sel = preset.id === currentPresetId;
          return (
            <div
              key={preset.id}
              className={`prow ${sel ? 'sel' : ''} ${preset.id % 4 === 0 ? 'bank' : ''}`}
              onClick={() => preset.setId !== undefined && setPreset(preset.id, preset.setId)}>
              <span className="sl num">{preset.idStr}</span>
              <span className="nm">{preset.name || '(empty)'}</span>
              <span className="mk">
                {sel && dirty > 0 && <span className="edited" title="unsaved changes" />}
              </span>
            </div>
          );
        })}
        <div className="fade" />
      </div>
      <div className="sfoot">
        {isStarted ? (
          <>
            <span className="ok"><I name="check" s={14} /></span>
            <span className="grow ell">POD HD · listening</span>
            <button className="iconbtn sm" title="Reconnect" onClick={() => void connect(device)}>
              <I name="rotate-ccw" s={14} />
            </button>
          </>
        ) : (
          <span className="muted grow">Connect a POD to load presets</span>
        )}
      </div>
    </aside>
  );
}

function Deck({ onMaster }: { onMaster: () => void }) {
  const { pod, currentPresetId, currentSetId, isStarted, dirty, save, reload, setPresetName } = usePod();
  const set = pod.sets[currentSetId ?? -1];
  const preset = currentPresetId === undefined ? undefined : set?.presets[currentPresetId];
  const tempo = preset?.parameters?.find((p) => p && p.id === 3);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const commitName = () => {
    const nm = draft.trim();
    if (editing && nm && preset && nm !== preset.name) setPresetName(nm);
    setEditing(false);
  };

  return (
    <header className="deck">
      <span className="slotchip num">{preset?.idStr ?? '—'}</span>
      <div className="ptitlewrap">
        <div className={`ptitle ${editing ? 'editing' : ''}`}>
          {editing ? (
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => e.key === 'Enter' && commitName()} />
          ) : (
            <>
              <span className="ell">{preset?.name || '—'}</span>
              {preset && (
                <button className="iconbtn sm" title="Rename preset"
                  onClick={() => { setDraft(preset.name); setEditing(true); }}>
                  <I name="pencil" s={12} />
                </button>
              )}
            </>
          )}
        </div>
        <div className="pmeta">
          {dirty > 0 ? (
            <span className="hot"><span className="dot" />{dirty} change{dirty > 1 ? 's' : ''} not saved</span>
          ) : (
            <span className="ok"><I name="check" s={12} />Saved</span>
          )}
          {set?.name && (
            <>
              <span className="sep">·</span>
              <span className="ell">{set.name}</span>
            </>
          )}
        </div>
      </div>
      <div className="grow" />
      {tempo && (
        <button className="btn ghost sm" onClick={onMaster} title="Master controls">
          <span className="tempo">
            <span className="v num">{tempo.value}</span>
            <span className="u">BPM</span>
          </span>
        </button>
      )}
      <div className="vsep" />
      <button
        className={`iconbtn ${dirty > 0 && isStarted ? '' : 'dis'}`}
        title="Re-read from POD (discard changes)"
        onClick={() => dirty > 0 && isStarted && reload()}>
        <I name="rotate-ccw" />
      </button>
      {dirty > 0 && isStarted ? (
        <button className="btn primary" onClick={() => void save()}>
          Save<span className="kbd">Ctrl S</span>
        </button>
      ) : (
        <button className="btn disabled"><I name="check" />Saved</button>
      )}
    </header>
  );
}

function Workspace() {
  const {
    pod, currentPresetId, currentSetId, setPedalBoardItemPosition,
    pedalTypes, isStarted, dirty, save,
  } = usePod();
  const [selectedId, setSelectedId] = useState<number | undefined>();
  const [dragId, setDragId] = useState<number | undefined>();

  const set = pod.sets[currentSetId ?? -1];
  const preset = currentPresetId === undefined ? undefined : set?.presets[currentPresetId];
  const items = preset?.items ?? [];

  // Slots 4-11 are the eight FX positions; 0-3 the amp/cab pairs.
  const slots = Array.from({ length: 8 }, (_, i) => items[i + 4]).filter(Boolean);
  const ampA = items[0], cabA = items[1], ampB = items[2], cabB = items[3];

  const param = (id: number) => preset?.parameters?.find((p) => p && p.id === id);
  const in1 = param(0), in2 = param(1);
  const inLabel = [in1?.value, in2 && in2.value !== 'Same' ? in2.value : null]
    .filter(Boolean).join(' · ') || '—';

  const item = selectedId === undefined || selectedId === -1
    ? undefined
    : items.find((i) => i && i.id === selectedId);

  const dropOn = (target: model.PedalBoardItem) => (e: React.DragEvent) => {
    e.preventDefault();
    if (dragId === undefined) return;
    setPedalBoardItemPosition(dragId, target.pos, target.posType ?? 0);
    setDragId(undefined);
  };

  // Ctrl/Cmd+S saves the current preset, as the deck button promises.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty > 0 && isStarted) void save();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [dirty, isStarted, save]);

  const connected = isStarted && preset;

  return (
    <div className="win">
      <Sidebar />
      <div className="main">
        <Deck onMaster={() => setSelectedId(undefined)} />
        {connected ? (
          <>
            <ChainBoard
              pedals={slots as model.PedalBoardItem[]}
              ampA={ampA} cabA={cabA} ampB={ampB} cabB={cabB}
              dts={preset?.dts ?? []}
              inLabel={inLabel}
              selectedId={selectedId}
              pedalTypes={pedalTypes}
              onSelect={setSelectedId}
              dragId={dragId}
              setDragId={setDragId}
              onDropOn={dropOn} />
            <BlockPane
              item={item}
              preset={preset}
              mixer={selectedId === -1}
              onClose={() => setSelectedId(undefined)} />
          </>
        ) : (
          <div className="row" style={{ flex: 1, justifyContent: 'center', color: 'var(--muted)' }}>
            {isStarted ? 'Loading presets from the POD…' : 'Connect a POD to load presets.'}
          </div>
        )}
        <LoadingOverlay />
      </div>
    </div>
  );
}

export function App() {
  return (
    <PodProvider>
      <Workspace />
    </PodProvider>
  );
}

export default App;
