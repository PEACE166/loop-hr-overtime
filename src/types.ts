export type BossPresetId = 'balding-director' | 'gold-rim-visionary' | 'cold-slickback';

export interface TuningParams {
  /** 深夜压抑度 (0.00 - 1.00): ambient darkness, fog, fluorescent flicker, rain dread */
  overtimeDread: number;
  /** 重力系数 (0.15 - 2.50 G): physics world gravity multiplier */
  gravityScale: number;
  /** CRT 故障感 (0.00 - 1.00): chromatic split, tear lines, static noise, head jitter */
  crtGlitch: number;
  /** PTSD 音效浓度 (0.00 - 1.00): HVAC/ballast/rain mix + IM ping & heartbeat frequency */
  ptsdAudio: number;
}

export const DEFAULT_TUNING_PARAMS: TuningParams = {
  overtimeDread: 0.68,
  gravityScale: 1.0,
  crtGlitch: 0.28,
  ptsdAudio: 0.55,
};

export interface TuningRecipeExport {
  game: 'LOOP HR: OVERTIME';
  stage: 'Stage 1 — Late-Night 3D Chamber & CRT Boss Rig';
  exportedAt: string;
  portraitSource: BossPresetId | 'local-custom-photo';
  params: TuningParams;
}

export type DecalKind = 'crack' | 'bsod' | 'stamp-reject' | 'stamp-rewrite' | 'stamp-no-grip' | 'flyswatter';

export interface BossDecal {
  kind: DecalKind;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  rotation: number; // radians
  scale: number;
  seed: number;
}

export interface BossPresetMeta {
  id: BossPresetId;
  name: string;
  title: string;
  quote: string;
}

export const BOSS_PRESETS: BossPresetMeta[] = [
  {
    id: 'balding-director',
    name: '地中海总监',
    title: 'VP // 战略闭环组',
    quote: '“年轻人别计较眼前的加班费，看长远赋能！”',
  },
  {
    id: 'gold-rim-visionary',
    name: '金丝眼镜画饼王',
    title: 'SVP // 生态布道官',
    quote: '“今年上市前先把颗粒度对齐，期权稳的。”',
  },
  {
    id: 'cold-slickback',
    name: '冷血大背头',
    title: 'GM // 降本增效办',
    quote: '“周五晚十一点就想走？你对团队没有敬畏心。”',
  },
];

export const BOSS_BUZZWORDS: string[] = [
  '底层逻辑在哪？抓手在哪？今晚不闭环谁都别想走！',
  '先把颗粒度对齐一下，明天早会八点半我要看到终版。',
  '公司给你这个平台，是让你来拿加班费的吗？格局打开！',
  '这个方案毫无体感，推倒重写，周末顺手迭代三版。',
  '不要老说人手不够，要学会自我赋能、向上兼容！',
  '年终奖？那是给真正有主人翁精神的奋斗者准备的！',
  '外面大环境这么差，能在这里 996 是你的福报。',
  '别跟我提双休，狼性团队没有周末，只有冲刺节点！',
];
