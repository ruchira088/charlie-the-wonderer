// Charlie's skeleton in the standing rest pose. Shared by the groomer (node) and the game.
export const HEAD = [0, 0.3, 0.165];
const h = (x, y, z) => [HEAD[0] + x, HEAD[1] + y, HEAD[2] + z];
const B = (n, parent, p) => ({ n, parent, p });
export const BONES = [
  B('root', null, [0, 0, 0]),
  B('hips', 'root', [0, 0.19, -0.11]),
  B('spine', 'hips', [0, 0.195, -0.03]),
  B('chest', 'spine', [0, 0.19, 0.05]),
  B('neck', 'chest', [0, 0.212, 0.09]),
  B('head', 'neck', h(0, -0.014, -0.024)),
  B('jaw', 'head', h(0, -0.026, 0.008)),
  B('earL', 'head', h(0.032, 0.033, -0.004)),
  B('earTL', 'earL', h(0.0485, 0.014, -0.002)),
  B('earR', 'head', h(-0.032, 0.033, -0.004)),
  B('earTR', 'earR', h(-0.0485, 0.014, -0.002)),
  B('tail0', 'hips', [0, 0.222, -0.155]),
  B('tail1', 'tail0', [0, 0.252, -0.178]),
  B('tail2', 'tail1', [0, 0.287, -0.184]),
  B('tail3', 'tail2', [0.002, 0.318, -0.172]),
  B('tail4', 'tail3', [0.005, 0.337, -0.148]),
];
for (const [s, S] of [
  [1, 'L'],
  [-1, 'R'],
])
  BONES.push(
    B('fUp' + S, 'chest', [s * 0.04, 0.17, 0.075]),
    B('fLo' + S, 'fUp' + S, [s * 0.044, 0.105, 0.06]),
    B('fPaw' + S, 'fLo' + S, [s * 0.044, 0.033, 0.07]),
    B('hUp' + S, 'hips', [s * 0.036, 0.17, -0.115]),
    B('hLo' + S, 'hUp' + S, [s * 0.044, 0.108, -0.088]),
    B('hMe' + S, 'hLo' + S, [s * 0.045, 0.052, -0.142]),
    B('hPaw' + S, 'hMe' + S, [s * 0.045, 0.017, -0.134]),
  );
