export const maxAdBytes = 20_000_000;
export const maxAdSeconds = 5;
export const maxStorySeconds = 60;
export const durationError = (seconds: number) => `วิดีโอต้องยาวไม่เกิน ${seconds} วินาที กรุณาตัดคลิปหรือเลือกไฟล์ใหม่`;
export type AdMedia = { url: string; video: boolean };
export const storyChunk = 8 * 1024 * 1024;
export const maxStoryBytes = 512 * 1024 * 1024;
