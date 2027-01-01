type Row = { label: string; value: string | number; color?: string };

/** Content of a Recharts tooltip, in the style of the app's own tooltips. */
export function ChartTooltip({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-popover-foreground text-sm shadow-md">
      <p className="font-medium">{title}</p>
      <ul>
        {rows.map(({ label, value, color }) => (
          <li key={label} className="flex items-center gap-2">
            {color && <ChartSwatch color={color} />}
            {label}: <span className="tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-[2px]"
      style={{ backgroundColor: color }}
    />
  );
}
