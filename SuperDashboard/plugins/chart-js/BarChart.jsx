import { useEffect, useRef } from 'react';
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, Legend, LinearScale, Tooltip);

export default function BarChart({ labels, datasets, darkMode, description, onSelect, stacked = false, formatValue, className = 'h-64 sm:h-80' }) {
  const canvas = useRef(null);

  useEffect(() => {
    const canvasElement = canvas.current;
    const textColor = darkMode ? '#d4d4d8' : '#475569';
    const gridColor = darkMode ? '#3f3f46' : '#e2e8f0';
    const colors = darkMode ? ['#22d3ee', '#a78bfa'] : ['#0e7490', '#7c3aed'];
    const chart = new Chart(canvasElement, {
      type: 'bar',
      data: {
        labels,
        datasets: datasets.map((dataset, index) => ({
          backgroundColor: colors[index % colors.length],
          borderRadius: 4,
          ...dataset,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: datasets.length > 1, labels: { color: textColor } },
          ...(formatValue && {
            tooltip: { callbacks: { label: ({ dataset, parsed }) => dataset.label + ' ' + formatValue(parsed.y) } },
          }),
        },
        scales: {
          x: { stacked, ticks: { color: textColor }, grid: { display: false } },
          y: {
            stacked,
            beginAtZero: true,
            ticks: { color: textColor, ...(formatValue ? { callback: formatValue } : { precision: 0 }) },
            grid: { color: gridColor },
          },
        },
        onClick: onSelect ? (_event, [bar]) => {
          if (bar) onSelect(bar.index);
        } : undefined,
        onHover: onSelect ? (_event, bars) => {
          canvasElement.style.cursor = bars.length ? 'pointer' : '';
        } : undefined,
      },
    });

    return () => {
      canvasElement.style.removeProperty('cursor');
      chart.destroy();
    };
  }, [darkMode, datasets, labels, onSelect, stacked, formatValue]);

  return (
    <div className={`relative ${className}`}>
      <canvas ref={canvas} role="img" aria-label={description} />
    </div>
  );
}
