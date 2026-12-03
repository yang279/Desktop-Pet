import pigImg from "./assets/pets/pig.png";
import pigIdle from "./assets/pets/pig_idle.apng";
import pigWalkLeft from "./assets/pets/pig_walk_left.apng";
import pigWalkRight from "./assets/pets/pig_walk_right.apng";
import pigEat from "./assets/pets/pig_eat.apng";
import pigGrabbed from "./assets/pets/pig_grabbed.apng";
import pigPoke from "./assets/pets/pig_poke.apng";
import pigInteract from "./assets/pets/pig_interact.apng";
import pigYawn from "./assets/pets/pig_yawn.apng";
import pigStretch from "./assets/pets/pig_stretch.apng";
import pigLook from "./assets/pets/pig_look.apng";

export interface PetAnims {
  idle: string;
  /** 方向感知待机(可选): 停步后朝上次行走方向站立, 缺省回退 idle */
  idleLeft?: string;
  idleRight?: string;
  walkLeft: string;
  walkRight: string;
  eat: string;
  /** 被拎起/拖拽时的挣扎(可选): 素材未生成时回退待机 */
  grabbed?: string;
  /** 点击回应(可选): 戳一戳的欢脱反应, 素材未生成时只有 CSS 弹跳 */
  poke?: string;
  /** 陪玩互动(可选): 双击/菜单"陪我玩"的开心蹦跳 */
  interact?: string;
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
      grabbed: pigGrabbed,
      poke: pigPoke,
      interact: pigInteract,
      // 随机小动作: 已接入 yawn/stretch/look; wag/charm 素材未生成仍为 idle 占位
      yawn: pigYawn,
      stretch: pigStretch,
      look: pigLook,
      wag: pigIdle,
      charm: pigIdle,
    },
  },
];

export { pets };
