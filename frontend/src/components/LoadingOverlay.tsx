import { usePod } from '@/provider/pod-provider';

export function LoadingOverlay() {
  const { loading, progress } = usePod();

  if (!loading && progress === undefined) return null;

  const pct = progress ?? 0;

  return (
    <div className="loading-overlay">
      <div style={{ width: 288, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        <div className="muted">Loading presets from device…</div>
        <div style={{
          width: '100%', height: 6, borderRadius: 3, background: 'var(--raised)', overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', borderRadius: 3, transition: 'width .2s',
            width: `${pct}%`, background: 'linear-gradient(90deg, #d8a83b, var(--accent-bright))',
          }} />
        </div>
        <div className="num" style={{ fontSize: 12, color: 'var(--accent)' }}>{pct}%</div>
      </div>
    </div>
  );
}
