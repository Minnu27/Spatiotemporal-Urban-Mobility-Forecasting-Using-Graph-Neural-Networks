'use client';

import { useState } from 'react';
import research from '@/data/research.json';

const monthFormatter = new Intl.DateTimeFormat('en', {month:'short',timeZone:'UTC'});
const calendar = research.experiment.splits.flatMap(split =>
  split.months.map(month => ({
    month,
    label: monthFormatter.format(Date.UTC(2025, month - 1, 1)),
    split,
  }))
).sort((a,b) => a.month-b.month);

export default function ExperimentCalendar() {
  const [month,setMonth] = useState(research.experiment.splits.find(split => split.key === 'test')!.months[0]);
  const selected = calendar.find(entry => entry.month === month)!;
  return <section className="experiment-calendar" aria-label="2025 experiment calendar">
    <div className="calendar-board" role="group" aria-label="Select a month">
      {calendar.map(entry =>
        <button key={entry.month} type="button" aria-pressed={entry.month === month}
          aria-label={entry.label+' 2025, '+entry.split.name}
          data-related={entry.split.key === selected.split.key} onClick={()=>setMonth(entry.month)}>
          <span>{entry.label}</span>
        </button>
      )}
    </div>
    <div className="calendar-detail" aria-live="polite">
      <h3>{selected.label} · {selected.split.name}</h3>
      <p>{selected.split.period}</p>
      <strong>{selected.split.origins.toLocaleString('en-US')}</strong>
      <p>eligible forecast origins across this split</p>
    </div>
  </section>;
}
