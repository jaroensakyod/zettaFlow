// Tile numbers refer to the 4 × 4 grid in public/ai-portraits.webp.
export const portraits = [
  { id: "portrait_mali", name: "มะลิ", tile: 0, gender: "หญิง", look: "เบลเซอร์สีงาช้าง", style: "อ่อนโยน เป็นกันเอง", price: 0 },
  { id: "portrait_jin", name: "จิน", tile: 1, gender: "ชาย", look: "สูทกรมท่า", style: "สุภาพ เป็นทางการ", price: 0 },
  { id: "portrait_mint", name: "มิ้นท์", tile: 2, gender: "หญิง", look: "ผมบ๊อบสีดำ เสื้อเขียวมรกต", style: "มั่นใจ ทันสมัย", price: 300 },
  { id: "portrait_nont", name: "นนท์", tile: 3, gender: "ชาย", look: "แจ็กเก็ตสีทราย", style: "สบาย ๆ เข้าถึงง่าย", price: 300 },
  { id: "portrait_aria", name: "อาเรีย", tile: 4, gender: "หญิง", look: "สูทสีไวน์แดง", style: "หรูหรา สุขุม", price: 300 },
  { id: "portrait_alex", name: "อเล็กซ์", tile: 5, gender: "ชาย", look: "ผมสีเงิน แว่นกรอบดำ", style: "ภูมิฐาน รอบคอบ", price: 300 },
  { id: "portrait_yuna", name: "ยูนา", tile: 6, gender: "หญิง", look: "สูทสีลาเวนเดอร์", style: "สดใส นุ่มนวล", price: 300 },
  { id: "portrait_kai", name: "ไค", tile: 7, gender: "ชาย", look: "สูทสีเขียวอมฟ้า", style: "คล่องตัว มั่นใจ", price: 300 },
  { id: "portrait_rose", name: "โรส", tile: 8, gender: "หญิง", look: "ผมลอนสีน้ำตาลแดง", style: "อบอุ่น เป็นธรรมชาติ", price: 300 },
  { id: "portrait_win", name: "วิน", tile: 9, gender: "ชาย", look: "เสื้อเชิ้ตขาว แว่นตา", style: "เรียบง่าย สุภาพ", price: 300 },
  { id: "portrait_zoe", name: "โซอี้", tile: 10, gender: "หญิง", look: "ผมหยิก สูทสีคอรัล", style: "สดใส กระตือรือร้น", price: 300 },
  { id: "portrait_leo", name: "ลีโอ", tile: 11, gender: "ชาย", look: "เสื้อคอเต่าสีดำ", style: "เรียบหรู จริงจัง", price: 300 },
  { id: "portrait_lin", name: "หลิน", tile: 12, gender: "หญิง", look: "ผมบ๊อบสีเงิน", style: "สง่างาม สุขุม", price: 300 },
  { id: "portrait_ren", name: "เรน", tile: 13, gender: "ชาย", look: "แจ็กเก็ตสีเทาเข้ม", style: "ผ่อนคลาย มีสไตล์", price: 300 },
  { id: "portrait_ella", name: "เอลล่า", tile: 14, gender: "หญิง", look: "ผมบลอนด์ สูทฟ้าอ่อน", style: "เรียบร้อย เป็นมิตร", price: 300 },
  { id: "portrait_pixie", name: "พิกซี่", tile: 15, gender: "หญิง", look: "ผมไฮไลต์สีชมพู", style: "สนุก สายครีเอทีฟ", price: 300 },
];

export const portraitFor = (id: string) => portraits.find(p => p.id === id);
