import pigImg from "./assets/pets/pig.png";
import catImg from "./assets/pets/cat.png";
import dogImg from "./assets/pets/dog.png";
import pigIdle from "./assets/pets/pig_idle.apng";
import pigWalk from "./assets/pets/pig_walk.apng";
import pigEat from "./assets/pets/pig_eat.apng";
import catIdle from "./assets/pets/cat_idle.apng";
import catWalk from "./assets/pets/cat_walk.apng";
import catEat from "./assets/pets/cat_eat.apng";
import dogIdle from "./assets/pets/dog_idle.apng";
import dogWalk from "./assets/pets/dog_walk.apng";
import dogEat from "./assets/pets/dog_eat.apng";

export interface PetAnims {
  idle: string;
  walk: string;
  eat: string;
}

export interface Pet {
  id: string;
  name: string;
  emoji: string;
  img: string;
  anims: PetAnims;
}

const pets: Pet[] = [
  {
    id: "pig",
    name: "小猪",
    emoji: "🐷",
    img: pigImg,
    anims: { idle: pigIdle, walk: pigWalk, eat: pigEat },
  },
  {
    id: "cat",
    name: "小猫",
    emoji: "🐱",
    img: catImg,
    anims: { idle: catIdle, walk: catWalk, eat: catEat },
  },
  {
    id: "dog",
    name: "小狗",
    emoji: "🐶",
    img: dogImg,
    anims: { idle: dogIdle, walk: dogWalk, eat: dogEat },
  },
];

export { pets };
