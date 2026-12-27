export type BossPresetId = 'balding-director' | 'gold-rim-visionary' | 'cold-slickback';

export type PortalColor = 'blue' | 'orange';

export type IntroPhase =
  | 'waiting-punch-in'
  | 'intro-oppressive'
  | 'awaiting-gun-pickup'
  | 'awaiting-boss-pull'
  | 'sandbox-active';

export interface TuningParams {
  /** 深夜压抑度 (0.00 - 1.00): ambient darkness, fog, fluorescent flicker, rain dread */
  overtimeDread: number;
  /** 重力系数 (0.15 - 2.50 G): physics world gravity multiplier */
  gravityScale: number;
  /** 传送门动量倍率 (0.80 - 2.40x): velocity amplification when exiting portals */
  portalBoost: number;
  /** 打击顿帧与震屏 (0.00 - 2.00x): impact hitstop freeze & camera shake multiplier */
  hitstopShake: number;
  /** CRT 故障感 (0.00 - 1.00): chromatic split, tear lines, static noise, head jitter */
  crtGlitch: number;
  /** PTSD 音效浓度 (0.00 - 1.00): HVAC/ballast/rain mix + IM ping & heartbeat frequency */
  ptsdAudio: number;
}

export const DEFAULT_TUNING_PARAMS: TuningParams = {
  overtimeDread: 0.62,
  gravityScale: 1.0,
  portalBoost: 1.3,
  hitstopShake: 1.0,
  crtGlitch: 0.28,
  ptsdAudio: 0.55,
};

export interface TuningRecipeExport {
  game: 'LOOP HR: OVERTIME';
  stage: 'Stage 2 — Portals, Mechanisms, Enriched 38F Chamber & 15s Intro';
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

export const BOSS_SCREAM_CAPTIONS: string[] = [
  '卧槽？！这不符合审批流程——！！',
  '慢点慢点！我把今年年终奖批给你——啊！！',
  '我的期权协议还在西装兜里——呜哇！！',
  '救命！HR 快记录这个员工的 360 环评！！',
  '停下！别往焚化炉扔——我明天批准双休！！',
  '这传送门没经过架构评审委员会批准啊——！！',
];

export const HR_BROADCAST_LINES = {
  introObserve: '【HR 广播】38 楼深夜测试已启动。二楼高管正在实时评估您的加班抗压颗粒度。',
  introGunReady: '【HR 提示】检测到工位桌遗留【业务闭环传送枪】。警告：严禁用于越级物理沟通。',
  introPullPrompt: '【系统引导】请向二楼暖黄观察室玻璃或墙面开火，将高管直接拖拽至测试间地板。',
  bossPulled: '【HR 警报】二楼观察室玻璃已破损！高管体面值清零，已切换为自由物理沟通模式。',
  incinerated: '【HR 广播】检测到高管已完成“人力优化”。2 秒后将通过天花板管道补发新任主管。',
  respawned: '【HR 广播】新任高管已空投就位。请继续保持高强度闭环对齐。',
};
