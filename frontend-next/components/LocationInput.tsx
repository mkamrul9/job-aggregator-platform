'use client';

import React, { useState } from 'react';

const SUGGESTIONS = ['Bangladesh', 'Dhaka', 'India', 'Singapore', 'United States', 'United Kingdom', 'Germany', 'Canada', 'Australia', 'Europe'];

/** Free-text location that applies when the person presses Enter, picks a suggestion or leaves the field. */
export default function LocationInput({ id, value, onCommit, className }: {
  id: string; value: string; onCommit: (v: string) => void; className?: string;
}) {
  const [typed, setTyped] = useState<{ from: string; text: string } | null>(null);
  const shown = typed && typed.from === value ? typed.text : value;
  const commit = (v: string) => { if (v.trim() !== value) onCommit(v.trim()); };
  return (
    <>
      <input id={id} name="location" className={className} value={shown} placeholder="Any location" aria-label="Location" list={`${id}-list`} maxLength={100}
        onChange={(e) => {
          setTyped({ from: value, text: e.target.value });
          if (SUGGESTIONS.includes(e.target.value) || !e.target.value) commit(e.target.value);
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.currentTarget.form) { e.preventDefault(); commit(e.currentTarget.value); } }} />
      <datalist id={`${id}-list`}>{SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
    </>
  );
}
