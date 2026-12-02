export type Product = { name: string; nav: string[]; current: number; util: string };

/** Each palette is presented as a product that could plausibly ship it. */
export const paletteProducts: Record<number, Product> = {
  1: { name: 'POLARIS OPS', nav: ['总览', '信号', '网络', '值班'], current: 0, util: 'UTC+8 22:41 · 60fps' },
  2: { name: '青禾人才', nav: ['职位', '候选人', '面试', '人才库'], current: 1, util: '本周 42 场面试' },
  3: { name: '精工 MES', nav: ['设备', '波形', '告警', '检修'], current: 0, util: '132 台在线' },
  4: { name: 'Flowbase', nav: ['合同', '团队', '账单', '设置'], current: 3, util: '自动保存' },
  5: { name: 'Grid Ops', nav: ['排班', '资源', '冲突', '报表'], current: 0, util: '第 49 周' },
  6: { name: 'Lumen', nav: ['概览', '拆解', '实验', '留存'], current: 1, util: '近 90 天' },
  7: { name: 'MERIDIAN', nav: ['在途', '港口', '冷链', '预警'], current: 0, util: '9 条航线' },
  8: { name: 'LINE · IoT', nav: ['产线', '能耗', '传感器', '维护'], current: 0, util: '1,864 点位' },
  9: { name: 'MARKET', nav: ['战报', '商品', '渠道', '人群'], current: 0, util: '大促 D2' },
  10: { name: 'Ledger', nav: ['稿件', '项目', '发票'], current: 1, util: '68 个在做' },
};