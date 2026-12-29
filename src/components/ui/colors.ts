export const buttonColors = ['white', 'black', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal', 'blue'] as const
export const badgeColors = ['white', 'gray', 'black', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal', 'blue'] as const
export const chipColors = ['black', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal', 'blue'] as const

export type ButtonColor = (typeof buttonColors)[number]
export type BadgeColor = (typeof badgeColors)[number]
export type ChipColor = (typeof chipColors)[number]
