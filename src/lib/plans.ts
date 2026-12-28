import type { Plan } from "@/types/dashboard";

/** 월 업로드 성공 한도. 강제는 데이터베이스의 start_ai_attempt가 한다. */
export const UPLOAD_LIMITS: Record<Plan, number> = { free: 2, pro: 5 };
