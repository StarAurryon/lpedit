import { ReactNode, useState } from 'react';
import { model } from '@/../wailsjs/go/models';
import { usePod } from '@/provider/pod-provider';
import { G, I, catOf, catShort } from './ChainBoard';

const CATGLYPH: Record<string, string> = {
  dist: 'distortion', dyn: 'dynamics', eq: 'eq', mod: 'modulation', delay: 'delay',
  reverb: 'reverb', pitch: 'pitch-synth', filter: 'filter', wah: 'wah',
};

interface Props {
  item?: model.PedalBoardItem;
  preset?: model.Preset;
  mixer?: boolean;
  onClose: () => void;
}

/* Continuous parameter => rotary knob. `onSet` routes the change to the
   preset-level setter (mixer); otherwise it targets an item parameter. */
function Knob({ param, itemId, onSet }: { param: model.Parameter; itemId?: number; onSet?: (v: string) => void }) {
  const { setParam } = usePod();
  const send = onSet ?? ((v: string) => setParam(itemId ?? -1, param.id, v));

  const min = param.min ?? 0;
  const max = param.max ?? 100;
  const num = param.valueNumber ?? 0;
  const value = Number.isFinite(num) ? Math.min(Math.max(num, min), max) : min;
  const norm = max - min > 0 ? (value - min) / (max - min) : 0;

  const S = 52, c = S / 2, r = S / 2 - 2.5, A0 = Math.PI * 0.75, SW = Math.PI * 1.5;
  const polar = (rr: number, a: number): [number, number] => [c + rr * Math.cos(a), c + rr * Math.sin(a)];
  const arc = (rr: number, a0: number, a1: number) => {
    const [x0, y0] = polar(rr, a0), [x1, y1] = polar(rr, a1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rr} ${rr} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const a = A0 + SW * norm;

  return (
    <div className="cell">
      <svg className="knob swbtn" width={S} height={S} viewBox={`0 0 ${S} ${S}`}
        onPointerDown={(e) => {
          const startY = e.clientY;
          const startVal = value;
          const move = (ev: PointerEvent) => {
            const dy = startY - ev.clientY;
            const next = Math.min(Math.max(startVal + (dy * (max - min)) / 110, min), max);
            send(String(next));
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
        }}>
        <path d={arc(r, A0, A0 + SW)} stroke="var(--line-strong)" strokeWidth="3" fill="none" strokeLinecap="round" />
        {norm > 0.002 && (
          <path d={arc(r, A0, a)} stroke="var(--cat, var(--accent))" strokeWidth="3" fill="none" strokeLinecap="round" />
        )}
        <circle cx={c} cy={c + 1.5} r={r - 7} fill="rgba(0,0,0,0.45)" />
        <circle cx={c} cy={c} r={r - 7.5} fill="var(--raised)" stroke="var(--line-strong)" strokeWidth="1" />
        {(() => {
          const [p0x, p0y] = polar((r - 7.5) * 0.22, a);
          const [p1x, p1y] = polar((r - 7.5) * 0.8, a);
          return <line x1={p0x} y1={p0y} x2={p1x} y2={p1y} stroke="var(--text)" strokeWidth="2.2" strokeLinecap="round" />;
        })()}
      </svg>
      <div className="kv num">{param.value}</div>
      <div className="kl">{param.name}</div>
    </div>
  );
}

function ListCell({ param, itemId }: { param: model.Parameter; itemId: number }) {
  const { setParam } = usePod();
  return (
    <div className="cell">
      <select
        className="mod-select"
        style={{ maxWidth: 96 }}
        value={param.value}
        onChange={(e) => setParam(itemId, param.id, e.target.value)}>
        {(param.allowedValue ?? []).map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
      <div className="kv" style={{ visibility: 'hidden' }}>.</div>
      <div className="kl">{param.name}</div>
    </div>
  );
}

/* The block's on/off, drawn as the footswitch it is: a stomp button inside
   the pedal's LED ring. */
function SwitchCell({ item }: { item: model.PedalBoardItem }) {
  const { setActive } = usePod();
  const S = 52, c = S / 2, r = S / 2 - 3;
  const led = 'var(--cat, var(--accent))';
  return (
    <div className="cell">
      <svg className="knob swbtn" width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ overflow: 'visible' }}
        onClick={() => setActive(item.id, !item.active)}>
        {item.active ? (
          <>
            <circle cx={c} cy={c} r={r + 1} fill="none" stroke={led} strokeOpacity="0.22" strokeWidth="7" />
            <circle cx={c} cy={c} r={r} fill="none" stroke={led} strokeWidth="2.6" />
          </>
        ) : (
          <circle cx={c} cy={c} r={r} fill="none" stroke="var(--faint)" strokeWidth="1.6" strokeDasharray="3 3" />
        )}
        <circle cx={c} cy={c} r={r - 6} fill="var(--bg-deep)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx={c} cy={c} r={r - 10} fill="var(--raised)" stroke="var(--line-strong)" strokeWidth="1" />
      </svg>
      <div className="kv" style={{ color: item.active ? 'var(--text)' : 'var(--muted)' }}>
        {item.active ? 'On' : 'Off'}
      </div>
      <div className="kl">On/Off</div>
    </div>
  );
}

function ModelMenu({ item, onClose }: { item: model.PedalBoardItem; onClose: () => void }) {
  const { ampTypes, cabTypes, pedalTypes, setAmpType, setCabType, setPedalType } = usePod();
  const ampIdx = Math.floor(item.id / 2); // items 0-3: pairs (amp, cab) at index 0/1

  const rows: ReactNode[] = [];
  if (item.kind === 'amp') {
    rows.push(<div key="h" className="mhead">Amp models<span className="h">{ampTypes.length}</span></div>);
    ampTypes.forEach((t) => rows.push(
      <div key={t} className={`mrow ${t === item.name ? 'cur' : ''}`}
        onClick={() => { setAmpType(ampIdx, t); onClose(); }}>{t}</div>,
    ));
  } else if (item.kind === 'cab') {
    rows.push(<div key="h" className="mhead">Cab models<span className="h">{cabTypes.length}</span></div>);
    cabTypes.forEach((t) => rows.push(
      <div key={t} className={`mrow ${t === item.name ? 'cur' : ''}`}
        onClick={() => { setCabType(ampIdx, t); onClose(); }}>{t}</div>,
    ));
  } else if (item.kind === 'pedal') {
    Object.entries(pedalTypes ?? {}).forEach(([cat, models]) => {
      rows.push(<div key={'h' + cat} className="mhead">{cat}<span className="h">{models.length}</span></div>);
      models.forEach((m) => rows.push(
        <div key={cat + m} className={`mrow ${m === item.name ? 'cur' : ''}`}
          onClick={() => { setPedalType(item.id - 4, cat, m); onClose(); }}>{m}</div>,
      ));
    });
  }

  return (
    <>
      <div className="scrim" style={{ zIndex: 25 }} onClick={onClose} />
      <div className="menu" style={{ left: 20, top: 66, width: 260 }}>{rows}</div>
    </>
  );
}

function BlockEditor({ item, preset }: { item: model.PedalBoardItem; preset?: model.Preset }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const kind = item.kind || 'none';
  const slot = kind === 'pedal' ? item.id - 3 : undefined; // pedals are ids 4-11 → slots 1-8
  const cat = kind === 'pedal' ? catOf(item.name, usePod().pedalTypes) : kind === 'amp' ? 'amp' : kind === 'cab' ? 'cab' : 'none';
  const glyph = kind === 'amp' ? 'amp' : kind === 'cab' ? 'cab' : CATGLYPH[cat] ?? 'distortion';
  const dt = kind === 'amp' ? preset?.dts?.find((d) => d.ampId === item.id) : undefined;
  const params = Array.isArray(item.params) ? item.params : [];

  const meta: ReactNode[] = [];
  if (kind === 'pedal') meta.push(<span key="c" className="c">{catShort(cat)}</span>);
  if (kind === 'amp') meta.push(<span key="c" className="c">Amp</span>);
  if (kind === 'cab') meta.push(<span key="c" className="c">Cab</span>);
  if (slot !== undefined) {
    meta.push(<span key="s1">·</span>, <span key="s2">{`FX slot ${slot} of 8`}</span>);
  }
  if (kind === 'amp') {
    meta.push(<span key="p1">·</span>, <span key="p2">{item.id <= 1 ? 'Path A' : 'Path B'}</span>);
  }
  if (kind === 'cab') {
    meta.push(<span key="p1">·</span>, <span key="p2">{item.id <= 1 ? 'Path A' : 'Path B'}</span>);
  }
  if (dt && dt.topology) {
    meta.push(<span key="d1">·</span>, <span key="d2">{`Dream Rig · ${dt.topology}`}</span>);
  }

  const hasModel = kind === 'amp' || kind === 'cab' || kind === 'pedal';

  return (
    <>
      <div className={`bhd cat-${cat}`}>
        <span className="bwell"><G cat={glyph} /></span>
        <div className="col" style={{ minWidth: 0 }}>
          <div className="bname">{item.name || (kind === 'none' ? `FX Slot ${item.id - 3}` : 'Unnamed')}</div>
          <div className="bmeta">
            {kind === 'none' ? (
              <>
                <span className="c">Empty</span>
                <span>·</span>
                <span>{`FX slot ${item.id - 3} of 8`}</span>
              </>
            ) : meta}
          </div>
        </div>
        {hasModel && (
          <div className="btnrow">
            <button className="btn sm" onClick={() => setMenuOpen(true)}>
              <I name="sliders-horizontal" />Change model
            </button>
          </div>
        )}
      </div>
      {menuOpen && <ModelMenu item={item} onClose={() => setMenuOpen(false)} />}

      {kind === 'none' ? (
        <div className="master">
          <div className="card">
            <div className="cardh"><I name="circle-plus" /><span className="t">Empty FX slot</span></div>
            <div className="cardb">
              <span className="muted">
                Slot {item.id - 3} of the FX chain is unused. Use “Change model” to load an
                effect into it — it will sit between slot {item.id - 4} and slot {item.id - 2} in the
                signal path.
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="face cat-${cat}">
          <div style={{ display: 'flex', alignItems: 'flex-start' }}>
            <SwitchCell item={item} />
            <div className="div" />
            <div style={{ display: 'flex', flexWrap: 'wrap', rowGap: 8 }}>
              {params.map((p) =>
                p.allowedValue && p.allowedValue.length > 0
                  ? <ListCell key={p.id} param={p} itemId={item.id} />
                  : <Knob key={p.id} param={p} itemId={item.id} />,
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* The mixer: Main Mix levels/pans for both paths (the POD's mixer block)
   plus the utilities that live in the same view in POD HD Edit. */
function MixerEditor({ preset }: { preset: model.Preset }) {
  const { setBoardParam } = usePod();
  const param = (id: number) => (preset.parameters ?? []).find((p) => p && p.id === id);
  const lvlA = param(4), lvlB = param(5), panA = param(6), panB = param(7), trails = param(8);

  return (
    <>
      <div className="bhd cat-mix">
        <span className="bwell"><I name="volume-2" /></span>
        <div className="col" style={{ minWidth: 0 }}>
          <div className="bname">Mixer</div>
          <div className="bmeta">
            <span className="c">Main mix</span>
            <span>·</span>
            <span>Path A / Path B</span>
          </div>
        </div>
      </div>
      <div className="face cat-mix">
        <div style={{ display: 'flex', flexWrap: 'wrap', rowGap: 8 }}>
          {lvlA && <Knob param={lvlA} onSet={(v) => setBoardParam(lvlA.id, v)} />}
          {panA && <Knob param={panA} onSet={(v) => setBoardParam(panA.id, v)} />}
          <div className="div" />
          {lvlB && <Knob param={lvlB} onSet={(v) => setBoardParam(lvlB.id, v)} />}
          {panB && <Knob param={panB} onSet={(v) => setBoardParam(panB.id, v)} />}
        </div>
      </div>
      <div className="master">
        <div className="card" style={{ flex: '0 1 360px' }}>
          <div className="cardh"><I name="settings" /><span className="t">Utilities</span></div>
          <div className="cardb">
            {trails && (
              <label className="formrow">
                <span className="k">{trails.name}</span>
                <select className="mod-select" value={trails.value}
                  onChange={(e) => setBoardParam(trails.id, e.target.value)}>
                  {(trails.allowedValue ?? []).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
            )}
            <span className="muted">
              Trails keeps delay and reverb tails ringing after the effect is switched off.
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/* Master controls: the preset-level state that surrounds the chain —
   preset name, the two hardware inputs, guitar In-Z and the tempo. */
function MasterEditor({ preset }: { preset: model.Preset }) {
  const { setPresetName, setBoardParam } = usePod();
  const ps = preset.parameters ?? [];
  const find = (id: number) => ps.find((p) => p && p.id === id);
  const input1 = find(0), input2 = find(1), inz = find(2), tempo = find(3);
  const [name, setName] = useState<string | undefined>();

  return (
    <>
      <div className="bhd">
        <span className="bwell"><I name="sliders-horizontal" /></span>
        <div className="col" style={{ minWidth: 0 }}>
          <div className="bname">{preset.name || 'Preset'}</div>
          <div className="bmeta">
            <span className="c num">{preset.idStr}</span>
            <span>·</span>
            <span>Master controls</span>
          </div>
        </div>
      </div>
      <div className="master">
        <div className="card">
          <div className="cardh"><I name="input" /><span className="t">Inputs</span></div>
          <div className="cardb">
            <label className="formrow">
              <span className="k">Preset name</span>
              <span className="field">
                <input
                  value={name ?? preset.name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && name !== undefined && name !== preset.name) {
                      setPresetName(name);
                      setName(undefined);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  onBlur={() => {
                    if (name !== undefined && name !== preset.name && name.trim()) setPresetName(name.trim());
                    setName(undefined);
                  }}
                  placeholder="Preset name" />
              </span>
            </label>
            {input1 && (
              <label className="formrow">
                <span className="k">{input1.name}</span>
                <select className="mod-select" value={input1.value}
                  onChange={(e) => setBoardParam(input1.id, e.target.value)}>
                  {(input1.allowedValue ?? []).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
            )}
            {input2 && (
              <label className="formrow">
                <span className="k">{input2.name}</span>
                <select className="mod-select" value={input2.value}
                  onChange={(e) => setBoardParam(input2.id, e.target.value)}>
                  {(input2.allowedValue ?? []).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
            )}
            {inz && (
              <label className="formrow">
                <span className="k">{inz.name}</span>
                <select className="mod-select" value={inz.value}
                  onChange={(e) => setBoardParam(inz.id, e.target.value)}>
                  {(inz.allowedValue ?? []).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
            )}
          </div>
        </div>
        <div className="card" style={{ flex: '0 1 240px' }}>
          <div className="cardh"><I name="timer" /><span className="t">Tempo</span></div>
          <div className="cardb">
            {tempo && (
              <label className="formrow">
                <span className="k">{tempo.name}</span>
                <span className="field">
                  <input className="num" value={tempo.value} inputMode="decimal"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 30 && v <= 240) setBoardParam(3, v.toFixed(1));
                    }}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 30 && v <= 240) setBoardParam(3, v.toFixed(1));
                    }} />
                  <span className="muted">BPM</span>
                </span>
              </label>
            )}
            <span className="muted">Syncs time-based effects (delays, tremolos) to the preset tempo.</span>
          </div>
        </div>
      </div>
    </>
  );
}

export function BlockPane({ item, preset, mixer, onClose }: Props) {
  if (!preset) {
    return (
      <div className="pane">
        <div className="row" style={{ flex: 1, justifyContent: 'center', color: 'var(--muted)' }}>
          Connect a POD to edit presets.
        </div>
      </div>
    );
  }
  return (
    <section className="pane">
      {item ? <BlockEditor item={item} preset={preset} />
        : mixer ? <MixerEditor preset={preset} />
          : <MasterEditor preset={preset} />}
    </section>
  );
}
