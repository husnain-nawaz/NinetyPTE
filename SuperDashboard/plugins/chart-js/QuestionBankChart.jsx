import { useEffect, useRef } from 'react';
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, Legend, LinearScale, Tooltip);

export default function QuestionBankChart({ rows, tracks, darkMode }) {
  const canvas = useRef(null);

  useEffect(() => {
    const textColor = darkMode ? '#d4d4d8' : '#475569';
    const gridColor = darkMode ? '#3f3f46' : '#e2e8f0';
    const colors = darkMode ? ['#22d3ee', '#a78bfa'] : ['#0e7490', '#7c3aed'];
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: rows.map(({ label }) => label),
        datasets: tracks.map(({ id, label }, index) => ({
          label,
          data: rows.map((row) => row[id]),
          backgroundColor: colors[index],
          borderRadius: 4,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { labels: { color: textColor } } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: textColor, precision: 0 }, grid: { color: gridColor } },
        },
      },
    });

    return () => chart.destroy();
  }, [darkMode, rows, tracks]);

  return (
    <div className="relative h-64 sm:h-80">
      <canvas ref={canvas} role="img" aria-label="Bar chart of active practice questions by skill and track. Counts are available in the table below." />
    </div>
  );
}
