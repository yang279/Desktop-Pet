import pigImg from "./assets/pets/pig.png";
import pigIdle from "./assets/pets/pig_idle.apng";
import pigWalkLeft from "./assets/pets/pig_walk_left.apng";
import pigWalkRight from "./assets/pets/pig_walk_right.apng";
import pigEat from "./assets/pets/pig_eat.apng";

export interface PetAnims {
  idle: string;
  walkLeft: string;
  walkRight: string;
  eat: string;
  /** 随机小动作(可选): 素材未生成时省略或不触发 */
  yawn?: string;
  stretch?: string;
  look?: string;
  wag?: string;
  charm?: string;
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
    // extras 暂用 idle 占位: 即梦生成对应动作视频后, 跑管线产出 pig_yawn.apng 等并替换槽位即生效
    anims: {
      idle: pigIdle,
      walkLeft: pigWalkLeft,
      walkRight: pigWalkRight,
      eat: pigEat,
      yawn: pigIdle,
      stretch: pigIdle,
      look: pigIdle,
      wag: pigIdle,
      charm: pigIdle,
    },
  },
];

export { pets };
