import { model } from '@/../wailsjs/go/models';
import { DragEvent } from 'react';

interface Props {
  item: model.PedalBoardItem;
  selected: boolean;
  onClick?: () => void;
  onToggle?: (active: boolean) => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
  label?: string;
}

const kindClass: Record<string, string> = {
  amp: 'amp',
  cab: 'cab',
  pedal: '',
  mixer: 'mixer',
  dt: 'dt',
  none: 'cab',
};

export function PedalCard({
  item,
  selected,
  onClick,
  onToggle,
  onDragStart,
  onDragOver,
  onDrop,
  label,
}: Props) {
  const name = item.name || (item.kind === 'none' ? 'Empty' : 'Unnamed');
  const kindLabel = item.kind === 'none' ? 'empty' : item.kind;
  const isOff = item.kind === 'none' || !item.active;

  return (
    <div
      className={`pedal-card ${kindClass[item.kind] ?? ''} ${selected ? 'selected' : ''} ${isOff ? 'off' : ''}`}
      draggable={item.kind === 'pedal'}
      onClick={onClick}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}>
      {label ? <div className="card-badge">{label}</div> : null}
      <div className="card-title">{name}</div>
      <div className="card-kind">{kindLabel}</div>
      {item.params.length > 0 ? (
        <div className="flex flex-wrap gap-1 justify-center">
          {item.params.slice(0, 2).map((p) => (
            <span key={p.id} className="card-badge">
              {p.value}
            </span>
          ))}
        </div>
      ) : null}
      {item.kind === 'pedal' ? (
        <button
          className={`toggle ${item.active ? 'on' : ''}`}
          title="toggle"
          onClick={(e) => {
            e.stopPropagation();
            onToggle?.(!item.active);
          }}>
          <span className="knob" />
        </button>
      ) : null}
    </div>
  );
}