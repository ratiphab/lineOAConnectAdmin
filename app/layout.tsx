import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Connect — LINE OA Inbox",
  description: "พื้นที่จัดการบทสนทนา LINE OA สำหรับแอดมิน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
