import { usePod } from '@/provider/pod-provider';

export function LoadingOverlay() {
  const { loading, progress } = usePod();

  if (!loading && progress === undefined) return null;

  const pct = progress ?? 0;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(17,17,17,0.82)' }}>
      <div className="w-72 flex flex-col items-center gap-3">
        <div className="text-sm text-[--fg-dim]">
          Loading presets from device…
        </div>
        <div className="w-full h-1.5 rounded bg-[--bg-3] overflow-hidden">
          <div
            className="h-full rounded transition-all"
            style={{
              width: `${pct}%`,
              background: 'var(--accent)',
            }}
          />
        </div>
        <div className="text-xs text-[--accent-hi]">{pct}%</div>
      </div>
    </div>
  );
}