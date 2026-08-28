/**
 * 品質旋鈕。兩種用途的取捨不一樣：
 *
 *   Vision 抽欄位  → 影像要最清楚，但不需要推理（照著讀就好）
 *   文字對話／tool  → 影像只是判斷「這是什麼」，但選 tool 需要推理
 *
 * 都可以用 env 覆寫，不必改程式。
 */
import type { ImageDetail, Reasoning } from './types';

function reasoningFrom(value: string | undefined, fallback: Reasoning): Reasoning {
  const v = value?.trim().toLowerCase();
  return v === 'none' || v === 'low' || v === 'medium' || v === 'high' ? v : fallback;
}

function detailFrom(value: string | undefined, fallback: ImageDetail): ImageDetail {
  const v = value?.trim().toLowerCase();
  return v === 'low' || v === 'medium' || v === 'high' ? v : fallback;
}

/** Vision 抽欄位：影像最高、思考最低。 */
export const visionSettings = {
  get imageDetail(): ImageDetail {
    return detailFrom(process.env.AI_VISION_IMAGE_DETAIL, 'high');
  },
  get reasoning(): Reasoning {
    return reasoningFrom(process.env.AI_VISION_REASONING, 'low');
  },
};

/** 文字對話與 tool calling：影像壓低、思考中等。 */
export const chatSettings = {
  get imageDetail(): ImageDetail {
    return detailFrom(process.env.AI_CHAT_IMAGE_DETAIL, 'low');
  },
  get reasoning(): Reasoning {
    return reasoningFrom(process.env.AI_CHAT_REASONING, 'medium');
  },
};
