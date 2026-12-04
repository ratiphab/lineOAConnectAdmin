# LINE OA Connect

หน้าแอดมินสำหรับรับและตอบข้อความ LINE OA แบบ realtime พัฒนาด้วย Next.js, TypeScript และ WebSocket

## เริ่มใช้งาน

ใช้ Node.js 24 และสร้างไฟล์ `.env.local`:

```dotenv
LINE_CHANNEL_SECRET=your-channel-secret
LINE_CHANNEL_ACCESS_TOKEN=your-channel-access-token
```

```bash
npm install
npm run dev
```

เปิดเว็บที่ http://127.0.0.1:3100 แล้วตั้ง Webhook URL ใน LINE Developers เป็น `https://YOUR-DOMAIN/api/line/webhook` พร้อมเปิด Use webhook หากรันในเครื่องให้ใช้ HTTPS tunnel

## Deploy

บน Vercel เลือก Next.js ตั้ง Root Directory เป็นโฟลเดอร์ที่มี `package.json` ใช้ Node.js 24.x และ Build Command `npm run build` เปิด Fluid compute และเพิ่ม Environment Variables ตามด้านบน โดย URL webhook ต้องเข้าถึงได้จาก LINE

## หมายเหตุ

เวอร์ชันทดลอง รองรับแชตตัวต่อตัวและรับส่งข้อความตัวอักษร ยังไม่มีระบบล็อกอินและฐานข้อมูล ข้อมูลเก็บใน memory แยกตาม instance และอาจหายเมื่อ process เริ่มใหม่
