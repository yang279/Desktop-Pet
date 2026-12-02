import pigImg from "./assets/pets/pig.png";
import catImg from "./assets/pets/cat.png";
import dogImg from "./assets/pets/dog.png";
import pigIdle from "./assets/pets/pig_idle.apng";
import pigWalkLeft from "./assets/pets/pig_walk_left.apng";
import pigWalkRight from "./assets/pets/pig_walk_right.apng";
import pigEat from "./assets/pets/pig_eat.apng";
import catIdle from "./assets/pets/cat_idle.apng";
import catWalk from "./assets/pets/cat_walk.apng";
import catEat from "./assets/pets/cat_eat.apng";
import dogIdle from "./assets/pets/dog_idle.apng";
import dogWalk from "./assets/pets/dog_walk.apng";
import dogEat from "./assets/pets/dog_eat.apng";

export interface PetAnims {
  idle: string;
  walkLeft: string;
  walkRight: string;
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
    anims: { idle: pigIdle, walkLeft: pigWalkLeft, walkRight: pigWalkRight, eat: pigEat },
  },
  {
    id: "cat",
    name: "小猫",
    emoji: "🐱",
    img: catImg,
    anims: { idle: catIdle, walkLeft: catWalk, walkRight: catWalk, eat: catEat },
  },
  {
    id: "dog",
    name: "小狗",
    emoji: "🐶",
    img: dogImg,
    anims: { idle: dogIdle, walkLeft: dogWalk, walkRight: dogWalk, eat: dogEat },
  },
];

export { pets };
