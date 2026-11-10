import { DragEvent, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { model } from '@/../wailsjs/go/models';
import { CATS, ICONS } from './icons';

// POD HD pedal categories (lpedit-lib stype values) → tonepush palette keys.
const CATKEY: Record<string, string> = {
  Distortion: 'dist',
  Dynamics: 'dyn',
  Delay: 'delay',
  Modulation: 'mod',
  Reverb: 'reverb',
  Pitch: 'pitch',
  Filter: 'filter',
  Wah: 'wah',
  'Preamp+EQ': 'eq',
};

// Map a pedal model name to a category class via the device's model list.
export function catOf(modelName: string, pedalTypes: Record<string, string[]>): string {
  for (const [cat, models] of Object.entries(pedalTypes ?? {})) {
    if (models.includes(modelName)) return CATKEY[cat] ?? 'none';
  }
  return 'none';
}

// Short category label shown under a tile.
export function catShort(key: string): string {
  return { dist: 'Dist', dyn: 'Dyn', eq: 'EQ', mod: 'Mod', delay: 'Delay', reverb: 'Reverb',
    pitch: 'Pitch', filter: 'Filter', wah: 'Wah', amp: 'Amp', cab: 'Cab', none: 'FX' }[key] ?? 'FX';
}

export function I({ name, s, cls }: { name: string; s?: number; cls?: string }) {
  const body = (ICONS as Record<string, string>)[name] ?? '';
  return (
    <svg className={`i ${s ? 's' + s : ''} ${cls ?? ''}`} viewBox="0 0 24 24"
      dangerouslySetInnerHTML={{ __html: body }} />
  );
}

export function G({ cat, s }: { cat: string; s?: number }) {
  const body = (CATS as Record<string, string>)[cat] ?? '';
  return (
    <svg className={`i g ${s ? 's' + s : ''}`} viewBox="0 0 24 24"
      dangerouslySetInnerHTML={{ __html: body }} />
  );
}

/* Geometry, in px. Tile width clamps between min and max to fill the board;
   wires are fixed; a fork or merge takes a junction's width; the two amp
   lanes stack under the main FX line at tile height plus a 10px gap. */
const GEO = {
  padL: 14, padR: 14, top: 40, bottom: 22,
  EW: 22, // endpoint well (jack)
  W: 14,  // wire gap between tiles
  J: 18,  // fork/merge junction gap
  TH: 90, // tile height
  LG: 10, // lane gap
  min: 64, max: 128,
};

interface ChainBoardProps {
  pedals: model.PedalBoardItem[]; // the 8 FX blocks, any chain section
  ampA?: model.PedalBoardItem;
  cabA?: model.PedalBoardItem;
  ampB?: model.PedalBoardItem;
  cabB?: model.PedalBoardItem;
  dts: model.DT[];
  inLabel: string;  // input source summary
  selectedId?: number;
  pedalTypes: Record<string, string[]>;
  onSelect: (id: number) => void;
  dragId?: number;
  setDragId?: (id: number | undefined) => void;
  onDropOn?: (target: model.PedalBoardItem) => (e: DragEvent<HTMLDivElement>) => void;
}

export function ChainBoard({
  pedals, ampA, cabA, ampB, cabB, dts, inLabel, selectedId, pedalTypes,
  onSelect, dragId, setDragId, onDropOn,
}: ChainBoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // A preset echo may lack some amp/cab items; keep the lanes intact with
  // disabled placeholders carrying the real slot ids.
  const laneItem = (it: model.PedalBoardItem | undefined, id: number, kind: string) =>
    it ?? model.PedalBoardItem.createFrom({ id, name: '', kind, active: false, pos: 0, posType: 0, type: 0, params: [] });
  const ampA2 = laneItem(ampA, 0, 'amp');
  const cabA2 = laneItem(cabA, 1, 'cab');
  const ampB2 = laneItem(ampB, 2, 'amp');
  const cabB2 = laneItem(cabB, 3, 'cab');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // The device's chain is sectioned by posType (lpedit-lib Preset consts):
  // 0 = pre-amp row, 1/2 = start of path A/B, 3/4 = end of path A/B,
  // 5 = after the mixer. Delay/reverb typically live in 5.
  const byPos = (a: model.PedalBoardItem, b: model.PedalBoardItem) => a.pos - b.pos;
  const section = (t: number) => pedals.filter((p) => p.posType === t).sort(byPos);
  const pre = pedals.filter((p) => p.posType !== 5 && !(p.posType >= 1 && p.posType <= 4)).sort(byPos);
  const post = section(5);
  const laneA = [...section(1), ampA2, cabA2, ...section(3)];
  const laneB = [...section(2), ampB2, cabB2, ...section(4)];
  const maxLane = Math.max(laneA.length, laneB.length);

  const g = GEO;
  // Width budget: one tile unit per block (pre + the longer lane + post).
  // Fixed: side padding, both jacks, the wire gaps within each run and the
  // three junction gaps (fork, merge, merge→post/out).
  const units = pre.length + maxLane + post.length + 1; // +1 = the mixer block
  const Wn = (pre.length > 0 ? pre.length + 1 : 1) + (maxLane - 1) + (post.length > 0 ? post.length + 1 : 1);
  const fixed = g.padL + g.padR + 2 * g.EW + Wn * g.W + 3 * g.J;
  const avail = Math.max(0, width - g.padL - g.padR);
  let TW = avail > 0 && units > 0 ? (avail - fixed) / units : g.min;
  if (TW > g.max) TW = g.max;
  const overflow = TW < g.min;
  if (overflow) TW = g.min;
  TW = Math.floor(TW);
  const compact = TW < 84;
  const total = fixed + units * TW;

  const height = g.top + 2 * g.TH + g.LG + g.bottom;
  const mainY = g.top + g.TH / 2;
  const laneY = g.top + g.TH + g.LG + g.TH / 2;
  const startX = g.padL + Math.max(0, (avail - total) / 2);

  const wires: { pts: [number, number][]; curve?: boolean }[] = [];
  const dots: [number, number][] = [];
  const tags: [number, number, string][] = [];
  const nodes: ReactNode[] = [];
  const centerById: Record<number, number> = {};

  const catKey = (p: model.PedalBoardItem) =>
    p.kind === 'amp' ? 'amp' : p.kind === 'cab' ? 'cab' : p.kind === 'pedal' ? catOf(p.name, pedalTypes) : 'none';
  const glyphOf = (p: model.PedalBoardItem) => {
    const k = catKey(p);
    if (k === 'amp') return 'amp';
    if (k === 'cab') return 'cab';
    return (CATS as Record<string, string>)[k] ? k : 'distortion';
  };

  // One tile renderer for every section; empty blocks draw as dashed slots.
  const renderTile = (p: model.PedalBoardItem, x: number, top: number, pathTag?: string) => {
    centerById[p.id] = x + TW / 2;
    const cat = catKey(p);
    const sel = selectedId === p.id;
    if (p.kind === 'none') {
      nodes.push(
        <div key={'s' + p.id}
          className={`slot-empty ${sel ? 'sel' : ''}`}
          style={{ left: x, top: top + g.TH * 0.2, width: TW, height: g.TH * 0.6 }}
          title={p.posType === 5 ? `Post-amp FX · empty` : `FX slot ${p.pos + 1} · empty`}
          onClick={() => onSelect(p.id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDropOn?.(p)}>
          <I name="plus" />
        </div>,
      );
      return;
    }
    const tl: ReactNode[] = [];
    if (pathTag) tl.push(<span key="p" className="tag">{pathTag}</span>);
    else if (p.kind === 'pedal') tl.push(<span key="n" className="tag num">{p.pos + 1}</span>);
    const dt = p.kind === 'amp' ? dts.find((d) => d.ampId === p.id) : undefined;
    if (dt && dt.topology) tl.push(<span key="dt" className="tag">DT</span>);
    nodes.push(
      <div key={'t' + p.id}
        className={`tile cat-${cat} ${sel ? 'sel' : ''} ${p.active ? '' : 'off'} ${dragId === p.id ? 'dragging' : ''} ${compact ? 'compact' : ''}`}
        style={{ left: x, top, width: TW, height: g.TH }}
        draggable={p.kind === 'pedal'}
        onClick={() => onSelect(p.id)}
        onDragStart={(e) => {
          setDragId?.(p.id);
          e.dataTransfer.setData('text/plain', String(p.id));
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDropOn?.(p)}>
        {tl.length > 0 && <span className="tl">{tl}</span>}
        {p.active ? null : <span className="tr"><span className="offtag">OFF</span></span>}
        <span className="ic"><G cat={glyphOf(p)} /></span>
        <span className="nm">{p.name || (p.kind === 'amp' ? 'Amp' : p.kind === 'cab' ? 'Cab' : 'Unnamed')}</span>
        <span className="ct">{catShort(cat)}</span>
      </div>,
    );
  };

  // --- IN endpoint ----------------------------------------------------------
  const inX = startX;
  nodes.push(
    <div key="ep-in" className="ep" style={{ left: inX, top: mainY - 15, width: g.EW }}>
      <span className="jack"><I name="input" /></span>
      <span className="lb">In</span>
      <span className="lb2">{inLabel}</span>
    </div>,
  );
  let prevRight = inX + g.EW / 2 + 13; // wire starts at the jack's edge

  // --- pre-amp FX row -------------------------------------------------------
  pre.forEach((p) => {
    const x = prevRight + g.W;
    wires.push({ pts: [[prevRight, mainY], [x, mainY]] });
    renderTile(p, x, g.top);
    prevRight = x + TW;
  });

  // --- fork into the two amp paths -------------------------------------------
  const forkX = prevRight + g.W;
  wires.push({ pts: [[prevRight, mainY], [forkX + 5, mainY]] });
  dots.push([forkX + 5, mainY]);
  wires.push({ pts: [[forkX + 5, mainY], [forkX + 5 + g.J, mainY]] });
  wires.push({ pts: [[forkX + 5, mainY], [forkX + 5 + g.J * 0.6, mainY],
    [forkX + 5 + g.J - g.J * 0.6, laneY], [forkX + 5 + g.J, laneY]], curve: true });
  const lane0 = forkX + g.J;

  // --- lanes: path A on the main line, path B below ---------------------------
  const laneW = maxLane * TW + (maxLane - 1) * g.W;
  const xb = lane0 + laneW;
  const drawLane = (lane: model.PedalBoardItem[], y: number, pathTag: string) => {
    let lx = lane0;
    lane.forEach((p, j) => {
      if (j > 0) { wires.push({ pts: [[lx, y], [lx + g.W, y]] }); lx += g.W; }
      renderTile(p, lx, y - g.TH / 2, p.kind === 'amp' ? pathTag : undefined);
      lx += TW;
    });
    if (lx < xb) wires.push({ pts: [[lx, y], [xb, y]] });
  };
  drawLane(laneA, mainY, 'A');
  drawLane(laneB, laneY, 'B');

  // --- merge back to the main line -------------------------------------------
  const mergeX = xb + g.J;
  dots.push([mergeX - 5, mainY]);
  wires.push({ pts: [[xb, mainY], [mergeX - 5, mainY]] });
  wires.push({ pts: [[xb, laneY], [xb + (mergeX - 5 - xb) * 0.6, laneY],
    [mergeX - 5 - (mergeX - 5 - xb) * 0.6, mainY], [mergeX - 5, mainY]], curve: true });
  tags.push([mergeX, mainY + 14, 'MIX']);

  // --- mixer block, then the post-amp FX row (delay, reverb, …) --------------
  const mixerX = mergeX + g.J;
  wires.push({ pts: [[mergeX - 5, mainY], [mixerX, mainY]] });
  centerById[-1] = mixerX + TW / 2;
  nodes.push(
    <div key="mixer"
      className={`tile cat-mix ${selectedId === -1 ? 'sel' : ''} ${compact ? 'compact' : ''}`}
      style={{ left: mixerX, top: g.top, width: TW, height: g.TH }}
      title="Mixer · Main mix"
      onClick={() => onSelect(-1)}>
      <span className="ic"><I name="volume-2" /></span>
      <span className="nm">Mixer</span>
      <span className="ct">Main mix</span>
    </div>,
  );
  let afterMixer = mixerX + TW;
  post.forEach((p) => {
    const x = afterMixer + g.W;
    wires.push({ pts: [[afterMixer, mainY], [x, mainY]] });
    renderTile(p, x, g.top);
    afterMixer = x + TW;
  });

  // --- OUT endpoint ----------------------------------------------------------
  const outX = afterMixer + g.W;
  wires.push({ pts: [[afterMixer, mainY], [outX + g.EW / 2 - 15, mainY]] });
  nodes.push(
    <div key="ep-out" className="ep" style={{ left: outX, top: mainY - 15, width: g.EW }}>
      <span className="jack"><I name="output" /></span>
      <span className="lb">Out</span>
      <span className="lb2">L / R</span>
    </div>,
  );

  const used = pedals.filter((p) => p.kind !== 'none').length;
  const head = (
    <div className="bhead">
      <span><b>{used}</b> of 8 FX blocks</span>
      <span>·</span>
      <span>Dual amp path</span>
      {overflow && <div className="grow" />}
      {overflow && <I name="arrow-right" s={14} />}
    </div>
  );

  // wires → SVG
  let svg = `<svg class="wires" width="${width}" height="${height}">`;
  for (const w of wires) {
    const d = w.curve
      ? `M${w.pts[0][0]} ${w.pts[0][1]} C${w.pts[1][0]} ${w.pts[1][1]} ${w.pts[2][0]} ${w.pts[2][1]} ${w.pts[3][0]} ${w.pts[3][1]}`
      : `M${w.pts[0][0]} ${w.pts[0][1]} L${w.pts[1][0]} ${w.pts[1][1]}`;
    svg += `<path d="${d}" stroke="var(--wire)" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }
  for (const [dx, dy] of dots) {
    svg += `<circle cx="${dx}" cy="${dy}" r="4.5" fill="var(--bg-deep)" stroke="var(--wire)" stroke-width="2"/>`;
  }
  svg += '</svg>';

  // notch pointing from the selected tile down into the block pane
  const selX = selectedId !== undefined ? centerById[selectedId] : undefined;
  const notch = selX !== undefined ? (
    <svg className="notch" style={{ left: selX - 11 }} viewBox="0 0 22 11">
      <path d="M0 11 L11 0 L22 11 Z" fill="var(--bg)" />
      <path d="M0 11 L11 0 L22 11" fill="none" stroke="var(--line)" strokeWidth="1" />
    </svg>
  ) : undefined;

  return (
    <div className="board" ref={ref} style={{ height }}>
      {head}
      <div dangerouslySetInnerHTML={{ __html: svg }} />
      {nodes}
      {tags.map(([tx, ty, t]) => (
        <span key={tx + t} className="jtag" style={{ left: tx, top: ty }}>{t}</span>
      ))}
      {notch}
      {overflow && <div className="fadeR"><I name="chevron-down" s={14} /></div>}
    </div>
  );
}
