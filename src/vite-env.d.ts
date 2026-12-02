/// <reference types="vite/client" />

declare module "*.png" {
  const src: string;
  export default src;
}

declare module "*.apng" {
  const src: string;
  export default src;
}
