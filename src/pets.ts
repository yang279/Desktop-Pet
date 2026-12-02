export interface Pet {
  id: string;
  name: string;
  emoji: string;
  img: string;
}

import pigImg from "./assets/pets/pig.png";
import catImg from "./assets/pets/cat.png";
import dogImg from "./assets/pets/dog.png";

const pets: Pet[] = [
  { id: "pig", name: "小猪", emoji: "🐷", img: pigImg },
  { id: "cat", name: "小猫", emoji: "🐱", img: catImg },
  { id: "dog", name: "小狗", emoji: "🐶", img: dogImg },
];

export { pets };
