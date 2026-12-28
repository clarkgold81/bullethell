/**
 * CoreShape.js
 *
 * 탑뷰 우주선 코어의 선체 외곽선 좌표를 만든다.
 * Pixi 렌더러(poly), Canvas 렌더러, 샵 미리보기(SVG)가 같은 좌표를 공유한다.
 * 반환값은 중심 (0,0) 기준 [x1, y1, x2, y2, ...] 평면 배열이며,
 * 기수(코)가 위(-y)를 향하도록 꼭짓점 하나가 항상 위에 온다.
 */

function regularPolygon(sides, radius) {
    const points = [];
    for (let i = 0; i < sides; i++) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * i) / sides;
        points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    return points;
}

/**
 * 도형 이름과 반지름으로 우주선 선체 외곽선 좌표를 반환한다.
 * 삼각·사각·오각·육각만 있으며, 모르는 도형은 기본 육각형으로 폴백한다.
 */
export function getCoreShapePoints(shape, radius) {
    switch (shape) {
        case 'triangle':
            return regularPolygon(3, radius);
        case 'square':
            return regularPolygon(4, radius);
        case 'pentagon':
            return regularPolygon(5, radius);
        case 'hexagon':
        default:
            return regularPolygon(6, radius);
    }
}

/**
 * 선체 뒤쪽 양옆 날개(핀) 좌표. [왼쪽 날개, 오른쪽 날개] 평면 배열 쌍을 반환한다.
 * 기수가 위를 향한 기준이며, 선체 반지름에 비례한다.
 */
export function getShipFinPoints(radius) {
    const left = [
        -radius * 0.5, radius * 0.3,
        -radius * 1.05, radius * 0.9,
        -radius * 0.2, radius * 0.78
    ];
    const right = [
        radius * 0.5, radius * 0.3,
        radius * 1.05, radius * 0.9,
        radius * 0.2, radius * 0.78
    ];
    return [left, right];
}
