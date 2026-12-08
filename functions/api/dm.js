import { handleImage, IMAGE_SOURCES } from "../_shared/index.js";

// 动漫图：上游 t.alcy.cc 返回 302 -> /pic/pc/xxx.webp（相对路径）
export const onRequest = ({ request }) => handleImage(request, IMAGE_SOURCES.dm);
