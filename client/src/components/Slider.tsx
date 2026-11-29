import { useId } from 'react';

// Slider (design system Slider): a native range over whole numbers, its value with the unit on the right of the name,
// the scale under the track with the current step in bold, and why it is disabled (`hint`). Dragging, the track,
// the arrow keys, Home and End are the browser's; a screen reader reads `text`.
export function Slider({ label, min, max, value, onChange, text, disabled, hint }: {
  label: string; min: number; max: number; value: number; onChange: (v: number) => void; text: (v: number) => string;
  disabled?: boolean; hint?: string | null;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const middle = min + Math.round((max - min) / 2);
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className="dc-field dc-slider">
      <div className="dc-slider-head">
        <label className="dc-field-label" htmlFor={id}>{label}</label>
        <output className="dc-slider-value" htmlFor={id}>{text(value)}</output>
      </div>
      <input className="dc-slider-input" id={id} type="range" min={min} max={max} step={1} value={value} disabled={disabled}
        aria-valuetext={text(value)} aria-describedby={hint ? hintId : undefined}
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))} />
      <div className="dc-slider-scale" aria-hidden="true">
        {steps.map((s) => (
          <span key={s} className={s === value ? 'is-current' : undefined}>
            {steps.length <= 12 || s === min || s === max || s === middle ? s : ''}
          </span>
        ))}
      </div>
      {hint && <span className="dc-field-hint" id={hintId}>{hint}</span>}
    </div>
  );
}
