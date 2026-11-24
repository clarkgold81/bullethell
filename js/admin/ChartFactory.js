/**
 * ChartFactory.js
 * Chart.js 인스턴스 생성을 담당하는 팩토리 클래스입니다.
 */
export class ChartFactory {
    /**
     * 라인 차트 생성
     * @param {string} canvasId - 캔버스 엘리먼트 ID
     * @param {any} config - 차트 설정 (labels, data, label, color)
     */
    static createLineChart(canvasId, { labels, data, label, color }) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        // @ts-ignore
        return new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels.map((d) => (d.includes('-') ? d.slice(5) : d)),
                datasets: [
                    {
                        label: label,
                        data: data,
                        borderColor: color,
                        backgroundColor: ChartFactory.hexToRgba(color, 0.1),
                        tension: 0.4,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#888' } },
                    y: {
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { color: '#888', beginAtZero: true, precision: 0 }
                    }
                }
            }
        });
    }

    /**
     * 도넛 차트 생성
     * @param {string} canvasId
     * @param {any} data
     */
    static createDoughnutChart(canvasId, data) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        // @ts-ignore
        return new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['게임 시작', '광고', '기타'],
                datasets: [
                    {
                        data: [data.starts, data.ads, data.others],
                        backgroundColor: ['#38bdf8', '#818cf8', '#334155'],
                        borderColor: 'transparent'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { color: '#94a3b8' } } }
            }
        });
    }

    static hexToRgba(hex, alpha) {
        if (!hex) return `rgba(0, 242, 255, ${alpha})`;
        let r = 0,
            g = 0,
            b = 0;
        if (hex.length === 4) {
            r = parseInt(hex[1] + hex[1], 16);
            g = parseInt(hex[2] + hex[2], 16);
            b = parseInt(hex[3] + hex[3], 16);
        } else if (hex.length === 7) {
            r = parseInt(hex[1] + hex[2], 16);
            g = parseInt(hex[3] + hex[4], 16);
            b = parseInt(hex[5] + hex[6], 16);
        }
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
}
