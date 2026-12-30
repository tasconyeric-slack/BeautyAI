import type { Passport } from "@/lib/api";
import { guidance } from "@/lib/copy/zh";

type Quality = Passport["input_quality"];

export const scoreContext = "分数反映模型对这张照片的判断。裁剪可能改变结果，复测时请保留完整脸部并保持相近取景。";

export function captureTip(q: Quality | null | undefined) {
  const issues = q?.photos.find(photo => photo.photo_id === "front")?.issues ?? [];
  const tips: string[] = [];
  if (issues.includes("blurry") || issues.includes("face_too_small")) tips.push("面部细节不清，建议靠近镜头、对焦后重拍。");
  if (issues.includes("pose_off_axis") || issues.includes("wrong_angle_for_role")) tips.push("角度会改变比例，请让镜头与眼睛齐平，正对镜头重拍。");
  if (issues.includes("underexposed") || issues.includes("overexposed")) tips.push("曝光影响细节和取色，请避开逆光和直射强光重拍。");
  if (issues.includes("occluded_eyes") || issues.includes("eyewear_detected")) tips.push("眼周定位可能受遮挡影响，可补拍一张露出眉眼的正脸。");
  if (issues.includes("beauty_filter_suspect")) tips.push("照片可能经过平滑处理，建议关闭美颜后复测。");
  return tips.join("");
}

export function colorTip(q: Quality) {
  return (q.lighting_consistency === "low"
    ? "不同照片的取色差异明显，建议在同一处自然光下复拍。"
    : "冷暖倾向会随光源和相机白平衡变化。") + guidance.colorCaution;
}

export function contourTip(p: Passport) {
  const hasSide = p.measurement_profile?.views?.some(v => v.role === "profile90" && v.status === "measured");
  return "脸型候选按模型给出的相对权重排列，实际轮廓可以兼具多种特点。" +
    (hasSide ? "" : "本次没有可用的正侧面测量，侧面轮廓需另拍 90° 侧脸确认。");
}
