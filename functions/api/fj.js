import { handleImage, IMAGE_SOURCES } from "../_shared/index.js";

// 风景图：上游会 302 到相对路径，跟随逻辑在 _shared/handleImage 里处理
export const onRequest = ({ request }) => handleImage(request, IMAGE_SOURCES.fj);
