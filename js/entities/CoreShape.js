/**
 * CoreShape.js
 *
 * 코어 도형 스킨의 외곽선 좌표를 만든다.
 * Pixi 렌더러(poly), Canvas 렌더러, 샵 미리보기(SVG)가 같은 좌표를 공유한다.
 * 반환값은 중심 (0,0) 기준 [x1, y1, x2, y2, ...] 평면 배열이다.
 */

function regularPolygon(sides, radius, rotation = -Math.PI / 2) {
    const points = [];
    for (let i = 0; i < sides; i++) {
        const angle = rotation + (Math.PI * 2 * i) / sides;
        points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    return points;
}

function starPoints(radius) {
    const points = [];
    const inner = radius * 0.48;
    for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (Math.PI * i) / 5;
        const r = i % 2 === 0 ? radius : inner;
        points.push(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    return points;
}

function crossPoints(radius) {
    const a = radius; // 팔 끝까지의 거리
    const b = radius * 0.38; // 팔 두께의 절반
    return [
        -b, -a, b, -a, b, -b, a, -b, a, b, b, b,
        b, a, -b, a, -b, b, -a, b, -a, -b, -b, -b
    ];
}

function heartPoints(radius) {
    const points = [];
    const steps = 28;
    const scale = radius / 17;
    for (let i = 0; i < steps; i++) {
        const t = (Math.PI * 2 * i) / steps;
        const x = 16 * Math.sin(t) ** 3;
        const y =
            13 * Math.cos(t) -
            5 * Math.cos(2 * t) -
            2 * Math.cos(3 * t) -
            Math.cos(4 * t);
        points.push(x * scale, -y * scale);
    }
    return points;
}

function crescentPoints(radius) {
    const points = [];
    const steps = 18;
    // 바깥 원: 오른쪽 위에서 왼쪽을 돌아 오른쪽 아래까지
    for (let i = 0; i <= steps; i++) {
        const angle = Math.PI * 0.32 + (Math.PI * 1.36 * i) / steps;
        points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    // 안쪽 원(오른쪽으로 치우친 원)으로 되돌아와 초승달을 닫는다
    const innerRadius = radius * 0.82;
    const innerCenterX = radius * 0.45;
    for (let i = steps; i >= 0; i--) {
        const angle = Math.PI * 0.32 + (Math.PI * 1.36 * i) / steps;
        points.push(
            innerCenterX + Math.cos(angle) * innerRadius,
            Math.sin(angle) * innerRadius
        );
    }
    return points;
}

/**
 * 도형 이름과 반지름으로 코어 외곽선 좌표를 반환한다.
 * 모르는 도형은 기본 육각형으로 폴백한다.
 */
export function getCoreShapePoints(shape, radius) {
    switch (shape) {
        case 'diamond':
            return [0, -radius * 1.15, radius * 0.72, 0, 0, radius * 1.15, -radius * 0.72, 0];
        case 'square':
            return regularPolygon(4, radius, Math.PI / 4);
        case 'pentagon':
            return regularPolygon(5, radius);
        case 'star':
            return starPoints(radius);
        case 'cross':
            return crossPoints(radius);
        case 'heart':
            return heartPoints(radius);
        case 'crescent':
            return crescentPoints(radius);
        case 'hexagon':
        default:
            return regularPolygon(6, radius, 0);
    }
}

/** 하트·초승달처럼 방향이 있는 도형은 빙글빙글 돌리면 어색해서 살랑이는 회전을 쓴다. */
export function isDirectionalCoreShape(shape) {
    return shape === 'heart' || shape === 'crescent';
}
