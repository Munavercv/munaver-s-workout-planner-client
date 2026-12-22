'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';

/**
 * Number input that keeps the raw text while typing ("1." / "") and reports
 * a number (or null) upward. `scale` converts display units (e.g. minutes -> seconds).
 */
export function NumInput({ value, onChange, decimal = false, scale = 1, ...props }) {
  const toText = (v) => (v == null ? '' : String(Math.round((v / scale) * 100) / 100));
  const [text, setText] = useState(toText(value));
  useEffect(() => {
    const parsed = text === '' ? null : Number(text) * scale;
    if (parsed !== value && !(Number.isNaN(parsed) && value == null)) setText(toText(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        if (!/^\d*\.?\d*$/.test(t)) return;
        setText(t);
        if (t === '' || t === '.') return onChange(null);
        const n = Number(t) * scale;
        onChange(decimal ? Math.round(n * 100) / 100 : Math.round(n));
      }}
      {...props}
    />
  );
}
