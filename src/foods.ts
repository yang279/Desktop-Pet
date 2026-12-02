export interface Food {
  id: string;
  emoji: string;
  name: string;
  hunger: number;
  affection: number;
}

export const foods: Food[] = [
  { id: "carrot", emoji: "🥕", name: "胡萝卜", hunger: 10, affection: 2 },
  { id: "apple", emoji: "🍎", name: "苹果", hunger: 15, affection: 2 },
  { id: "cake", emoji: "🍰", name: "蛋糕", hunger: 20, affection: 5 },
  { id: "meat", emoji: "🍖", name: "肉", hunger: 30, affection: 3 },
];
