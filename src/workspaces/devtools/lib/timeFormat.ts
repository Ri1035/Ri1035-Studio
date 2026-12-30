/** 精确计算目标时间相对当前时刻的前/后关系（过去显示「前」，未来显示「后」） */
export function formatRelativeTime(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs
  const abs = Math.abs(diff)
  if (abs < 1000) return '刚刚'
  const unit = abs < 60_000 ? '秒' : abs < 3_600_000 ? '分钟' : abs < 86_400_000 ? '小时' : '天'
  const value =
    unit === '秒'
      ? Math.round(abs / 1000)
      : unit === '分钟'
        ? Math.round(abs / 60_000)
        : unit === '小时'
          ? Math.round(abs / 3_600_000)
          : Math.round(abs / 86_400_000)
  return diff >= 0 ? `${value} ${unit}后` : `${value} ${unit}前`
}
