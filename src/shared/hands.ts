export const HANDS = ['edge', 'codes'] as const
export type Hand = (typeof HANDS)[number]
