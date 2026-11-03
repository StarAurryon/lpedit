import { model } from '@/../wailsjs/go/models';
import { usePod } from '@/provider/pod-provider';

interface Props {
  item: model.PedalBoardItem | undefined;
  preset: model.Preset | undefined;
  close: () => void;
}

// A continuous parameter => rotary knob. A list parameter => dropdown.
function Knob({ param, ring }: { param: model.Parameter; ring: number }) {
  const { setParam } = usePod();

  if (param.allowedValue && param.allowedValue.length > 0) {
    return (
      <div className="flex flex-col items-center gap-1">
        <span className="card-kind truncate w-20 text-center">{param.name}</span>
        <select
          className="mod-select w-24"
          value={param.value}
          onChange={(e) => setParam(ring, param.id, e.target.value)}>
          {param.allowedValue.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const min = param.min ?? 0;
  const max = param.max ?? 100;
  const num = param.valueNumber ?? 0;
  const value = Number.isFinite(num)
    ? Math.min(Math.max(num, min), max)
    : min;
  const norm = max - min > 0 ? (value - min) / (max - min) : 0;
  // SVG y-down: 0deg=right, 90deg=down. Knob sweeps clockwise from
  // 7:30 (135deg, min) through 12:00 (270deg) to 4:30 (405deg, max).
  const a = ((norm * 270) + 135) * (Math.PI / 180);

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="card-kind truncate w-20 text-center">{param.name}</span>
      <svg
        width="44"
        height="46"
        viewBox="0 0 44 46"
        className="cursor-ns-resize"
        onPointerDown={(e) => {
          const startY = e.clientY;
          const startVal = value;
          const move = (ev: PointerEvent) => {
            const dy = startY - ev.clientY;
            const next = Math.min(Math.max(startVal + dy * (max - min) / 90, min), max);
            setParam(ring, param.id, String(Math.round(next)));
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
        }}>
        <circle cx="22" cy="24" r="17" style={{ fill: 'var(--bg-3)', stroke: 'var(--border)', strokeWidth: 2 }} />
        {/* tick arc */}
        <path
          d="M 10 36 A 17 17 0 1 1 34 36"
          fill="none"
          style={{ stroke: 'var(--accent-dim)', strokeWidth: 3 }}
        />
        <line
          x1="22"
          y1="24"
          x2={22 + 13 * Math.cos(a)}
          y2={24 + 13 * Math.sin(a)}
          style={{ stroke: 'var(--accent-hi)', strokeWidth: 3, strokeLinecap: 'round' }}
        />
        <circle cx="22" cy="24" r="5" style={{ fill: 'var(--accent)' }} />
      </svg>
      <span className="param-value text-xs">{param.value}</span>
    </div>
  );
}

export function ParamEditor({ item, preset, close }: Props) {
  const { setActive, setAmpType, setCabType, setPedalType, ampTypes, pedalTypes } =
    usePod();

  if (!item) {
    return (
      <div className="h-full flex items-center justify-center text-[--fg-dim]">
        Select a block in the chain to edit it.
      </div>
    );
  }

  const kind = item.kind || 'none';
  const ring = item.id;
  const params = Array.isArray(item.params) ? item.params : [];
  const selectable = kind === 'amp' || kind === 'cab' || kind === 'pedal';

  return (
    <div className="flex h-full items-center p-5">
      {/* Name + params */}
      <div className="flex flex-col justify-center gap-3 min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold truncate">{item.name}</span>
          <span className="card-kind">{kind}</span>
          {selectable && (
            <button
              className={`toggle ${item.active ? 'on' : ''}`}
              onClick={() => setActive(ring, !item.active)}>
              <span className="knob" />
            </button>
          )}
        </div>

        {kind === 'amp' && (
          <div className="flex items-center gap-2">
            <span className="card-kind">Amp model</span>
            <select
              className="mod-select w-64"
              value={item.name}
              disabled={ampTypes.length === 0}
              onChange={(e) => setAmpType(ring / 2, e.target.value)}>
              <option value={item.name}>{item.name}</option>
              {ampTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        )}
        {kind === 'cab' && (
          <div className="flex items-center gap-2">
            <span className="card-kind">Cab model</span>
            <select className="mod-select w-64" value={item.name} disabled>
              <option value={item.name}>{item.name}</option>
            </select>
          </div>
        )}
        {kind === 'pedal' && (
          <div className="flex items-center gap-2">
            <span className="card-kind">Pedal</span>
            <select
              className="mod-select w-64"
              value={item.name}
              onChange={(e) => {
                const v = e.target.value;
                const split = v.indexOf('::');
                if (split !== -1) {
                  setPedalType(ring - 4, v.slice(0, split), v.slice(split + 2));
                }
              }}>
              <option value={item.name}>{item.name}</option>
              {Object.entries(pedalTypes).map(([cat, models]) =>
                models.map((m) => (
                  <option key={cat + '::' + m} value={`${cat}::${m}`}>
                    {cat} › {m}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {params.length > 0 ? (
          <div className="flex flex-wrap gap-6 pt-1">
            {params.map((p) => (
              <Knob key={p.id} param={p} ring={ring} />
            ))}
          </div>
        ) : (
          <div className="text-[--fg-dim] text-sm">
            {selectable
              ? 'This block has no editable parameters — pick a model above on the device screen, or select an FX/pedal block in the chain.'
              : 'This slot is empty. Select a pedal in the chain to edit it.'}
          </div>
        )}

        {preset ? (
          <span className="text-xs text-[--fg-dim]">Preset: {preset.name}</span>
        ) : null}
      </div>

      <button className="mod-btn ml-auto self-start" onClick={close}>
        Close
      </button>
    </div>
  );
}