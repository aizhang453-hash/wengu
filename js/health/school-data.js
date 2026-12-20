// 1978 年 1 月英国北部一所寄宿学校的流感 (甲型 H1N1): 763 个男生, 512 人病倒。
// 出处: 《英国医学杂志》1978 年 3 月 4 日「Influenza in a boarding school」; 原文只有图,
// 每天的数字是 De Vries 等 2006《A Course in Mathematical Biology》第 9 章从图上读的 (R 的 outbreaks 扩展包, MIT)。
// tools/health-more.R 生成, 别手改。day: 第几天 (1 月 21 日是第 0 天)
export const SCHOOL = {
  N: 763,
  sick: 512,
  day: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  in_bed: [3, 8, 26, 76, 225, 298, 258, 233, 189, 128, 68, 29, 14, 4],
  convalescent: [0, 0, 0, 0, 9, 17, 105, 162, 176, 166, 150, 85, 47, 20],
};

