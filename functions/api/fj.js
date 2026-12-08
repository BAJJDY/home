import { handleImage, IMAGE_SOURCES } from "../_shared/index.js";

// 跟随上游 302（含相对路径），每次取新图，不缓存
export const onRequest = ({ request }) => handleImage(request, IMAGE_SOURCES.fj);
