/**
 * ShareCard.js
 *
 * 게임오버 결과 공유 카드(1080x1350 PNG)를 캔버스로 생성하고
 * Web Share(파일 공유) 또는 다운로드로 전달한다.
 * 초대 링크(?ref=CODE)를 카드에 포함해 바이럴 유입을 만든다.
 */

export function buildInviteUrl(origin, pathname, code) {
    const base = `${origin ?? ''}${pathname ?? '/'}`;
    return code ? `${base}?ref=${encodeURIComponent(code)}` : base;
}

/**
 * @param {{points:number, time:number|string, rankText?:string, playerName?:string, inviteUrl?:string, labels?:{title:string, timeLabel:string, rankLabel:string, beatLabel:string, inviteLabel:string}}} opts
 * @returns {Promise<Blob|null>}
 */
export async function createShareCardBlob(opts) {
    const { points, time, rankText = '', playerName = '', inviteUrl = '', labels } = opts ?? {};
    const L = labels ?? {
        title: 'Dodge! the Bullets!',
        timeLabel: 'TIME',
        rankLabel: 'RANK',
        beatLabel: 'Can you beat this?',
        inviteLabel: 'Play now'
    };

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 배경 그라데이션
    const grad = ctx.createLinearGradient(0, 0, 0, 1350);
    grad.addColorStop(0, '#0a1224');
    grad.addColorStop(0.55, '#0d1b33');
    grad.addColorStop(1, '#05070f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // 중앙 글로우 링
    ctx.save();
    ctx.shadowColor = 'rgba(0,242,255,0.9)';
    ctx.shadowBlur = 60;
    ctx.strokeStyle = '#00f2ff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(540, 430, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#bff6ff';
    ctx.beginPath();
    ctx.arc(540, 430, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText(L.title, 540, 180);

    if (playerName) {
        ctx.font = '44px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(playerName, 540, 240);
    }

    ctx.font = 'bold 40px sans-serif';
    ctx.fillStyle = 'rgba(0,242,255,0.9)';
    ctx.fillText(L.beatLabel, 540, 690);

    ctx.font = '900 170px sans-serif';
    ctx.fillStyle = '#ffd700';
    ctx.fillText(Number(points ?? 0).toLocaleString(), 540, 880);

    ctx.font = '56px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const timeText = `${L.timeLabel} ${time ?? 0}s`;
    ctx.fillText(rankText ? `${timeText}   ·   ${L.rankLabel} ${rankText}` : timeText, 540, 990);

    if (inviteUrl) {
        ctx.font = 'bold 40px sans-serif';
        ctx.fillStyle = '#00f2ff';
        ctx.fillText(L.inviteLabel, 540, 1150);
        ctx.font = '34px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillText(inviteUrl, 540, 1210);
    }

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/** Web Share가 가능하면 파일 공유, 아니면 PNG 다운로드. 결과를 반환 */
export async function shareOrDownloadCard(blob, filename = 'flash-dodge-score.png') {
    if (!blob) return 'failed';
    const file = new File([blob], filename, { type: 'image/png' });

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: 'Flash Dodge' });
            return 'shared';
        } catch (error) {
            if (error?.name === 'AbortError') return 'cancelled';
            // 공유 실패 시 다운로드로 폴백
        }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
}
