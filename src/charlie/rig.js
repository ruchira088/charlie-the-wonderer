// Charlie's skeleton in the standing rest pose. Shared by the groomer (node) and the game.
export const HEAD = [0, .3, .165];
const h = (x, y, z) => [HEAD[0] + x, HEAD[1] + y, HEAD[2] + z];
const B = (n, parent, p) => ({ n, parent, p });
export const BONES = [
  B('root', null, [0, 0, 0]),
  B('hips', 'root', [0, .19, -.11]),
  B('spine', 'hips', [0, .195, -.03]),
  B('chest', 'spine', [0, .19, .05]),
  B('neck', 'chest', [0, .212, .09]),
  B('head', 'neck', h(0, -.014, -.024)),
  B('jaw', 'head', h(0, -.026, .008)),
  B('earL', 'head', h(.032, .033, -.004)), B('earTL', 'earL', h(.0485, .014, -.002)),
  B('earR', 'head', h(-.032, .033, -.004)), B('earTR', 'earR', h(-.0485, .014, -.002)),
  B('tail0', 'hips', [0, .222, -.155]), B('tail1', 'tail0', [0, .252, -.178]), B('tail2', 'tail1', [0, .287, -.184]),
  B('tail3', 'tail2', [.002, .318, -.172]), B('tail4', 'tail3', [.005, .337, -.148]),
];
for (const [s, S] of [[1, 'L'], [-1, 'R']]) BONES.push(
  B('fUp' + S, 'chest', [s * .04, .17, .075]), B('fLo' + S, 'fUp' + S, [s * .044, .105, .06]), B('fPaw' + S, 'fLo' + S, [s * .044, .033, .07]),
  B('hUp' + S, 'hips', [s * .036, .17, -.115]), B('hLo' + S, 'hUp' + S, [s * .044, .108, -.088]), B('hMe' + S, 'hLo' + S, [s * .045, .052, -.142]), B('hPaw' + S, 'hMe' + S, [s * .045, .017, -.134]),
);
