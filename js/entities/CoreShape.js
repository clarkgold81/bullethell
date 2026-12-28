/**
 * CoreShape.js
 *
 * 탑뷰 비행기 스킨의 부품 좌표를 만든다.
 * Pixi 렌더러, Canvas 렌더러, 샵 미리보기(SVG)가 같은 좌표를 공유한다.
 * 좌표는 중심 (0,0) 기준 [x1, y1, x2, y2, ...] 평면 배열이며,
 * 기수(코)가 위(-y), 꼬리가 아래(+y)를 향한다.
 *
 * 도형 이름은 날개 형태를 뜻한다.
 * - triangle: 델타익 (삼각 날개)
 * - square: 직선익 (사각 날개)
 * - pentagon: 후퇴익 (오각 날개)
 * - hexagon: 후퇴익 + 앞날개(카나드)
 */

// 동체: 뾰족한 기수에서 꼬리로 이어지는 긴 몸통
const FUSELAGE = [
    [0, -1.12], [0.13, -0.82], [0.24, -0.35], [0.27, 0.25],
    [0.2, 0.72], [0.13, 0.92], [-0.13, 0.92], [-0.2, 0.72],
    [-0.27, 0.25], [-0.24, -0.35], [-0.13, -0.82]
];

// 오른쪽 주날개 (왼쪽은 좌우 대칭)
const WINGS = {
    triangle: [[0.16, -0.05], [1.08, 0.78], [1.08, 0.92], [0.18, 0.72]],
    square: [[0.18, -0.02], [1.02, -0.02], [1.02, 0.4], [0.18, 0.4]],
    pentagon: [[0.16, -0.18], [0.72, 0.12], [1.04, 0.48], [0.92, 0.72], [0.18, 0.58]],
    hexagon: [[0.16, -0.12], [0.98, 0.42], [1.04, 0.66], [0.55, 0.72], [0.18, 0.6]]
};

// 오른쪽 주날개 중심선: 동체 쪽에서 날개 끝으로 이어지는 선.
// 날개 모양마다 끝 위치가 달라 삼각(델타익 끝 아래)·사각(직선익 끝 가운데)처럼 따로 맞춘다.
const WING_STRIPES = {
    triangle: [[0.24, 0.34], [0.94, 0.8]],
    square: [[0.24, 0.19], [0.92, 0.19]],
    pentagon: [[0.24, 0.26], [0.9, 0.56]],
    hexagon: [[0.24, 0.28], [0.92, 0.58]]
};

// 육각 쉽 앞날개(카나드)
const CANARD = [[0.15, -0.62], [0.62, -0.28], [0.66, -0.12], [0.16, -0.3]];

// 오른쪽 꼬리날개(수평안정판)
const TAIL = [[0.12, 0.6], [0.58, 0.98], [0.6, 1.08], [0.13, 0.94]];

function scalePoints(points, radius) {
    const flat = [];
    for (const [x, y] of points) flat.push(x * radius, y * radius);
    return flat;
}

function mirrorPoints(points) {
    return [...points].reverse().map(([x, y]) => [-x, y]);
}

/**
 * 도형 이름과 반지름으로 탑뷰 비행기 부품 좌표를 반환한다.
 * 모르는 도형은 기본 육각 쉽으로 폴백한다.
 */
export function getShipParts(shape, radius) {
    const wing = WINGS[shape] || WINGS.hexagon;
    return {
        fuselage: scalePoints(FUSELAGE, radius),
        wings: [scalePoints(wing, radius), scalePoints(mirrorPoints(wing), radius)],
        canards:
            shape === 'hexagon'
                ? [scalePoints(CANARD, radius), scalePoints(mirrorPoints(CANARD), radius)]
                : [],
        tails: [scalePoints(TAIL, radius), scalePoints(mirrorPoints(TAIL), radius)],
        stripes: [
            scalePoints(WING_STRIPES[shape] || WING_STRIPES.hexagon, radius),
            scalePoints(mirrorPoints(WING_STRIPES[shape] || WING_STRIPES.hexagon), radius)
        ]
    };
}
