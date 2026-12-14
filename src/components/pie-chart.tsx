import { useEffect, useRef } from 'react';
import * as d3 from 'd3';

export interface PieDatum {
  label: string;
  value: number;
}

interface PieChartProps {
  data: PieDatum[];
  size?: number;
  colors?: string[];
}

const DEFAULT_COLORS = [
  '#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4',
  '#a855f7', '#ec4899', '#84cc16', '#0ea5e9', '#f97316',
  '#14b8a6', '#eab308', '#8b5cf6', '#10b981', '#f43f5e',
];

export default function PieChart({ data, size = 220, colors = DEFAULT_COLORS }: PieChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const total = data.reduce((sum, d) => sum + d.value, 0);
    if (total <= 0 || data.length === 0) return;

    const radius = size / 2;
    const innerRadius = radius * 0.55;

    const g = svg
      .attr('viewBox', `0 0 ${size} ${size}`)
      .attr('width', size)
      .attr('height', size)
      .append('g')
      .attr('transform', `translate(${radius}, ${radius})`);

    const pie = d3
      .pie<PieDatum>()
      .value((d) => d.value)
      .sort(null);

    const arc = d3
      .arc<d3.PieArcDatum<PieDatum>>()
      .innerRadius(innerRadius)
      .outerRadius(radius - 2);

    const arcs = pie(data);

    const tooltip = d3.select(tooltipRef.current);

    g.selectAll('path')
      .data(arcs)
      .enter()
      .append('path')
      .attr('d', arc as any)
      .attr('fill', (_, i) => colors[i % colors.length])
      .attr('stroke', 'var(--background)')
      .attr('stroke-width', 2)
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        d3.select(this).attr('opacity', 0.85);
        const pct = ((d.data.value / total) * 100).toFixed(1);
        tooltip
          .style('opacity', '1')
          .html(`<strong>${d.data.label}</strong><br/>${d.data.value} (${pct}%)`);
      })
      .on('mousemove', function (event: any) {
        const container = (svgRef.current?.parentElement as HTMLElement) || document.body;
        const rect = container.getBoundingClientRect();
        tooltip
          .style('left', `${event.clientX - rect.left + 12}px`)
          .style('top', `${event.clientY - rect.top + 12}px`);
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1);
        tooltip.style('opacity', '0');
      });

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-0.2em')
      .attr('font-size', '13px')
      .attr('fill', 'var(--muted-foreground)')
      .text('Total');

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1.1em')
      .attr('font-size', '20px')
      .attr('font-weight', '700')
      .attr('fill', 'var(--foreground)')
      .text(total.toLocaleString('en-US'));
  }, [data, size, colors]);

  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (data.length === 0 || total <= 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ width: size, height: size }}
      >
        No data available
      </div>
    );
  }

  return (
    <div className="relative inline-block">
      <svg ref={svgRef} />
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute z-10 rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md transition-opacity"
        style={{ opacity: 0, left: 0, top: 0 }}
      />
    </div>
  );
}

export function PieLegend({ data, colors = DEFAULT_COLORS }: { data: PieDatum[]; colors?: string[] }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total <= 0) return null;
  return (
    <ul className="space-y-1.5">
      {data.map((d, i) => {
        const pct = ((d.value / total) * 100).toFixed(1);
        return (
          <li key={d.label} className="flex items-center gap-2 text-sm">
            <span
              className="inline-block h-3 w-3 rounded-sm shrink-0"
              style={{ backgroundColor: colors[i % colors.length] }}
            />
            <span className="flex-1 truncate">{d.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {d.value} · {pct}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
